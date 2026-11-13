-- 006: Fix advance_queue clobbering called_at; track service completion separately.
--
-- Bug: advance_queue() set `called_at = now()` again when marking an entry 'done'.
-- That overwrote the real "called into service" timestamp, so wait-time stats
-- (called_at - checked_in_at) silently included the entire service duration and were
-- inflated, and the actual service duration could not be measured at all.
--
-- Fix: record completion in a dedicated `completed_at` column and leave `called_at`
-- untouched once set. `called_at` IS the service-start (only ever set when a customer
-- is pulled into service), so no separate `started_at` is needed.
--   wait time      = called_at    - checked_in_at
--   service length = completed_at - called_at

ALTER TABLE queue_entries
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- Drop the stale single-arg overload from migration 001 (superseded by the
-- staff-aware version below). The frontend always calls the 2-arg form.
DROP FUNCTION IF EXISTS advance_queue(uuid);

CREATE OR REPLACE FUNCTION advance_queue(p_provider_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $func$
DECLARE
  v_next_id UUID;
BEGIN
  -- Mark current in_service entry for this staff as done.
  -- Record completion; do NOT touch called_at (the service-start timestamp).
  UPDATE queue_entries
  SET status = 'done', completed_at = now()
  WHERE provider_id = p_provider_id
    AND status = 'in_service'
    AND (p_staff_id IS NULL OR staff_id = p_staff_id);

  -- Find next: prefer staff's own assigned queue, then unassigned pool.
  SELECT id INTO v_next_id
  FROM queue_entries
  WHERE provider_id = p_provider_id
    AND status = 'waiting'
    AND (
      (p_staff_id IS NOT NULL AND staff_id = p_staff_id)
      OR staff_id IS NULL
    )
  ORDER BY
    CASE WHEN staff_id = p_staff_id THEN 0 ELSE 1 END,
    position ASC
  LIMIT 1;

  -- Call that customer (service start) and assign them to this staff member.
  UPDATE queue_entries
  SET status = 'in_service', called_at = now(), staff_id = p_staff_id
  WHERE id = v_next_id;

  -- Reindex positions for remaining waiting entries.
  WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY position ASC) AS new_pos
    FROM queue_entries
    WHERE provider_id = p_provider_id AND status = 'waiting'
  )
  UPDATE queue_entries q
  SET position = r.new_pos
  FROM ranked r
  WHERE q.id = r.id;
END;
$func$;
