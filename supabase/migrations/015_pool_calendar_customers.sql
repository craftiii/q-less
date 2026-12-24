-- 015: Wer bekommt Kunden aus der allgemeinen Schlange, Terminkalender, Nutzer mit Profil.

-- 1. Zuteilung je Mitarbeiter ----------------------------------------------

-- takes_pool:      bekommt Kunden, die "Egal wer" oder "Experte" waehlen. Wer ihn direkt waehlt, kommt immer zu ihm
-- can_self_manage: darf das selbst umstellen
ALTER TABLE staff ADD COLUMN IF NOT EXISTS takes_pool BOOLEAN NOT NULL DEFAULT true;
GRANT UPDATE (takes_pool) ON staff TO authenticated;

-- Nimmt gerade niemand teil, bekommen alle diese Kunden. Sonst wuerden sie nie aufgerufen
CREATE OR REPLACE FUNCTION staff_takes_pool(p_staff_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT s.takes_pool OR NOT EXISTS (
    SELECT 1 FROM staff o WHERE o.provider_id = s.provider_id AND o.is_active IS TRUE AND o.takes_pool)
  FROM staff s WHERE s.id = p_staff_id;
$$;
REVOKE EXECUTE ON FUNCTION staff_takes_pool(UUID) FROM PUBLIC, anon, authenticated;

-- Wie 010, "Egal"-Kunden aber nur fuer Mitarbeiter, die sie bekommen
CREATE OR REPLACE FUNCTION lane_candidates(p_provider_id UUID, p_staff_id UUID, p_day DATE)
RETURNS TABLE (id UUID, scheduled_at TIMESTAMPTZ, is_pool BOOLEAN, pos INTEGER, needs INTERVAL)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT q.id, q.scheduled_at, st.id IS NULL, q.position,
         make_interval(mins => s.duration_min + COALESCE(s.buffer_min, 0))
  FROM queue_entries q
  JOIN services s ON s.id = q.service_id
  LEFT JOIN staff st ON st.id = q.staff_id AND st.is_active IS TRUE
  WHERE q.provider_id = p_provider_id AND q.status = 'waiting'
    AND (q.scheduled_at IS NULL OR salon_day(q.scheduled_at) = p_day)
    AND (st.id IS NOT DISTINCT FROM p_staff_id OR (st.id IS NULL AND q.scheduled_at IS NULL
         AND (p_staff_id IS NULL OR staff_takes_pool(p_staff_id))));
$$;

-- Wie 012, "Experte" nur unter Mitarbeitern, die Kunden aus der allgemeinen Schlange bekommen
CREATE OR REPLACE FUNCTION check_in_customer(
  p_provider_id UUID, p_service_id UUID, p_customer_token TEXT, p_staff_id UUID DEFAULT NULL,
  p_expert BOOLEAN DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_open   BOOLEAN;
  v_mode   TEXT;
  v_id     UUID;
  v_expert UUID;
  v_best   UUID;
  v_at     TIMESTAMPTZ;
  v_min    TIMESTAMPTZ;
BEGIN
  -- Sperrt den Salon kurz, damit zwei Kunden nie dieselbe Position bekommen
  SELECT queue_open IS NOT FALSE, staff_assignment INTO v_open, v_mode
  FROM providers WHERE id = p_provider_id FOR UPDATE;
  IF v_open IS NOT TRUE THEN
    RAISE EXCEPTION 'Die Warteschlange ist geschlossen.';
  END IF;
  IF length(coalesce(p_customer_token, '')) < 32 THEN
    RAISE EXCEPTION 'Ungültige Wartemarke.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM services
                 WHERE id = p_service_id AND provider_id = p_provider_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Diese Leistung gibt es hier nicht.';
  END IF;
  IF p_staff_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM staff WHERE id = p_staff_id AND provider_id = p_provider_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Diesen Mitarbeiter gibt es hier nicht.';
  END IF;

  -- position ist die Reihenfolge der Ankunft im ganzen Salon. Den angezeigten Platz liefert plan_queue()
  INSERT INTO queue_entries (provider_id, service_id, customer_token, staff_id, status, position)
  SELECT p_provider_id, p_service_id, p_customer_token, p_staff_id, 'waiting', COALESCE(MAX(position), 0) + 1
  FROM queue_entries WHERE provider_id = p_provider_id AND status IN ('waiting', 'in_service')
  RETURNING id INTO v_id;

  IF p_expert AND p_staff_id IS NULL THEN
    -- Bei jedem Experten probeweise anstellen und den nehmen, bei dem es am schnellsten geht
    FOR v_expert IN SELECT s.id FROM staff s
      WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE AND p_service_id = ANY (s.top_service_ids)
        AND staff_takes_pool(s.id)
      ORDER BY s.created_at, s.id
    LOOP
      UPDATE queue_entries SET staff_id = v_expert WHERE id = v_id;
      SELECT p.starts_at INTO v_at FROM plan_queue(p_provider_id) p WHERE p.entry_id = v_id;
      IF v_min IS NULL OR v_at < v_min THEN v_min := v_at; v_best := v_expert; END IF;
    END LOOP;
    IF v_best IS NULL THEN
      RAISE EXCEPTION 'Für diese Leistung ist gerade kein Experte da.';
    END IF;
    UPDATE queue_entries SET staff_id = v_best WHERE id = v_id;

  -- Automatische Zuteilung: der Mitarbeiter, bei dem dieser Kunde laut Plan zuerst drankommt
  ELSIF p_staff_id IS NULL AND v_mode = 'auto' THEN
    UPDATE queue_entries q SET staff_id = p.lane_id
    FROM plan_queue(p_provider_id) p WHERE p.entry_id = v_id AND q.id = v_id;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS get_public_staff(UUID);
CREATE FUNCTION get_public_staff(p_provider_id UUID)
RETURNS TABLE (id UUID, name TEXT, color TEXT, bio TEXT, avatar_path TEXT, top_service_ids UUID[], takes_pool BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.id, s.name, s.color, s.bio, s.avatar_path, s.top_service_ids, staff_takes_pool(s.id) FROM staff s
  WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE
  ORDER BY s.created_at;
$$;
GRANT EXECUTE ON FUNCTION get_public_staff(UUID) TO anon, authenticated;

CREATE OR REPLACE FUNCTION set_my_pool(p_takes_pool BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE staff SET takes_pool = p_takes_pool
  WHERE user_id = auth.uid() AND is_active IS TRUE AND is_suspended IS NOT TRUE
    AND (can_self_manage IS TRUE OR provider_id = auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Das stellt dein Chef ein.' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- 2. Kalender: Termine je Tag, ohne Kundendaten -----------------------------

CREATE OR REPLACE FUNCTION get_appointment_counts(p_provider_id UUID, p_from DATE, p_to DATE)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(json_object_agg(day, n), '{}'::json) FROM (
    SELECT salon_day(q.scheduled_at) AS day, count(*) AS n FROM queue_entries q
    WHERE q.provider_id = p_provider_id AND q.status <> 'cancelled'
      AND q.scheduled_at >= p_from::timestamp AT TIME ZONE 'Europe/Berlin'
      AND q.scheduled_at < (p_to + 1)::timestamp AT TIME ZONE 'Europe/Berlin'
      AND (can_manage_salon(p_provider_id) OR my_staff_id(p_provider_id) IS NOT NULL)
    GROUP BY 1) t;
$$;

-- 3. Nutzer mit Profil -----------------------------------------------------

-- Freiwillig: ohne Konto bleibt alles wie bisher. Der Salon sieht weder Konto noch Namen
CREATE TABLE IF NOT EXISTS customers (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS customer_favorites (
  user_id     UUID NOT NULL REFERENCES customers(user_id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider_id)
);
-- Eigene Tabelle statt Spalte in queue_entries: die Eintraege dort kann der Salon lesen
CREATE TABLE IF NOT EXISTS customer_visits (
  entry_id UUID PRIMARY KEY REFERENCES queue_entries(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES customers(user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS customer_visits_user_idx ON customer_visits(user_id);
ALTER TABLE customers          ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_visits    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customers, customer_favorites, customer_visits FROM anon, authenticated;

-- Wer angemeldet ist und ein Profil hat, findet den Besuch spaeter im Verlauf
CREATE OR REPLACE FUNCTION remember_customer_visit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO customer_visits SELECT NEW.id, c.user_id FROM customers c WHERE c.user_id = auth.uid();
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS queue_entries_visit ON queue_entries;
CREATE TRIGGER queue_entries_visit AFTER INSERT ON queue_entries
  FOR EACH ROW WHEN (NEW.scheduled_at IS NULL) EXECUTE FUNCTION remember_customer_visit();

-- Legt das Profil an oder aendert den Namen. Mit der Wartemarke kommen frueher als Gast gemachte Besuche dazu
CREATE OR REPLACE FUNCTION save_my_customer(p_name TEXT, p_customer_token TEXT DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Bitte einen Namen eintragen (höchstens 60 Zeichen).';
  END IF;
  INSERT INTO customers (user_id, name) VALUES (auth.uid(), btrim(p_name))
  ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name;
  INSERT INTO customer_visits
  SELECT q.id, auth.uid() FROM queue_entries q
  WHERE length(p_customer_token) >= 32 AND q.customer_token = p_customer_token AND q.scheduled_at IS NULL
  ON CONFLICT (entry_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION get_my_customer()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object('name', c.name,
    'active', COALESCE((
      SELECT json_agg(json_build_object('customer_token', q.customer_token, 'status', q.status, 'salon', p.name, 'service', s.name)
                      ORDER BY q.checked_in_at DESC)
      FROM customer_visits v JOIN queue_entries q ON q.id = v.entry_id
      JOIN providers p ON p.id = q.provider_id JOIN services s ON s.id = q.service_id
      WHERE v.user_id = c.user_id AND q.status IN ('waiting', 'in_service')), '[]'::json),
    'favorites', COALESCE((
      SELECT json_agg(json_build_object('name', p.name, 'address', p.address, 'qr_token', p.qr_token,
          'queue_open', p.queue_open IS NOT FALSE AND salon_licensed(p.id),
          'waiting', (SELECT count(*) FROM queue_entries q WHERE q.provider_id = p.id AND q.status = 'waiting' AND q.scheduled_at IS NULL))
        ORDER BY lower(p.name))
      FROM customer_favorites f JOIN providers p ON p.id = f.provider_id WHERE f.user_id = c.user_id), '[]'::json),
    'history', COALESCE((
      SELECT json_agg(json_build_object('id', h.id, 'at', h.at, 'salon', h.salon, 'qr_token', h.qr_token, 'service', h.service, 'staff', h.staff)
                      ORDER BY h.at DESC)
      FROM (SELECT q.id, COALESCE(q.called_at, q.completed_at) AS at, p.name AS salon, p.qr_token, s.name AS service, st.name AS staff
            FROM customer_visits v JOIN queue_entries q ON q.id = v.entry_id
            JOIN providers p ON p.id = q.provider_id JOIN services s ON s.id = q.service_id
            LEFT JOIN staff st ON st.id = q.staff_id
            WHERE v.user_id = c.user_id AND q.status = 'done' ORDER BY 2 DESC LIMIT 50) h), '[]'::json))
  FROM customers c WHERE c.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION set_my_favorite(p_qr_token TEXT, p_on BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM customers WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF p_on THEN
    INSERT INTO customer_favorites (user_id, provider_id) SELECT auth.uid(), id FROM providers WHERE qr_token = p_qr_token
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM customer_favorites f USING providers p
    WHERE f.user_id = auth.uid() AND p.id = f.provider_id AND p.qr_token = p_qr_token;
  END IF;
END;
$$;

-- Loescht Profil, Favoriten und Verlauf. Das Login nur, wenn es nicht auch zu einem Salon oder Mitarbeiter gehoert
CREATE OR REPLACE FUNCTION delete_my_customer()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM customers WHERE user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  DELETE FROM auth.users u WHERE u.id = auth.uid()
    AND NOT EXISTS (SELECT 1 FROM providers WHERE id = u.id)
    AND NOT EXISTS (SELECT 1 FROM staff WHERE user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = u.id);
END;
$$;

-- 4. Wer welche Funktion aufrufen darf ------------------------------------

REVOKE EXECUTE ON FUNCTION remember_customer_visit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION
  set_my_pool(BOOLEAN), get_appointment_counts(UUID, DATE, DATE), save_my_customer(TEXT, TEXT), get_my_customer(),
  set_my_favorite(TEXT, BOOLEAN), delete_my_customer()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  set_my_pool(BOOLEAN), get_appointment_counts(UUID, DATE, DATE), save_my_customer(TEXT, TEXT), get_my_customer(),
  set_my_favorite(TEXT, BOOLEAN), delete_my_customer()
TO authenticated;
