-- 012: Profilfotos und Topskills, "Egal wer" oder "Experte", Fortschritt vor mir, Auslastung, Salon-Standort.
--
-- Topskills sind Leistungen des Salons (hoechstens 3). Wer eine Leistung als Topskill hat, ist ihr Experte.
--   "Egal wer": sind mehrere gleichzeitig frei, bekommt der Experte den Kunden. Sonst zaehlt nur, wer zuerst frei ist.
--   "Experte":  der Kunde steht fest bei dem Experten an, bei dem er zuerst drankommt.

-- 1. Spalten ---------------------------------------------------------------

ALTER TABLE providers
  ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE providers DROP CONSTRAINT IF EXISTS providers_location_valid;
ALTER TABLE providers ADD CONSTRAINT providers_location_valid
  CHECK ((lat IS NULL) = (lng IS NULL) AND lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180);

ALTER TABLE staff
  ADD COLUMN IF NOT EXISTS avatar_path     TEXT,
  ADD COLUMN IF NOT EXISTS top_service_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_top_services_max;
ALTER TABLE staff ADD CONSTRAINT staff_top_services_max CHECK (cardinality(top_service_ids) <= 3);
-- Nur eigene Dateien, nie fremde Adressen
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_avatar_own_folder;
ALTER TABLE staff ADD CONSTRAINT staff_avatar_own_folder
  CHECK (starts_with(avatar_path, provider_id::text || '/' || id::text || '/'));
GRANT UPDATE (avatar_path, top_service_ids) ON staff TO authenticated;

-- 2. Fotospeicher: <provider_id>/<staff_id>/<datei> -------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
                               allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Chef fuer sein Team, Mitarbeiter nur fuer sich
CREATE OR REPLACE FUNCTION can_edit_avatar(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM staff s
    WHERE s.provider_id::text = split_part(p_path, '/', 1) AND s.id::text = split_part(p_path, '/', 2)
      AND (s.provider_id = auth.uid() OR s.id = my_staff_id(s.provider_id)));
$$;
REVOKE EXECUTE ON FUNCTION can_edit_avatar(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION can_edit_avatar(TEXT) TO authenticated;

DROP POLICY IF EXISTS "Avatars: read own"   ON storage.objects;
DROP POLICY IF EXISTS "Avatars: upload own" ON storage.objects;
DROP POLICY IF EXISTS "Avatars: delete own" ON storage.objects;
CREATE POLICY "Avatars: read own"   ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND can_edit_avatar(name));
CREATE POLICY "Avatars: upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND can_edit_avatar(name));
CREATE POLICY "Avatars: delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND can_edit_avatar(name));

-- 3. Profil ----------------------------------------------------------------

DROP FUNCTION IF EXISTS update_my_staff_profile(TEXT, TEXT, TEXT[]);
CREATE OR REPLACE FUNCTION update_my_staff_profile(
  p_name TEXT, p_bio TEXT, p_top_service_ids UUID[], p_avatar_path TEXT)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_result json;
BEGIN
  IF btrim(coalesce(p_name, '')) = '' THEN
    RAISE EXCEPTION 'Der Name darf nicht leer sein.';
  END IF;
  UPDATE staff SET name = btrim(p_name), bio = nullif(btrim(p_bio), ''), avatar_path = p_avatar_path,
    top_service_ids = ARRAY(SELECT s.id FROM services s
                            WHERE s.id = ANY (p_top_service_ids) AND s.provider_id = staff.provider_id)
  WHERE user_id = auth.uid() AND is_active IS TRUE AND is_suspended IS NOT TRUE
  RETURNING json_build_object('name', name, 'bio', bio, 'top_service_ids', top_service_ids,
                              'avatar_path', avatar_path) INTO v_result;
  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  RETURN v_result;
