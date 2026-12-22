-- 007: Repo an den Live-Stand vom 22.12.2026 angleichen.
-- Die Live-Datenbank wurde im Juni teils von Hand geaendert. Diese Migration bildet
-- diesen Stand unveraendert ab, damit sich die Datenbank allein aus dem Repo aufbauen laesst.
-- Sie aendert live nichts. Rechte-Korrekturen folgen in einer eigenen Migration.

-- Diese beiden Indizes aus 005 fehlen live
DROP INDEX IF EXISTS staff_user_id_idx;
DROP INDEX IF EXISTS staff_email_idx;

-- Policies
DROP POLICY IF EXISTS "Customer sees own entry" ON queue_entries;
DROP POLICY IF EXISTS "Customer updates own geo" ON queue_entries;
DROP POLICY IF EXISTS "Provider sees own ratings" ON ratings;
DROP POLICY IF EXISTS "Staff sees own ratings" ON ratings;
DROP POLICY IF EXISTS "Customer submits rating" ON ratings;
DROP POLICY IF EXISTS "Staff reads own profile" ON staff;
DROP POLICY IF EXISTS "Staff updates own profile" ON staff;
DROP POLICY IF EXISTS "Anyone can read templates" ON catalog_templates;
CREATE POLICY "Anyone can read templates" ON catalog_templates FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone reads provider by qr_token" ON providers;
CREATE POLICY "Anyone reads provider by qr_token" ON providers FOR SELECT USING (true);
DROP POLICY IF EXISTS "Provider inserts own profile" ON providers;
CREATE POLICY "Provider inserts own profile" ON providers FOR INSERT WITH CHECK ((id = auth.uid()));
DROP POLICY IF EXISTS "Provider reads own profile" ON providers;
CREATE POLICY "Provider reads own profile" ON providers FOR SELECT USING ((id = auth.uid()));
DROP POLICY IF EXISTS "Provider updates own profile" ON providers;
CREATE POLICY "Provider updates own profile" ON providers FOR UPDATE USING ((id = auth.uid()));
DROP POLICY IF EXISTS "Customer inserts own entry" ON queue_entries;
CREATE POLICY "Customer inserts own entry" ON queue_entries FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Provider manages own queue" ON queue_entries;
CREATE POLICY "Provider manages own queue" ON queue_entries FOR ALL USING ((provider_id = auth.uid()));
DROP POLICY IF EXISTS "Provider sees own queue" ON queue_entries;
CREATE POLICY "Provider sees own queue" ON queue_entries FOR SELECT USING ((provider_id = auth.uid()));
DROP POLICY IF EXISTS "Anyone reads active services" ON services;
CREATE POLICY "Anyone reads active services" ON services FOR SELECT USING ((is_active = true));
DROP POLICY IF EXISTS "Provider manages own services" ON services;
CREATE POLICY "Provider manages own services" ON services FOR ALL USING ((provider_id = auth.uid()));
DROP POLICY IF EXISTS "Anyone reads active staff" ON staff;
CREATE POLICY "Anyone reads active staff" ON staff FOR SELECT USING ((is_active = true));
DROP POLICY IF EXISTS "Provider manages own staff" ON staff;
CREATE POLICY "Provider manages own staff" ON staff FOR ALL USING ((provider_id = auth.uid()));

-- RLS und Tabellenrechte
ALTER TABLE catalog_templates ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON catalog_templates FROM anon, authenticated;
GRANT SELECT ON catalog_templates TO anon;
GRANT SELECT ON catalog_templates TO authenticated;
ALTER TABLE providers ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON providers FROM anon, authenticated;
GRANT SELECT ON providers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON providers TO authenticated;
ALTER TABLE queue_entries ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON queue_entries FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON queue_entries TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON queue_entries TO authenticated;
ALTER TABLE ratings DISABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON ratings FROM anon, authenticated;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON services FROM anon, authenticated;
GRANT SELECT ON services TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON services TO authenticated;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE ON staff FROM anon, authenticated;
GRANT SELECT ON staff TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON staff TO authenticated;

