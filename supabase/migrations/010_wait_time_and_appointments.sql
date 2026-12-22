-- 010: Wartezeit auf dem Server, Termine mit Vorrang.
--
-- Ein Termin ist ein queue_entry mit scheduled_at. Laufkunden haben scheduled_at = NULL.
-- pick_next_entry() entscheidet als einzige Stelle, wer als Naechstes dran ist. plan_queue()
-- spielt damit den Tag durch, advance_queue() ruft damit auf. Anzeige und Aufruf passen so immer zusammen.
--
-- Regeln:
--   1. Faelliger Termin vor Laufkunde.
--   2. Laufkunde nur, wenn Leistung + Puffer vor den naechsten Termin passt. Passt der Erste nicht,
--      darf ein kuerzerer dahinter vor.
--   3. Wer den Mitarbeiter gewaehlt hat, kommt vor "Egal", danach zaehlt die Ankunft.
--   4. Kunden eines inaktiven oder geloeschten Mitarbeiters zaehlen als "Egal".

-- 1. Tabelle ---------------------------------------------------------------

ALTER TABLE queue_entries
  ADD COLUMN IF NOT EXISTS scheduled_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS customer_name TEXT;

CREATE INDEX IF NOT EXISTS queue_entries_open_idx
  ON queue_entries (provider_id) WHERE status IN ('waiting', 'in_service');
CREATE INDEX IF NOT EXISTS queue_entries_scheduled_idx
  ON queue_entries (provider_id, scheduled_at) WHERE scheduled_at IS NOT NULL;

CREATE OR REPLACE FUNCTION salon_day(p_at TIMESTAMPTZ)
RETURNS date LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT (p_at AT TIME ZONE 'Europe/Berlin')::date;
$$;

-- Zwei Termine beim selben Mitarbeiter duerfen sich nicht ueberschneiden, auch nicht nach Umbuchen
CREATE OR REPLACE FUNCTION check_appointment_overlap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_end TIMESTAMPTZ;
BEGIN
  IF NEW.scheduled_at IS NULL OR NEW.status <> 'waiting' THEN RETURN NEW; END IF;
  -- Mitarbeiter geloescht (staff_id wird NULL) oder nichts Relevantes geaendert
  IF TG_OP = 'UPDATE' AND (NEW.staff_id IS NULL OR
       (NEW.staff_id IS NOT DISTINCT FROM OLD.staff_id AND NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at)) THEN
    RETURN NEW;
  END IF;

  SELECT NEW.scheduled_at + make_interval(mins => duration_min + COALESCE(buffer_min, 0)) INTO v_end
  FROM services WHERE id = NEW.service_id;

  IF EXISTS (
    SELECT 1 FROM queue_entries q JOIN services s ON s.id = q.service_id
    WHERE q.provider_id = NEW.provider_id AND q.id <> NEW.id AND q.status = 'waiting'
      AND q.staff_id IS NOT DISTINCT FROM NEW.staff_id
      AND q.scheduled_at < v_end
      AND q.scheduled_at + make_interval(mins => s.duration_min + COALESCE(s.buffer_min, 0)) > NEW.scheduled_at) THEN
    RAISE EXCEPTION 'Da liegt schon ein anderer Termin.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS appointment_overlap ON queue_entries;
CREATE TRIGGER appointment_overlap BEFORE INSERT OR UPDATE OF staff_id, scheduled_at ON queue_entries
  FOR EACH ROW EXECUTE FUNCTION check_appointment_overlap();

-- 2. Wer ist dran, und wann ------------------------------------------------

-- Offene Eintraege, die fuer diese Lane infrage kommen. Lane NULL = Salon ohne Mitarbeiter.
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
    AND (st.id IS NOT DISTINCT FROM p_staff_id OR (st.id IS NULL AND q.scheduled_at IS NULL));
$$;

CREATE OR REPLACE FUNCTION pick_next_entry(
  p_provider_id UUID, p_staff_id UUID, p_at TIMESTAMPTZ, p_day DATE, p_skip UUID[] DEFAULT '{}')
RETURNS UUID LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  WITH c AS (
    SELECT * FROM lane_candidates(p_provider_id, p_staff_id, p_day) WHERE id <> ALL (p_skip)
  ), next_appointment AS (
    SELECT min(scheduled_at) AS starts FROM c
  )
  SELECT c.id FROM c, next_appointment n
  WHERE c.scheduled_at <= p_at
     OR (c.scheduled_at IS NULL AND (n.starts IS NULL OR p_at + c.needs <= n.starts))
  ORDER BY c.scheduled_at NULLS LAST, c.is_pool, c.pos, c.id
  LIMIT 1;
$$;

-- Spielt den Rest des Tages durch: wer kommt wann bei wem dran.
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

-- 3. Anzeige ---------------------------------------------------------------

-- Heutige Warteschlange fuer Chef und Mitarbeiter, ohne Kundentoken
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
      AND (p_provider_id = auth.uid() OR my_staff_id(p_provider_id) IS NOT NULL)
    ORDER BY (q.status = 'in_service') DESC, p.starts_at, p.place
  ) t;
$$;

