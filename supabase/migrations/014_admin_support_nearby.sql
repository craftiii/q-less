-- 014: Lizenzen, Adminportal mit Supportcode, Laeden in der Naehe, Banner, Chef-Karte im Team.
--
-- Der Betreiber (platform_admins) sieht Stammdaten, Kennzahlen und Lizenz jedes Salons, mehr nicht.
-- In einen Salon kommt er nur mit einem Code, den der Chef dort erzeugt: einmal gueltig, 30 Minuten einloesbar,
-- danach 60 Minuten Vollzugriff. Der Chef sieht den Zugriff und kann ihn jederzeit beenden.

-- 1. Tabellen --------------------------------------------------------------

ALTER TABLE providers
  ADD COLUMN IF NOT EXISTS licensed_until DATE,                         -- NULL = unbegrenzt
  ADD COLUMN IF NOT EXISTS is_blocked     BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS banner_path    TEXT;
ALTER TABLE providers DROP CONSTRAINT IF EXISTS providers_banner_own_folder;
ALTER TABLE providers ADD CONSTRAINT providers_banner_own_folder
  CHECK (starts_with(banner_path, id::text || '/'));

-- Eintraege nur von Hand in der Datenbank, nie ueber die App
CREATE TABLE IF NOT EXISTS platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
-- Interne Notiz des Betreibers, bewusst nicht in providers: die Zeile dort kann der Chef lesen
CREATE TABLE IF NOT EXISTS provider_notes (
  provider_id UUID PRIMARY KEY REFERENCES providers(id) ON DELETE CASCADE,
  note        TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS support_codes (
  provider_id UUID PRIMARY KEY REFERENCES providers(id) ON DELETE CASCADE,  -- ein neuer Code ersetzt den alten
  code_hash   TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS support_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  admin_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  ended_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS support_sessions_admin_idx    ON support_sessions(admin_id, expires_at);
CREATE INDEX IF NOT EXISTS support_sessions_provider_idx ON support_sessions(provider_id, started_at);
CREATE TABLE IF NOT EXISTS support_failures (
  admin_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Zugriff nur ueber die Funktionen unten
ALTER TABLE platform_admins  ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_notes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_codes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_admins, provider_notes, support_codes, support_sessions, support_failures FROM anon, authenticated;

-- Lizenz, QR-Token und Erstellungsdatum kann der Chef nicht mehr selbst aendern
REVOKE INSERT, UPDATE, DELETE ON providers FROM authenticated;
GRANT INSERT (id, name, address, qr_token) ON providers TO authenticated;
GRANT UPDATE (name, address, lat, lng, queue_open, staff_assignment, show_ratings, banner_path) ON providers TO authenticated;

-- 2. Wer darf einen Salon verwalten? --------------------------------------

CREATE OR REPLACE FUNCTION support_salon_of(p_user UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.provider_id FROM support_sessions s JOIN platform_admins a ON a.user_id = s.admin_id
  WHERE s.admin_id = p_user AND s.ended_at IS NULL AND s.expires_at > now()
  ORDER BY s.started_at DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION manages_salon(p_user UUID, p_provider_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(p_provider_id = p_user OR p_provider_id = support_salon_of(p_user), false);
$$;

CREATE OR REPLACE FUNCTION my_support_salon()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT support_salon_of(auth.uid());
$$;

CREATE OR REPLACE FUNCTION can_manage_salon(p_provider_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT manages_salon(auth.uid(), p_provider_id);
$$;

CREATE OR REPLACE FUNCTION is_platform_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = auth.uid());
$$;

DROP POLICY IF EXISTS "Provider reads own profile"   ON providers;
DROP POLICY IF EXISTS "Provider updates own profile" ON providers;
DROP POLICY IF EXISTS "Provider manages own services" ON services;
DROP POLICY IF EXISTS "Provider manages own staff"    ON staff;
DROP POLICY IF EXISTS "Provider manages own queue"    ON queue_entries;
DROP POLICY IF EXISTS "Manager reads salon"     ON providers;
DROP POLICY IF EXISTS "Manager updates salon"   ON providers;
DROP POLICY IF EXISTS "Manager manages services" ON services;
DROP POLICY IF EXISTS "Manager manages staff"    ON staff;
DROP POLICY IF EXISTS "Manager manages queue"    ON queue_entries;
CREATE POLICY "Manager reads salon" ON providers FOR SELECT TO authenticated
  USING (id IN ((SELECT auth.uid()), (SELECT my_support_salon())));
CREATE POLICY "Manager updates salon" ON providers FOR UPDATE TO authenticated
  USING (id IN ((SELECT auth.uid()), (SELECT my_support_salon())));
CREATE POLICY "Manager manages services" ON services FOR ALL TO authenticated
  USING (provider_id IN ((SELECT auth.uid()), (SELECT my_support_salon())));
CREATE POLICY "Manager manages staff" ON staff FOR ALL TO authenticated
  USING (provider_id IN ((SELECT auth.uid()), (SELECT my_support_salon())));
CREATE POLICY "Manager manages queue" ON queue_entries FOR ALL TO authenticated
  USING (provider_id IN ((SELECT auth.uid()), (SELECT my_support_salon())));

-- Unveraendert aus 010, 012 und 013, nur prueft jetzt can_manage_salon() statt der Chef-ID

CREATE OR REPLACE FUNCTION get_queue_board(p_provider_id UUID)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT q.id, q.provider_id, q.service_id, q.staff_id, q.status, q.checked_in_at, q.called_at,
      q.scheduled_at, q.customer_name, p.lane_id, p.place, p.wait_min, p.starts_at AS expected_at,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL
        THEN json_build_object('id', st.id, 'name', st.name, 'color', st.color) END AS staff
    FROM queue_entries q
    JOIN services s ON s.id = q.service_id
    LEFT JOIN staff st ON st.id = q.staff_id
    LEFT JOIN plan_queue(p_provider_id) p ON p.entry_id = q.id
    WHERE q.provider_id = p_provider_id
      AND (q.status = 'in_service' OR (q.status = 'waiting' AND p.entry_id IS NOT NULL))
      AND (can_manage_salon(p_provider_id) OR my_staff_id(p_provider_id) IS NOT NULL)
    ORDER BY (q.status = 'in_service') DESC, p.starts_at, p.place
  ) t;
$$;

CREATE OR REPLACE FUNCTION get_appointments(p_provider_id UUID, p_day DATE)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT q.id, q.staff_id, q.status, q.scheduled_at, q.customer_name,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL
        THEN json_build_object('id', st.id, 'name', st.name, 'color', st.color) END AS staff
    FROM queue_entries q
    JOIN services s ON s.id = q.service_id
    LEFT JOIN staff st ON st.id = q.staff_id
    WHERE q.provider_id = p_provider_id AND q.status <> 'cancelled'
      AND q.scheduled_at >= p_day::timestamp AT TIME ZONE 'Europe/Berlin'
      AND q.scheduled_at < (p_day + 1)::timestamp AT TIME ZONE 'Europe/Berlin'
      AND (can_manage_salon(p_provider_id) OR my_staff_id(p_provider_id) IS NOT NULL)
    ORDER BY q.scheduled_at, st.name
  ) t;
$$;

CREATE OR REPLACE FUNCTION create_appointment(
  p_provider_id UUID, p_service_id UUID, p_staff_id UUID, p_starts_at TIMESTAMPTZ, p_customer_name TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_id UUID;
BEGIN
  -- Chef fuer alle, Mitarbeiter nur fuer sich
  IF NOT can_manage_salon(p_provider_id)
     AND (p_staff_id IS NULL OR my_staff_id(p_provider_id) IS DISTINCT FROM p_staff_id) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM providers WHERE id = p_provider_id FOR UPDATE;

  IF length(btrim(coalesce(p_customer_name, ''))) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Bitte einen Namen eintragen (höchstens 60 Zeichen).';
  END IF;
  IF p_starts_at IS NULL OR p_starts_at < now() - interval '1 minute' THEN
    RAISE EXCEPTION 'Der Termin liegt in der Vergangenheit.';
  END IF;
  IF p_starts_at > now() + interval '1 year' THEN
    RAISE EXCEPTION 'Der Termin liegt mehr als ein Jahr in der Zukunft.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM services
                 WHERE id = p_service_id AND provider_id = p_provider_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Diese Leistung gibt es hier nicht.';
  END IF;
  IF p_staff_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM staff WHERE provider_id = p_provider_id AND is_active IS TRUE) THEN
      RAISE EXCEPTION 'Bitte einen Mitarbeiter wählen.';
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM staff
                    WHERE id = p_staff_id AND provider_id = p_provider_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Diesen Mitarbeiter gibt es hier nicht.';
  END IF;

  -- checked_in_at = Terminzeit, damit der Termin in der Statistik am richtigen Tag zaehlt
  INSERT INTO queue_entries (provider_id, service_id, customer_token, staff_id, status, position,
                             scheduled_at, checked_in_at, customer_name)
  VALUES (p_provider_id, p_service_id, gen_random_uuid()::text, p_staff_id, 'waiting', 0,
          p_starts_at, p_starts_at, btrim(p_customer_name))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION call_queue_entry(p_entry_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_entry queue_entries;
BEGIN
  SELECT * INTO v_entry FROM queue_entries WHERE id = p_entry_id;
  IF v_entry.id IS NULL OR NOT COALESCE(
       (can_manage_salon(v_entry.provider_id)
          AND (p_staff_id IS NULL OR EXISTS (
                SELECT 1 FROM staff WHERE id = p_staff_id AND provider_id = v_entry.provider_id)))
       OR (my_staff_id(v_entry.provider_id) = p_staff_id
          AND (v_entry.staff_id IS NULL OR v_entry.staff_id = p_staff_id)), false) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM providers WHERE id = v_entry.provider_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM queue_entries WHERE provider_id = v_entry.provider_id AND status = 'in_service'
             AND (p_staff_id IS NULL OR staff_id = p_staff_id)) THEN
    RAISE EXCEPTION 'Bitte erst den aktuellen Kunden abschließen.';
  END IF;
  UPDATE queue_entries SET status = 'in_service', called_at = now(), staff_id = p_staff_id
  WHERE id = p_entry_id AND status = 'waiting';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dieser Kunde wartet nicht mehr.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION advance_queue(p_provider_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_next_id UUID;
BEGIN
  IF can_manage_salon(p_provider_id) THEN
    IF p_staff_id IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM staff WHERE id = p_staff_id AND provider_id = p_provider_id) THEN
      RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
    END IF;
  ELSIF p_staff_id IS NULL OR my_staff_id(p_provider_id) IS DISTINCT FROM p_staff_id THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;

  -- Ein Weiterschalten pro Salon gleichzeitig: sonst ziehen zwei denselben Kunden
  PERFORM 1 FROM providers WHERE id = p_provider_id FOR UPDATE;

  UPDATE queue_entries SET status = 'done', completed_at = now()
  WHERE provider_id = p_provider_id AND status = 'in_service'
    AND (p_staff_id IS NULL OR staff_id = p_staff_id);

  IF p_staff_id IS NULL THEN
    v_next_id := pick_next_entry(p_provider_id, NULL, now(), salon_day(now()));
  ELSE
    SELECT p.entry_id INTO v_next_id FROM plan_queue(p_provider_id) p
    WHERE p.lane_id = p_staff_id AND p.place = 1 AND p.starts_at <= now();
  END IF;

  UPDATE queue_entries SET status = 'in_service', called_at = now(), staff_id = p_staff_id
  WHERE id = v_next_id;
  RETURN v_next_id;
END;
$$;

CREATE OR REPLACE FUNCTION can_edit_avatar(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM staff s
    WHERE s.provider_id::text = split_part(p_path, '/', 1) AND s.id::text = split_part(p_path, '/', 2)
      AND (can_manage_salon(s.provider_id) OR s.id = my_staff_id(s.provider_id)));
$$;

CREATE OR REPLACE FUNCTION remove_queue_entry(p_entry_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE queue_entries q SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon'
  WHERE q.id = p_entry_id AND q.status IN ('waiting', 'in_service')
    AND (can_manage_salon(q.provider_id)
         OR (my_staff_id(q.provider_id) IS NOT NULL
             AND (q.staff_id IS NULL OR q.staff_id = my_staff_id(q.provider_id))));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION assert_stats_access(p_provider_id UUID, p_staff_id UUID)
RETURNS void LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $$
BEGIN
  IF can_manage_salon(p_provider_id) OR (p_staff_id IS NOT NULL AND my_staff_id(p_provider_id) = p_staff_id) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
END;
$$;

-- 3. Lizenz ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION salon_licensed(p_provider_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT is_blocked AND (licensed_until IS NULL OR licensed_until >= salon_day(now()))
  FROM providers WHERE id = p_provider_id;
$$;

-- Ohne Lizenz kommen keine neuen Laufkunden dazu. Wer schon ansteht, wird noch bedient
CREATE OR REPLACE FUNCTION check_salon_license()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF salon_licensed(NEW.provider_id) IS FALSE THEN
    RAISE EXCEPTION 'Die Warteschlange ist geschlossen.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS queue_entries_license ON queue_entries;
CREATE TRIGGER queue_entries_license BEFORE INSERT ON queue_entries
  FOR EACH ROW WHEN (NEW.scheduled_at IS NULL AND NEW.status = 'waiting') EXECUTE FUNCTION check_salon_license();

CREATE OR REPLACE FUNCTION get_provider_by_qr(p_qr_token TEXT)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object('id', id, 'name', name, 'address', address, 'staff_assignment', staff_assignment,
                           'queue_open', queue_open IS NOT FALSE AND salon_licensed(id), 'banner_path', banner_path)
  FROM providers WHERE qr_token = p_qr_token;
$$;

-- Wie 012, zusaetzlich das Banner des Salons
CREATE OR REPLACE FUNCTION get_customer_entry(p_customer_token TEXT)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH e AS (
    SELECT * FROM queue_entries WHERE customer_token = p_customer_token
    ORDER BY checked_in_at DESC LIMIT 1
  )
  SELECT row_to_json(t) FROM (
    SELECT e.*, p.place, p.wait_min, p.starts_at AS expected_at,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL
        THEN json_build_object('name', st.name, 'color', st.color, 'avatar_path', st.avatar_path) END AS staff,
      json_build_object('name', pr.name, 'address', pr.address, 'lat', pr.lat, 'lng', pr.lng,
                        'qr_token', pr.qr_token, 'banner_path', pr.banner_path) AS salon,
      COALESCE((
        SELECT json_agg(json_build_object('running', l.running, 'starts_at', l.starts_at, 'ends_at', l.ends_at)
                        ORDER BY l.running DESC, l.starts_at)
        FROM lane_timeline(e.provider_id) l
        WHERE p.entry_id IS NOT NULL AND l.lane_id IS NOT DISTINCT FROM p.lane_id
          AND (l.running OR l.starts_at < p.starts_at)), '[]'::json) AS ahead
    FROM e
    JOIN providers pr ON pr.id = e.provider_id
    LEFT JOIN services s ON s.id = e.service_id
    LEFT JOIN staff st ON st.id = e.staff_id
    LEFT JOIN LATERAL (SELECT * FROM plan_queue(e.provider_id) x
                       WHERE e.status = 'waiting' AND x.entry_id = e.id) p ON true
  ) t;
$$;

-- 4. Adminportal -----------------------------------------------------------

CREATE OR REPLACE FUNCTION get_my_access()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object('platform_admin', is_platform_admin(), 'support', (
    SELECT json_build_object('provider_id', s.provider_id, 'expires_at', s.expires_at)
    FROM support_sessions s
    WHERE s.admin_id = auth.uid() AND s.provider_id = my_support_salon() AND s.ended_at IS NULL AND s.expires_at > now()
    ORDER BY s.started_at DESC LIMIT 1));
$$;

-- Kunden, Termine und Mitarbeiternamen stehen bewusst nicht drin
CREATE OR REPLACE FUNCTION admin_list_salons()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE((
    SELECT json_agg(json_build_object(
      'id', p.id, 'name', p.name, 'address', p.address, 'email', u.email, 'created_at', p.created_at,
      'plan_type', p.plan_type, 'licensed_until', p.licensed_until, 'is_blocked', p.is_blocked, 'note', n.note,
      'staff_count', (SELECT count(*) FROM staff s WHERE s.provider_id = p.id AND s.is_active IS TRUE),
      'customers_30d', (SELECT count(*) FROM queue_entries q WHERE q.provider_id = p.id AND q.status = 'done'
                        AND q.completed_at > now() - interval '30 days')) ORDER BY lower(p.name), p.id)
    FROM providers p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN provider_notes n ON n.provider_id = p.id), '[]'::json);
END;
$$;

CREATE OR REPLACE FUNCTION admin_update_license(
  p_provider_id UUID, p_plan_type TEXT, p_licensed_until DATE, p_is_blocked BOOLEAN, p_note TEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  UPDATE providers SET plan_type = COALESCE(p_plan_type, 'free'), licensed_until = p_licensed_until,
                       is_blocked = COALESCE(p_is_blocked, false)
  WHERE id = p_provider_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Diesen Salon gibt es nicht.';
  END IF;
  DELETE FROM provider_notes WHERE provider_id = p_provider_id;
  INSERT INTO provider_notes SELECT p_provider_id, btrim(p_note) WHERE btrim(COALESCE(p_note, '')) <> '';
END;
$$;

-- 5. Supportcode -----------------------------------------------------------

-- Nur der Chef selbst. 8 Zeichen ohne 0, O, 1 und I, gespeichert wird nur der Hash
CREATE OR REPLACE FUNCTION create_support_code()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_random  BYTEA := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code    TEXT := '';
  v_expires TIMESTAMPTZ := now() + interval '30 minutes';
  i         INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM providers WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  -- Die Bytes 6 und 8 einer UUID sind teilweise fest, deshalb nur die zufaelligen
  FOREACH i IN ARRAY ARRAY[0, 1, 2, 3, 10, 11, 12, 13] LOOP
    v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(v_random, i) % 32 + 1, 1);
  END LOOP;
  INSERT INTO support_codes (provider_id, code_hash, expires_at)
  VALUES (auth.uid(), encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_expires)
  ON CONFLICT (provider_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at;
  RETURN json_build_object('code', v_code, 'expires_at', v_expires);
END;
$$;

-- Liefert den Salon, NULL bei falschem Code (kein Fehler, sonst waere der Fehlversuch nicht gespeichert)
CREATE OR REPLACE FUNCTION redeem_support_code(p_code TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_salon UUID;
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  -- Gleichzeitige Versuche nacheinander, sonst laesst sich die Sperre umgehen
  PERFORM 1 FROM platform_admins WHERE user_id = auth.uid() FOR UPDATE;
  IF (SELECT count(*) FROM support_failures WHERE admin_id = auth.uid() AND at > now() - interval '15 minutes') >= 5 THEN
    RAISE EXCEPTION 'Zu viele falsche Codes. Bitte in 15 Minuten noch einmal versuchen.';
  END IF;

  DELETE FROM support_codes
  WHERE code_hash = encode(sha256(convert_to(upper(regexp_replace(COALESCE(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
    AND expires_at > now()
  RETURNING provider_id INTO v_salon;
  IF v_salon IS NULL THEN
    INSERT INTO support_failures (admin_id) VALUES (auth.uid());
    RETURN NULL;
  END IF;

  UPDATE support_sessions SET ended_at = now()
  WHERE (admin_id = auth.uid() OR provider_id = v_salon) AND ended_at IS NULL AND expires_at > now();
  INSERT INTO support_sessions (provider_id, admin_id, expires_at)
  VALUES (v_salon, auth.uid(), now() + interval '60 minutes');
  RETURN v_salon;
END;
$$;

-- Beenden kann der Betreiber und der Chef. Der Chef zieht damit auch einen offenen Code zurueck
CREATE OR REPLACE FUNCTION end_support_access()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  DELETE FROM support_codes WHERE provider_id = auth.uid();
  UPDATE support_sessions SET ended_at = now()
  WHERE (admin_id = auth.uid() OR provider_id = auth.uid()) AND ended_at IS NULL AND expires_at > now();
$$;

CREATE OR REPLACE FUNCTION get_support_status()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object(
    'code_expires_at', (SELECT expires_at FROM support_codes WHERE provider_id = auth.uid() AND expires_at > now()),
    'active_until', (SELECT max(expires_at) FROM support_sessions
                     WHERE provider_id = auth.uid() AND ended_at IS NULL AND expires_at > now()),
    'history', COALESCE((
      SELECT json_agg(json_build_object('started_at', h.started_at, 'ended_at', LEAST(h.ended_at, h.expires_at)) ORDER BY h.started_at DESC)
      FROM (SELECT * FROM support_sessions WHERE provider_id = auth.uid() ORDER BY started_at DESC LIMIT 5) h), '[]'::json));
$$;

-- 6. Chef steht selbst im Team --------------------------------------------

-- Verbindet die eigene Mitarbeiterkarte mit dem Chef-Konto, NULL loest die Verbindung
CREATE OR REPLACE FUNCTION set_my_staff_card(p_staff_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM providers WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  UPDATE staff SET user_id = NULL WHERE provider_id = auth.uid() AND user_id = auth.uid();
  IF p_staff_id IS NOT NULL THEN
    UPDATE staff SET user_id = auth.uid(), email = NULL, invite_status = 'pending', is_suspended = false
    WHERE id = p_staff_id AND provider_id = auth.uid() AND user_id IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Diese Karte gehört schon zu einem anderen Login.';
    END IF;
  END IF;
END;
$$;

-- 7. Laeden in der Naehe ---------------------------------------------------

-- Hoechstens 10 km. Bei weniger als zwei Laeden kommt eine leere Liste, damit niemand mehr erwartet, als da ist.
-- Der Standort wird nur zum Rechnen benutzt und nicht gespeichert
CREATE OR REPLACE FUNCTION get_salons_nearby(p_lat DOUBLE PRECISION, p_lng DOUBLE PRECISION)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH d AS (
    SELECT p.*, 12742000 * asin(least(1, sqrt(
        power(sin(radians(p.lat - p_lat) / 2), 2)
        + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2)))) AS meters
    FROM providers p WHERE p.lat IS NOT NULL AND salon_licensed(p.id)
  ), near AS (
    SELECT * FROM d WHERE meters <= 10000 ORDER BY meters, id LIMIT 20
  )
  SELECT CASE WHEN count(*) < 2 THEN '[]'::json ELSE json_agg(json_build_object(
    'name', name, 'address', address, 'qr_token', qr_token, 'queue_open', queue_open IS NOT FALSE,
    'meters', round(meters)::INTEGER,
    'waiting', (SELECT count(*) FROM queue_entries q WHERE q.provider_id = near.id AND q.scheduled_at IS NULL
                AND q.status = 'waiting')) ORDER BY meters, id) END
  FROM near;
$$;

-- 8. Banner: <provider_id>/<datei>.jpg ------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('banners', 'banners', true, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
                               allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Banners: read own"   ON storage.objects;
DROP POLICY IF EXISTS "Banners: upload own" ON storage.objects;
DROP POLICY IF EXISTS "Banners: delete own" ON storage.objects;
CREATE POLICY "Banners: read own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'banners' AND split_part(name, '/', 1) IN ((SELECT auth.uid())::text, (SELECT public.my_support_salon())::text));
CREATE POLICY "Banners: upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'banners' AND split_part(name, '/', 1) IN ((SELECT auth.uid())::text, (SELECT public.my_support_salon())::text));
CREATE POLICY "Banners: delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'banners' AND split_part(name, '/', 1) IN ((SELECT auth.uid())::text, (SELECT public.my_support_salon())::text));

-- 9. Wer welche Funktion aufrufen darf ------------------------------------

REVOKE EXECUTE ON FUNCTION support_salon_of(UUID), manages_salon(UUID, UUID), salon_licensed(UUID), check_salon_license()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION manages_salon(UUID, UUID) TO service_role;  -- fuer die Server-Funktion invite-staff
REVOKE EXECUTE ON FUNCTION
  my_support_salon(), can_manage_salon(UUID), is_platform_admin(), get_my_access(), admin_list_salons(),
  admin_update_license(UUID, TEXT, DATE, BOOLEAN, TEXT), create_support_code(), redeem_support_code(TEXT),
  end_support_access(), get_support_status(), set_my_staff_card(UUID)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  my_support_salon(), can_manage_salon(UUID), is_platform_admin(), get_my_access(), admin_list_salons(),
  admin_update_license(UUID, TEXT, DATE, BOOLEAN, TEXT), create_support_code(), redeem_support_code(TEXT),
  end_support_access(), get_support_status(), set_my_staff_card(UUID)
TO authenticated;
GRANT EXECUTE ON FUNCTION get_salons_nearby(DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