END;
$$;
REVOKE EXECUTE ON FUNCTION update_my_staff_profile(TEXT, TEXT, UUID[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_my_staff_profile(TEXT, TEXT, UUID[], TEXT) TO authenticated;

DROP FUNCTION IF EXISTS get_public_staff(UUID);
CREATE FUNCTION get_public_staff(p_provider_id UUID)
RETURNS TABLE (id UUID, name TEXT, color TEXT, bio TEXT, avatar_path TEXT, top_service_ids UUID[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.id, s.name, s.color, s.bio, s.avatar_path, s.top_service_ids FROM staff s
  WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE
  ORDER BY s.created_at;
$$;
GRANT EXECUTE ON FUNCTION get_public_staff(UUID) TO anon, authenticated;

-- 4. Plan mit Experten bei Gleichstand -------------------------------------

-- Wie 010. Neu ist nur der Block "Gleichstand"
CREATE OR REPLACE FUNCTION plan_queue(p_provider_id UUID, p_now TIMESTAMPTZ DEFAULT now())
RETURNS TABLE (entry_id UUID, lane_id UUID, starts_at TIMESTAMPTZ, place INTEGER, wait_min INTEGER)
LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $$
DECLARE
  v_day    DATE := salon_day(p_now);
  v_lanes  UUID[];
  v_free   TIMESTAMPTZ[] := '{}';   -- ab wann die Lane frei ist, NULL = fertig geplant
  v_ids    UUID[] := '{}';
  v_owners UUID[] := '{}';
  v_starts TIMESTAMPTZ[] := '{}';
  v_at     TIMESTAMPTZ;
  v_pick   UUID;
  v_expert INTEGER;
  i        INTEGER;
BEGIN
  v_lanes := ARRAY(SELECT s.id FROM staff s WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE
                   ORDER BY s.created_at, s.id);
  IF cardinality(v_lanes) = 0 THEN v_lanes := ARRAY[NULL]::UUID[]; END IF;

  FOR i IN 1..cardinality(v_lanes) LOOP
    -- Zieht sich eine Leistung laenger hin, rechnen wir mit noch einer Minute
    SELECT max(GREATEST(q.called_at + make_interval(mins => s.duration_min), p_now + interval '1 minute')
               + make_interval(mins => COALESCE(s.buffer_min, 0)))
    INTO v_at
    FROM queue_entries q JOIN services s ON s.id = q.service_id
    WHERE q.provider_id = p_provider_id AND q.status = 'in_service'
      AND (v_lanes[i] IS NULL OR q.staff_id = v_lanes[i]);
    v_free[i] := COALESCE(v_at, p_now);
  END LOOP;

  LOOP
    SELECT f.free, f.n INTO v_at, i
    FROM unnest(v_free) WITH ORDINALITY AS f(free, n) WHERE f.free IS NOT NULL
    ORDER BY f.free, f.n LIMIT 1;
    EXIT WHEN NOT FOUND;

    v_pick := pick_next_entry(p_provider_id, v_lanes[i], v_at, v_day, v_ids);
    IF v_pick IS NOT NULL THEN
      -- Gleichstand: ist ein Experte im selben Moment frei und haette denselben Kunden, bekommt er ihn
      SELECT f.n INTO v_expert
      FROM unnest(v_free, v_lanes) WITH ORDINALITY AS f(free, lane, n)
      JOIN staff st ON st.id = f.lane
      JOIN queue_entries q ON q.id = v_pick
      WHERE f.free = v_at AND q.service_id = ANY (st.top_service_ids)
        AND pick_next_entry(p_provider_id, f.lane, v_at, v_day, v_ids) = v_pick
      ORDER BY f.n = i DESC, f.n LIMIT 1;
      i := COALESCE(v_expert, i);

      v_ids := v_ids || v_pick;
      v_owners := array_append(v_owners, v_lanes[i]);
      v_starts := v_starts || v_at;
      v_free[i] := v_at + (
        SELECT make_interval(mins => s.duration_min + COALESCE(s.buffer_min, 0))
        FROM queue_entries q JOIN services s ON s.id = q.service_id WHERE q.id = v_pick);
    ELSE
      -- Niemand passt: bis zum naechsten Termin warten, ohne Termin ist die Lane fertig
      v_free[i] := (
        SELECT min(c.scheduled_at)
        FROM lane_candidates(p_provider_id, v_lanes[i], v_day) c WHERE c.id <> ALL (v_ids));
    END IF;
  END LOOP;

  RETURN QUERY
  WITH planned AS (
    SELECT u.id, u.owner, u.starts FROM unnest(v_ids, v_owners, v_starts) AS u(id, owner, starts)
    UNION ALL
    -- Termine ohne aktiven Mitarbeiter: muss der Chef umbuchen, bis dahin gilt die Terminzeit
    SELECT q.id, NULL::UUID, GREATEST(q.scheduled_at, p_now) FROM queue_entries q
    WHERE q.provider_id = p_provider_id AND q.status = 'waiting'
      AND salon_day(q.scheduled_at) = v_day AND q.id <> ALL (v_ids)
  )
  SELECT p.id, p.owner, p.starts,
         (row_number() OVER (PARTITION BY p.owner ORDER BY p.starts, p.id))::INTEGER,
         round(extract(epoch FROM p.starts - p_now) / 60)::INTEGER
  FROM planned p;
END;
$$;

-- Wie 010, ruft mit Mitarbeiter aber genau den auf, den der Plan fuer jetzt bei ihm vorsieht
CREATE OR REPLACE FUNCTION advance_queue(p_provider_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_next_id UUID;
BEGIN
  IF p_provider_id = auth.uid() THEN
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

-- 5. Einreihen mit "Experte" ------------------------------------------------

DROP FUNCTION IF EXISTS check_in_customer(UUID, UUID, TEXT, UUID);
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
GRANT EXECUTE ON FUNCTION check_in_customer(UUID, UUID, TEXT, UUID, BOOLEAN) TO anon, authenticated;

-- 6. Wer ist vor mir, wie voll ist es --------------------------------------

-- Laufende und geplante Behandlungen je Lane, bewusst ohne Leistung, Name oder Kennung
CREATE OR REPLACE FUNCTION lane_timeline(p_provider_id UUID)
RETURNS TABLE (entry_id UUID, lane_id UUID, running BOOLEAN, is_walk_in BOOLEAN, starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT q.id, st.id, true, q.scheduled_at IS NULL, q.called_at,
         GREATEST(q.called_at + make_interval(mins => s.duration_min), now() + interval '1 minute')
  FROM queue_entries q JOIN services s ON s.id = q.service_id
  LEFT JOIN staff st ON st.id = q.staff_id AND st.is_active IS TRUE
  WHERE q.provider_id = p_provider_id AND q.status = 'in_service'
  UNION ALL
  SELECT q.id, p.lane_id, false, q.scheduled_at IS NULL, p.starts_at,
         p.starts_at + make_interval(mins => s.duration_min)
  FROM plan_queue(p_provider_id) p JOIN queue_entries q ON q.id = p.entry_id JOIN services s ON s.id = q.service_id;
$$;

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
                        'qr_token', pr.qr_token) AS salon,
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

-- Oeffentliche Auslastung: nur Anzahl und Zeiten
CREATE OR REPLACE FUNCTION get_salon_load(p_provider_id UUID)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH t AS (
    SELECT * FROM lane_timeline(p_provider_id)
  ), lanes AS (
    SELECT s.id, s.created_at FROM staff s WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE
    UNION ALL
    SELECT NULL, NULL WHERE NOT EXISTS (
      SELECT 1 FROM staff s WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE)
  )
  SELECT json_build_object(
    'waiting',    (SELECT count(*) FROM t WHERE NOT running AND is_walk_in),
    'in_service', (SELECT count(*) FROM t WHERE running),
    'lanes', (SELECT json_agg(json_build_object(
        'staff_id', l.id,
        'waiting', (SELECT count(*) FROM t WHERE t.lane_id IS NOT DISTINCT FROM l.id AND NOT running AND is_walk_in),
        'running', (SELECT json_build_object('starts_at', t.starts_at, 'ends_at', t.ends_at) FROM t
                    WHERE t.lane_id IS NOT DISTINCT FROM l.id AND running ORDER BY t.ends_at DESC LIMIT 1),
        'free_in_min', COALESCE((
          SELECT ceil(extract(epoch FROM max(t.ends_at) - now()) / 60)::INTEGER FROM t
          WHERE t.lane_id IS NOT DISTINCT FROM l.id AND (running OR is_walk_in)), 0),
        'next_appointment_at', (SELECT min(t.starts_at) FROM t
          WHERE t.lane_id IS NOT DISTINCT FROM l.id AND NOT running AND NOT is_walk_in))
      ORDER BY l.created_at, l.id) FROM lanes l));
$$;
REVOKE EXECUTE ON FUNCTION lane_timeline(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_salon_load(UUID) TO anon, authenticated;
