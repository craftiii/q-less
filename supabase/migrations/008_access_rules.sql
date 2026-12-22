-- 008: Zugriffsregeln je Rolle.
--   Fremder / Gast:  Salon per QR-Token, Leistungen, Name + Farbe der Mitarbeiter, eigener Eintrag per Token
--   Mitarbeiter:     Warteschlange des eigenen Salons sehen, eigene Lane weiterschalten, eigenes Profil
--   Gesperrt:        nichts davon, sofort (Pruefung bei jedem Zugriff, nicht nur beim Login)
--   Chef:            alles im eigenen Salon

-- 1. Hilfsfunktionen -------------------------------------------------------

-- staff.id des angemeldeten, aktiven und nicht gesperrten Mitarbeiters in diesem Salon
CREATE OR REPLACE FUNCTION my_staff_id(p_provider_id UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id FROM staff
  WHERE user_id = auth.uid() AND provider_id = p_provider_id
    AND is_active IS TRUE AND is_suspended IS NOT TRUE
  LIMIT 1;
$$;

-- 2. Tabellenrechte --------------------------------------------------------

REVOKE ALL ON providers, services, staff, queue_entries, ratings, catalog_templates FROM anon;
GRANT SELECT ON services, catalog_templates TO anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON providers, services, staff, queue_entries, ratings, catalog_templates FROM authenticated;

-- Bewertungen sind noch nicht in Benutzung: komplett zu
ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads provider by qr_token" ON providers;
DROP POLICY IF EXISTS "Anyone reads active staff" ON staff;
DROP POLICY IF EXISTS "Customer inserts own entry" ON queue_entries;
DROP POLICY IF EXISTS "Provider sees own queue" ON queue_entries;  -- in "manages own queue" enthalten

DROP POLICY IF EXISTS "Staff reads salon queue" ON queue_entries;
CREATE POLICY "Staff reads salon queue" ON queue_entries FOR SELECT TO authenticated
  USING (my_staff_id(provider_id) IS NOT NULL);

-- Ein Login gehoert zu genau einem Mitarbeiter
CREATE UNIQUE INDEX IF NOT EXISTS staff_user_id_idx ON staff(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS staff_email_idx   ON staff(email)   WHERE email   IS NOT NULL;

-- 3. Oeffentlich fuer den Check-in ----------------------------------------

CREATE OR REPLACE FUNCTION get_provider_by_qr(p_qr_token TEXT)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object('id', id, 'name', name, 'address', address,
                           'staff_assignment', staff_assignment, 'queue_open', queue_open)
  FROM providers WHERE qr_token = p_qr_token;
$$;

CREATE OR REPLACE FUNCTION get_public_staff(p_provider_id UUID)
RETURNS TABLE (id UUID, name TEXT, color TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.id, s.name, s.color FROM staff s
  WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE
  ORDER BY s.created_at;
$$;

CREATE OR REPLACE FUNCTION check_in_customer(
  p_provider_id UUID, p_service_id UUID, p_customer_token TEXT, p_staff_id UUID DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_open     BOOLEAN;
  v_position INTEGER;
BEGIN
  -- Sperrt den Salon kurz, damit zwei Kunden nie dieselbe Position bekommen
  SELECT queue_open IS NOT FALSE INTO v_open FROM providers WHERE id = p_provider_id FOR UPDATE;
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

  SELECT COALESCE(MAX(position), 0) + 1 INTO v_position
  FROM queue_entries
  WHERE provider_id = p_provider_id
    AND (p_staff_id IS NULL OR staff_id = p_staff_id)
    AND status IN ('waiting', 'in_service');

  INSERT INTO queue_entries (provider_id, service_id, customer_token, staff_id, position, status)
  VALUES (p_provider_id, p_service_id, p_customer_token, p_staff_id, v_position, 'waiting');
END;
$$;

-- 4. Warteschlange bedienen ------------------------------------------------

CREATE OR REPLACE FUNCTION advance_queue(p_provider_id UUID, p_staff_id UUID DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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

  -- Eigene Lane zuerst, dann der Pool ("Egal")
  SELECT id INTO v_next_id FROM queue_entries
  WHERE provider_id = p_provider_id AND status = 'waiting'
    AND ((p_staff_id IS NOT NULL AND staff_id = p_staff_id) OR staff_id IS NULL)
  ORDER BY CASE WHEN staff_id = p_staff_id THEN 0 ELSE 1 END, position
  LIMIT 1;

  UPDATE queue_entries SET status = 'in_service', called_at = now(), staff_id = p_staff_id
  WHERE id = v_next_id;

  WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY position) AS new_pos
    FROM queue_entries WHERE provider_id = p_provider_id AND status = 'waiting')
  UPDATE queue_entries q SET position = r.new_pos FROM ranked r WHERE q.id = r.id;
END;
$$;

-- No-Show: Chef alles im Salon, Mitarbeiter eigene Kunden und "Egal"-Kunden
CREATE OR REPLACE FUNCTION remove_queue_entry(p_entry_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE queue_entries q SET status = 'cancelled'
  WHERE q.id = p_entry_id AND q.status IN ('waiting', 'in_service')
    AND (q.provider_id = auth.uid()
         OR (my_staff_id(q.provider_id) IS NOT NULL
             AND (q.staff_id IS NULL OR q.staff_id = my_staff_id(q.provider_id))));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Warteschlange fuer das Staff-Dashboard: Kollegen nur mit Name und Farbe, ohne Kundendaten
CREATE OR REPLACE FUNCTION get_staff_queue(p_provider_id UUID)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT q.id, q.provider_id, q.service_id, q.staff_id, q.position, q.status, q.checked_in_at, q.called_at,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL
        THEN json_build_object('id', st.id, 'name', st.name, 'color', st.color) END AS staff
    FROM queue_entries q
    JOIN services s ON s.id = q.service_id
    LEFT JOIN staff st ON st.id = q.staff_id
    WHERE q.provider_id = p_provider_id AND q.status IN ('waiting', 'in_service')
      AND my_staff_id(p_provider_id) IS NOT NULL
    ORDER BY q.position
  ) t;
$$;

-- 5. Mitarbeiterkonto ------------------------------------------------------

-- Nur die drei Profilfelder: Salon, Sperre und Login kann ein Mitarbeiter nicht aendern
CREATE OR REPLACE FUNCTION update_my_staff_profile(p_name TEXT, p_bio TEXT, p_specialties TEXT[])
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_result json;
BEGIN
  IF btrim(coalesce(p_name, '')) = '' THEN
    RAISE EXCEPTION 'Der Name darf nicht leer sein.';
  END IF;
  UPDATE staff SET name = btrim(p_name), bio = p_bio, specialties = COALESCE(p_specialties, '{}')
  WHERE user_id = auth.uid() AND is_active IS TRUE AND is_suspended IS NOT TRUE
  RETURNING json_build_object('name', name, 'bio', bio, 'specialties', specialties) INTO v_result;
  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  RETURN v_result;
END;
$$;

-- Einladung annehmen: nur mit genau der E-Mail, an die der Chef eingeladen hat
CREATE OR REPLACE FUNCTION link_staff_account(p_staff_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE staff s SET user_id = auth.uid(), invite_status = 'accepted'
  WHERE s.id = p_staff_id
    AND (s.user_id = auth.uid()
         OR (s.user_id IS NULL AND lower(s.email) =
              (SELECT lower(u.email) FROM auth.users u WHERE u.id = auth.uid())));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;

ALTER FUNCTION get_my_staff_profile()                                   SET search_path TO 'public';
ALTER FUNCTION cancel_customer_entry(TEXT)                              SET search_path TO 'public';
ALTER FUNCTION mark_alert_sent(TEXT)                                    SET search_path TO 'public';
ALTER FUNCTION set_fcm_token(TEXT, TEXT)                                SET search_path TO 'public';
ALTER FUNCTION update_customer_geo(TEXT, DOUBLE PRECISION, DOUBLE PRECISION) SET search_path TO 'public';

-- 6. Wer welche Funktion aufrufen darf ------------------------------------

REVOKE EXECUTE ON FUNCTION
  my_staff_id(UUID), advance_queue(UUID, UUID), remove_queue_entry(UUID), get_staff_queue(UUID),
  update_my_staff_profile(TEXT, TEXT, TEXT[]), link_staff_account(UUID), get_my_staff_profile()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  my_staff_id(UUID), advance_queue(UUID, UUID), remove_queue_entry(UUID), get_staff_queue(UUID),
  update_my_staff_profile(TEXT, TEXT, TEXT[]), link_staff_account(UUID), get_my_staff_profile()
TO authenticated;
GRANT EXECUTE ON FUNCTION get_provider_by_qr(TEXT), get_public_staff(UUID) TO anon, authenticated;
