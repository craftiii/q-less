-- 011: Unter Laufkunden zaehlt nur noch die Ankunft.
--
-- Loest Regel 3 aus 010 ab: Wer den Mitarbeiter gewaehlt hat, kommt nicht mehr vor "Egal".
-- Termine und das Fuellen von Luecken bleiben unveraendert. Rechte bleiben durch REPLACE erhalten.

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
  ORDER BY c.scheduled_at NULLS LAST, c.pos, c.id
  LIMIT 1;
$$;
