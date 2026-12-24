-- 019: Neue Salons erst nach Freigabe. Bis dahin richtet der Chef alles ein, der Salon erscheint aber weder in der
-- Suche noch in der Naehe und nimmt keine Laufkunden an. Der Chef kann die Spalten nicht schreiben: 014 erlaubt ihm
-- nur einzelne Spalten.
DO $$ BEGIN
  -- Nur beim ersten Lauf, sonst wuerde eine Wiederholung wartende Salons freigeben
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'providers' AND column_name = 'approved_at') THEN
    ALTER TABLE providers ADD COLUMN approved_at TIMESTAMPTZ,   -- NULL = wartet auf Freigabe
                          ADD COLUMN approved_name TEXT;        -- Name bei der Freigabe, zeigt spaeteres Umbenennen
    UPDATE providers SET approved_at = now(), approved_name = name;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION salon_licensed(p_provider_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT approved_at IS NOT NULL AND NOT is_blocked AND (licensed_until IS NULL OR licensed_until >= salon_day(now()))
  FROM providers WHERE id = p_provider_id;
$$;

-- Gilt auch fuer einen neuen Namen nach der Freigabe
CREATE OR REPLACE FUNCTION admin_approve_salon(p_provider_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  UPDATE providers SET approved_at = COALESCE(approved_at, now()), approved_name = name WHERE id = p_provider_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Diesen Salon gibt es nicht.';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION admin_approve_salon(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_approve_salon(UUID) TO authenticated;

-- Wie 014, zusaetzlich die Freigabe. Wartende Salons zuerst
CREATE OR REPLACE FUNCTION admin_list_salons()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE((
    SELECT json_agg(json_build_object(
      'id', p.id, 'name', p.name, 'address', p.address, 'email', u.email, 'created_at', p.created_at,
      'approved_at', p.approved_at, 'approved_name', p.approved_name,
      'plan_type', p.plan_type, 'licensed_until', p.licensed_until, 'is_blocked', p.is_blocked, 'note', n.note,
      'staff_count', (SELECT count(*) FROM staff s WHERE s.provider_id = p.id AND s.is_active IS TRUE),
      'customers_30d', (SELECT count(*) FROM queue_entries q WHERE q.provider_id = p.id AND q.status = 'done'
                        AND q.completed_at > now() - interval '30 days'))
      ORDER BY p.approved_at IS NULL AND NOT p.is_blocked DESC, lower(p.name), p.id)
    FROM providers p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN provider_notes n ON n.provider_id = p.id), '[]'::json);
END;
$$;