-- Funktionen
DROP FUNCTION IF EXISTS check_in_customer(uuid, uuid, text, uuid);
CREATE OR REPLACE FUNCTION public.advance_queue(p_provider_id uuid, p_staff_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE v_next_id UUID; BEGIN UPDATE queue_entries SET status = 'done', completed_at = now() WHERE provider_id = p_provider_id AND status = 'in_service' AND (p_staff_id IS NULL OR staff_id = p_staff_id); SELECT id INTO v_next_id FROM queue_entries WHERE provider_id = p_provider_id AND status = 'waiting' AND ((p_staff_id IS NOT NULL AND staff_id = p_staff_id) OR staff_id IS NULL) ORDER BY CASE WHEN staff_id = p_staff_id THEN 0 ELSE 1 END, position ASC LIMIT 1; UPDATE queue_entries SET status = 'in_service', called_at = now(), staff_id = p_staff_id WHERE id = v_next_id; WITH ranked AS (SELECT id, ROW_NUMBER() OVER (ORDER BY position ASC) AS new_pos FROM queue_entries WHERE provider_id = p_provider_id AND status = 'waiting') UPDATE queue_entries q SET position = r.new_pos FROM ranked r WHERE q.id = r.id; END; $function$;

CREATE OR REPLACE FUNCTION public.cancel_customer_entry(p_customer_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  UPDATE queue_entries
  SET status = 'cancelled'
  WHERE customer_token = p_customer_token
    AND status IN ('waiting', 'in_service');
$function$;

CREATE OR REPLACE FUNCTION public.check_in_customer(p_provider_id uuid, p_service_id uuid, p_customer_token text, p_staff_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_position INTEGER;
BEGIN
  SELECT COALESCE(MAX(position), 0) + 1 INTO v_position
  FROM queue_entries
  WHERE provider_id = p_provider_id
    AND (p_staff_id IS NULL OR staff_id = p_staff_id)
    AND status IN ('waiting', 'in_service');

  INSERT INTO queue_entries (provider_id, service_id, customer_token, staff_id, position, status)
  VALUES (p_provider_id, p_service_id, p_customer_token, p_staff_id, v_position, 'waiting');
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_customer_entry(p_customer_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result JSON;
BEGIN
  SELECT row_to_json(t) INTO result
  FROM (
    SELECT qe.*,
      json_build_object('name', s.name, 'duration_min', s.duration_min, 'buffer_min', s.buffer_min) AS services,
      CASE WHEN st.id IS NOT NULL THEN json_build_object('name', st.name, 'color', st.color) ELSE NULL END AS staff
    FROM queue_entries qe
    LEFT JOIN services s ON s.id = qe.service_id
    LEFT JOIN staff st ON st.id = qe.staff_id
    WHERE qe.customer_token = p_customer_token
    ORDER BY qe.checked_in_at DESC
    LIMIT 1
  ) t;
  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_staff_profile()
 RETURNS staff
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$ DECLARE v_staff staff; BEGIN SELECT * INTO v_staff FROM staff WHERE user_id = auth.uid() LIMIT 1; RETURN v_staff; END; $function$;

CREATE OR REPLACE FUNCTION public.get_public_queue(p_provider_id uuid)
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT json_agg(row_to_json(t))
  FROM (
    SELECT qe.id, qe.position AS pos, qe.status, qe.staff_id,
           qe.service_id, s.duration_min, s.buffer_min
    FROM queue_entries qe
    JOIN services s ON s.id = qe.service_id
    WHERE qe.provider_id = p_provider_id
      AND qe.status IN ('waiting', 'in_service')
    ORDER BY qe.position ASC
  ) t;
$function$;

CREATE OR REPLACE FUNCTION public.get_shortest_queue_staff(p_provider_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_staff_id UUID;
BEGIN
  SELECT s.id INTO v_staff_id
  FROM staff s
  LEFT JOIN queue_entries q
    ON q.staff_id = s.id AND q.status IN ('waiting','in_service')
  WHERE s.provider_id = p_provider_id AND s.is_active = true
  GROUP BY s.id
  ORDER BY COUNT(q.id) ASC
  LIMIT 1;
  RETURN v_staff_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.link_staff_account(p_staff_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$ BEGIN UPDATE staff SET user_id = auth.uid(), invite_status = 'accepted' WHERE id = p_staff_id AND user_id IS NULL; END; $function$;

CREATE OR REPLACE FUNCTION public.mark_alert_sent(p_customer_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  UPDATE queue_entries
  SET alert_sent = true
  WHERE customer_token = p_customer_token;
$function$;

CREATE OR REPLACE FUNCTION public.set_fcm_token(p_customer_token text, p_fcm_token text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$ BEGIN UPDATE queue_entries SET fcm_token = p_fcm_token WHERE customer_token = p_customer_token AND status IN ('waiting', 'in_service'); END; $function$;

CREATE OR REPLACE FUNCTION public.update_customer_geo(p_customer_token text, p_lat double precision, p_lng double precision)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  UPDATE queue_entries
  SET geo_lat = p_lat, geo_lng = p_lng, geo_updated_at = now()
  WHERE customer_token = p_customer_token
    AND status IN ('waiting', 'in_service');
$function$;

-- Realtime
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'staff') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE staff;
  END IF;
END $$;

-- Branchen-Vorlagen
INSERT INTO catalog_templates (id, category, name, duration_min) VALUES
  ('16befd11-4dc0-40ed-8525-d2049cc4e1c5', 'Friseur', 'Herrenhaarschnitt', 20),
  ('16619823-b138-4bae-855f-615dcfcc5e9b', 'Friseur', 'Damenhaarschnitt', 45),
  ('393f7ac5-1010-4977-9b65-fa2049f23d91', 'Friseur', 'Kurzhaarschnitt', 15),
  ('94f4ddb4-b5f9-4bd0-9f51-eb9b5a09e0f3', 'Friseur', 'F�rben', 90),
  ('7498ba94-ea53-44ec-b88a-0225279eaae5', 'Friseur', 'Str�hnen', 60),
  ('b1abe3b0-519a-4195-a99a-9e140fdc69c2', 'Friseur', 'Bart trimmen', 15),
  ('461da05f-6638-41a5-b6dc-1dcfd1cf242f', 'Friseur', 'Rasur', 20),
  ('c6318d55-d694-421e-b193-1fce947883dc', 'Barbershop', 'Haarschnitt + Bart', 40),
  ('12aa8d26-f2ac-4dbd-a40a-eab90157f42c', 'Barbershop', 'Klassische Rasur', 30),
  ('00f4f7f5-e69b-455a-953d-7074996e5258', 'Barbershop', 'Kinder-Haarschnitt', 15),
  ('8ef46a42-046c-40b6-a99c-136f3e686cf4', 'Auto & KFZ', '�lwechsel', 30),
  ('4c330971-3c12-4379-9e03-e00f18648a8f', 'Auto & KFZ', 'Reifenwechsel', 45),
  ('6640f6e2-cf5b-41df-a59e-265abcdf35c7', 'Auto & KFZ', 'HU/AU Vorbereitung', 60),
  ('2242e9e2-d7ac-4b08-9abc-7b544a096691', 'Auto & KFZ', 'Inspektion klein', 90),
  ('7ba8dd1d-2813-4ce8-9e2b-e87cadf60a33', 'Auto & KFZ', 'Klimaservice', 45),
  ('e03d77a4-b2cb-4d05-9060-d5fe77d73dc3', 'Kosmetik', 'Gesichtsbehandlung', 60),
  ('06915584-5562-4816-a8c1-8ad3749bc645', 'Kosmetik', 'Manik�re', 45),
  ('850a5f78-19bf-48e1-a575-375e37e1c725', 'Kosmetik', 'Pedik�re', 50),
  ('73f2ed35-90aa-4f6c-9eff-477a076291a3', 'Kosmetik', 'Waxing Beine', 40),
  ('050868ff-475a-4d25-af51-323f388f8d9a', 'Kosmetik', 'Augenbrauen formen', 20),
  ('2a083e26-8bbc-4906-8df3-9d7793d33e40', 'Arzt / Praxis', 'Allgemeine Beratung', 15),
  ('0285c3e0-4a92-4674-87e2-63b8d5620b77', 'Arzt / Praxis', 'Blutabnahme', 10),
  ('4514ca91-d641-4945-8904-abd019ddec5c', 'Arzt / Praxis', 'Impfung', 10),
  ('e3850d75-8660-4d74-89b7-4a006bb8047e', 'Arzt / Praxis', 'EKG', 20),
  ('ba8639fe-5095-4438-ab4c-22288bbf921f', 'Beh�rde', 'Anmeldung', 15),
  ('cd535de5-3000-445d-857d-f74050357bbd', 'Beh�rde', 'Reisepass beantragen', 20),
  ('e727731a-97c0-4ca3-8838-5076fb7468a8', 'Beh�rde', 'F�hrerschein', 15),
  ('0795778c-9e44-40ff-a472-8b1da71b419a', 'Handwerk', 'Beratungsgespr�ch', 30),
  ('7b452080-2a72-4144-b3a9-f8e3afae3076', 'Handwerk', 'Kostenvoranschlag', 45),
  ('cc50625b-a9e5-4372-b7be-d996324130d9', 'Handwerk', 'Reparatur klein', 60)
ON CONFLICT (id) DO NOTHING;
