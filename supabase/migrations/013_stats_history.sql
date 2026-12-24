-- 013: Verlauf und Auswertung fuer Salon und Mitarbeiter.
-- Der Chef sieht alles, ein Mitarbeiter nur seine eigenen Zahlen.

-- 1. Wer hat abgesagt, und wann? ------------------------------------------

ALTER TABLE queue_entries
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
ALTER TABLE queue_entries DROP CONSTRAINT IF EXISTS queue_entries_cancelled_by_check;
ALTER TABLE queue_entries ADD CONSTRAINT queue_entries_cancelled_by_check CHECK (cancelled_by IN ('customer', 'salon'));

CREATE OR REPLACE FUNCTION cancel_customer_entry(p_customer_token TEXT)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE queue_entries SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer'
  WHERE customer_token = p_customer_token AND status IN ('waiting', 'in_service');
$$;

CREATE OR REPLACE FUNCTION remove_queue_entry(p_entry_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE queue_entries q SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon'
  WHERE q.id = p_entry_id AND q.status IN ('waiting', 'in_service')
    AND (q.provider_id = auth.uid()
         OR (my_staff_id(q.provider_id) IS NOT NULL
             AND (q.staff_id IS NULL OR q.staff_id = my_staff_id(q.provider_id))));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- 2. Abgeschlossene Vorgaenge, eine Quelle fuer Verlauf und Auswertung -----

-- kind: done | no_show (der Salon hat ihn entfernt) | cancelled (abgesagt)
-- minutes und wait_min bleiben leer, wenn sie nichts aussagen: durchgeklickt, "Fertig" vergessen, anderer Tag
CREATE OR REPLACE FUNCTION finished_entries(p_provider_id UUID, p_from DATE, p_to DATE, p_staff_id UUID DEFAULT NULL)
RETURNS TABLE (id UUID, kind TEXT, day DATE, at TIMESTAMPTZ, staff_id UUID, service_id UUID, is_appointment BOOLEAN,
               minutes INTEGER, planned INTEGER, wait_min INTEGER, late_min INTEGER)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  WITH e AS (
    SELECT q.*, s.duration_min,
      CASE WHEN q.status = 'done' THEN COALESCE(q.called_at, q.completed_at, q.checked_in_at)
           ELSE COALESCE(q.scheduled_at, q.cancelled_at, q.checked_in_at) END AS moment,
      extract(epoch FROM q.completed_at - q.called_at) / 60 AS took
    FROM queue_entries q JOIN services s ON s.id = q.service_id
    WHERE q.provider_id = p_provider_id AND q.status IN ('done', 'cancelled')
      AND (p_staff_id IS NULL OR q.staff_id = p_staff_id)
  )
  SELECT e.id,
    CASE WHEN e.status = 'done' THEN 'done'
         WHEN e.cancelled_by = 'salon' AND (e.scheduled_at IS NULL OR e.called_at IS NOT NULL) THEN 'no_show'
         ELSE 'cancelled' END,
    salon_day(e.moment), e.moment, e.staff_id, e.service_id, e.scheduled_at IS NOT NULL,
    CASE WHEN e.status = 'done' AND e.took BETWEEN 2 AND e.duration_min * 3 THEN round(e.took)::INTEGER END,
    e.duration_min,
    CASE WHEN e.status = 'done' AND e.scheduled_at IS NULL AND salon_day(e.called_at) = salon_day(e.checked_in_at)
         THEN round(extract(epoch FROM e.called_at - e.checked_in_at) / 60)::INTEGER END,
    CASE WHEN e.status = 'done' AND salon_day(e.called_at) = salon_day(e.scheduled_at)
         THEN GREATEST(0, round(extract(epoch FROM e.called_at - e.scheduled_at) / 60))::INTEGER END
  FROM e WHERE salon_day(e.moment) BETWEEN p_from AND p_to;
$$;
REVOKE EXECUTE ON FUNCTION finished_entries(UUID, DATE, DATE, UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION assert_stats_access(p_provider_id UUID, p_staff_id UUID)
RETURNS void LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $$
BEGIN
  IF p_provider_id = auth.uid() OR (p_staff_id IS NOT NULL AND my_staff_id(p_provider_id) = p_staff_id) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
END;
$$;
REVOKE EXECUTE ON FUNCTION assert_stats_access(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 3. Auswertung eines Zeitraums --------------------------------------------

CREATE OR REPLACE FUNCTION get_stats(p_provider_id UUID, p_from DATE, p_to DATE, p_staff_id UUID DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_result json;
BEGIN
  PERFORM assert_stats_access(p_provider_id, p_staff_id);
  IF p_to < p_from OR p_to - p_from > 366 THEN
    RAISE EXCEPTION 'Ungültiger Zeitraum.';
  END IF;

  WITH f AS MATERIALIZED (
    SELECT * FROM finished_entries(p_provider_id, p_from, p_to, p_staff_id)
  ), d AS (
    SELECT * FROM f WHERE kind = 'done'
  )
  SELECT json_build_object(
    'customers',    (SELECT count(*) FROM d),
    'previous',     (SELECT count(*) FROM finished_entries(
                       p_provider_id, p_from - (p_to - p_from + 1), p_from - 1, p_staff_id) p WHERE p.kind = 'done'),
    'appointments', (SELECT count(*) FROM d WHERE is_appointment),
    'on_time',      (SELECT count(*) FROM d WHERE late_min <= 5),
    'no_shows',     (SELECT count(*) FROM f WHERE kind = 'no_show'),
    'cancelled',    (SELECT count(*) FROM f WHERE kind = 'cancelled'),
    'avg_wait',     (SELECT round(avg(wait_min))::INTEGER FROM d),
    -- Ohne brauchbare Messung zaehlt die geplante Dauer
    'work_min',     (SELECT COALESCE(sum(COALESCE(minutes, planned)), 0) FROM d),
    'by_day', (
      SELECT json_agg(json_build_object('day', g::date, 'count', (SELECT count(*) FROM d WHERE d.day = g::date)) ORDER BY g)
      FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g),
    'by_hour', COALESCE((
      SELECT json_agg(json_build_object('hour', h, 'count', n) ORDER BY h) FROM (
        SELECT extract(hour FROM at AT TIME ZONE 'Europe/Berlin')::INTEGER AS h, count(*) AS n FROM d GROUP BY 1) x), '[]'),
    'by_service', COALESCE((
      SELECT json_agg(json_build_object('name', s.name, 'count', x.n, 'planned', s.duration_min,
                                        'avg_min', x.m, 'measured', x.measured) ORDER BY x.n DESC, s.name)
      FROM (SELECT service_id, count(*) AS n, round(avg(minutes))::INTEGER AS m, count(minutes) AS measured
            FROM d GROUP BY 1) x
      JOIN services s ON s.id = x.service_id), '[]'),
    'by_staff', CASE WHEN p_staff_id IS NULL THEN COALESCE((
      SELECT json_agg(json_build_object('id', st.id, 'name', st.name, 'color', st.color, 'avatar_path', st.avatar_path,
                                        'count', COALESCE(x.n, 0), 'work_min', COALESCE(x.m, 0)) ORDER BY st.created_at, st.id)
      FROM staff st LEFT JOIN (
        SELECT staff_id, count(*) AS n, sum(COALESCE(minutes, planned)) AS m FROM d GROUP BY 1) x ON x.staff_id = st.id
      WHERE st.provider_id = p_provider_id AND (st.is_active IS TRUE OR x.n > 0)), '[]') END
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- 4. Verlauf eines Tages ---------------------------------------------------

CREATE OR REPLACE FUNCTION get_history(p_provider_id UUID, p_day DATE, p_staff_id UUID DEFAULT NULL)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM assert_stats_access(p_provider_id, p_staff_id);
  RETURN COALESCE((
    SELECT json_agg(json_build_object(
      'id', f.id, 'kind', f.kind, 'at', f.at, 'is_appointment', f.is_appointment, 'customer_name', q.customer_name,
      'minutes', f.minutes, 'planned', f.planned, 'wait_min', f.wait_min, 'service', s.name,
      'staff', CASE WHEN st.id IS NOT NULL THEN json_build_object('name', st.name, 'color', st.color) END)
      ORDER BY f.at DESC, f.id)
    FROM finished_entries(p_provider_id, p_day, p_day, p_staff_id) f
    JOIN queue_entries q ON q.id = f.id
    JOIN services s ON s.id = f.service_id
    LEFT JOIN staff st ON st.id = f.staff_id), '[]'::json);
END;
$$;

REVOKE EXECUTE ON FUNCTION get_stats(UUID, DATE, DATE, UUID), get_history(UUID, DATE, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_stats(UUID, DATE, DATE, UUID), get_history(UUID, DATE, UUID) TO authenticated;
