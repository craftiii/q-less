-- 017: Laden auswaehlen. Angemeldete suchen einen Salon nach Name oder Ort.
-- Erst ab 3 Zeichen und hoechstens 10 Treffer: eine Suche, kein Verzeichnis aller Salons.
CREATE OR REPLACE FUNCTION search_salons(p_query TEXT)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH q AS (SELECT lower(btrim(COALESCE(p_query, ''))) AS text),
  hits AS (
    SELECT p.*, strpos(lower(p.name), q.text) = 1 AS starts FROM providers p, q
    WHERE length(q.text) >= 3 AND salon_licensed(p.id)
      AND (strpos(lower(p.name), q.text) > 0 OR strpos(lower(COALESCE(p.address, '')), q.text) > 0)
    ORDER BY starts DESC, lower(p.name), p.id LIMIT 10
  )
  SELECT COALESCE(json_agg(json_build_object(
    'name', name, 'address', address, 'qr_token', qr_token, 'queue_open', queue_open IS NOT FALSE,
    'waiting', (SELECT count(*) FROM queue_entries e WHERE e.provider_id = hits.id AND e.scheduled_at IS NULL
                AND e.status = 'waiting')) ORDER BY starts DESC, lower(name), id), '[]'::json)
  FROM hits;
$$;
REVOKE EXECUTE ON FUNCTION search_salons(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_salons(TEXT) TO authenticated;