-- Wie bisher, zusaetzlich Platz und Wartezeit
CREATE OR REPLACE FUNCTION get_customer_entry(p_customer_token TEXT)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH e AS (
    SELECT * FROM queue_entries WHERE customer_token = p_customer_token
    ORDER BY checked_in_at DESC LIMIT 1
  )
  SELECT row_to_json(t) FROM (
    SELECT e.*, p.place, p.wait_min, p.starts_at AS expected_at,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL THEN json_build_object('name', st.name, 'color', st.color) END AS staff
    FROM e
    LEFT JOIN services s ON s.id = e.service_id
    LEFT JOIN staff st ON st.id = e.staff_id
    LEFT JOIN LATERAL (SELECT * FROM plan_queue(e.provider_id) x
                       WHERE e.status = 'waiting' AND x.entry_id = e.id) p ON true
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
      AND (p_provider_id = auth.uid() OR my_staff_id(p_provider_id) IS NOT NULL)
    ORDER BY q.scheduled_at, st.name
  ) t;
$$;

-- 4. Einreihen und Termine eintragen --------------------------------------

CREATE OR REPLACE FUNCTION check_in_customer(
  p_provider_id UUID, p_service_id UUID, p_customer_token TEXT, p_staff_id UUID DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_open BOOLEAN;
  v_mode TEXT;
  v_id   UUID;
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

  -- Automatische Zuteilung: der Mitarbeiter, bei dem dieser Kunde laut Plan zuerst drankommt
  IF p_staff_id IS NULL AND v_mode = 'auto' THEN
    UPDATE queue_entries q SET staff_id = p.lane_id
    FROM plan_queue(p_provider_id) p WHERE p.entry_id = v_id AND q.id = v_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION create_appointment(
  p_provider_id UUID, p_service_id UUID, p_staff_id UUID, p_starts_at TIMESTAMPTZ, p_customer_name TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_id UUID;
BEGIN
  -- Chef fuer alle, Mitarbeiter nur fuer sich
  IF p_provider_id IS DISTINCT FROM auth.uid()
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

-- 5. Aufrufen --------------------------------------------------------------

-- Liefert den aufgerufenen Eintrag, NULL wenn gerade niemand passt
DROP FUNCTION IF EXISTS advance_queue(UUID, UUID);
CREATE FUNCTION advance_queue(p_provider_id UUID, p_staff_id UUID DEFAULT NULL)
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

  v_next_id := pick_next_entry(p_provider_id, p_staff_id, now(), salon_day(now()));

  UPDATE queue_entries SET status = 'in_service', called_at = now(), staff_id = p_staff_id
  WHERE id = v_next_id;
  RETURN v_next_id;
END;
$$;

-- Einen bestimmten Kunden drannehmen: Termin ist frueher da, oder der Salon entscheidet anders
CREATE OR REPLACE FUNCTION call_queue_entry(p_entry_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_entry queue_entries;
BEGIN
  SELECT * INTO v_entry FROM queue_entries WHERE id = p_entry_id;
  IF v_entry.id IS NULL OR NOT COALESCE(
       (v_entry.provider_id = auth.uid()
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

-- 6. Aufraeumen und Rechte -------------------------------------------------

DROP FUNCTION IF EXISTS get_public_queue(UUID);          -- ersetzt durch get_customer_entry
DROP FUNCTION IF EXISTS get_staff_queue(UUID);           -- ersetzt durch get_queue_board
DROP FUNCTION IF EXISTS get_shortest_queue_staff(UUID);  -- macht check_in_customer selbst

REVOKE EXECUTE ON FUNCTION
  salon_day(TIMESTAMPTZ), check_appointment_overlap(), lane_candidates(UUID, UUID, DATE),
  pick_next_entry(UUID, UUID, TIMESTAMPTZ, DATE, UUID[]), plan_queue(UUID, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION
  get_queue_board(UUID), get_appointments(UUID, DATE), advance_queue(UUID, UUID), call_queue_entry(UUID, UUID),
  create_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TEXT)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  get_queue_board(UUID), get_appointments(UUID, DATE), advance_queue(UUID, UUID), call_queue_entry(UUID, UUID),
  create_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TEXT)
TO authenticated;

-- 7. Kaputte Umlaute in den Branchen-Vorlagen -----------------------------

UPDATE catalog_templates t SET category = v.category, name = v.name
FROM (VALUES
  ('94f4ddb4-b5f9-4bd0-9f51-eb9b5a09e0f3'::uuid, 'Friseur',    'Färben'),
  ('7498ba94-ea53-44ec-b88a-0225279eaae5',       'Friseur',    'Strähnen'),
  ('8ef46a42-046c-40b6-a99c-136f3e686cf4',       'Auto & KFZ', 'Ölwechsel'),
  ('06915584-5562-4816-a8c1-8ad3749bc645',       'Kosmetik',   'Maniküre'),
  ('850a5f78-19bf-48e1-a575-375e37e1c725',       'Kosmetik',   'Pediküre'),
  ('ba8639fe-5095-4438-ab4c-22288bbf921f',       'Behörde',    'Anmeldung'),
  ('cd535de5-3000-445d-857d-f74050357bbd',       'Behörde',    'Reisepass beantragen'),
  ('e727731a-97c0-4ca3-8838-5076fb7468a8',       'Behörde',    'Führerschein'),
  ('0795778c-9e44-40ff-a472-8b1da71b419a',       'Handwerk',   'Beratungsgespräch')
) AS v(id, category, name)
WHERE t.id = v.id;
