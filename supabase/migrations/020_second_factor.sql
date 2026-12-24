-- 020: Zweiter Faktor. Wer einen eingerichtet hat, kommt nur mit bestaetigtem Code (aal2) in Adminportal und Salon.
-- Nur in der Oberflaeche geprueft, wuerde ein gestohlenes Passwort an der App vorbei weiter reichen.
CREATE OR REPLACE FUNCTION second_factor_ok()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal' = 'aal2', false)
    OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors WHERE user_id = auth.uid() AND status::text = 'verified');
$$;
REVOKE EXECUTE ON FUNCTION second_factor_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION second_factor_ok() TO authenticated;  -- sagt nur etwas ueber einen selbst

CREATE OR REPLACE FUNCTION is_platform_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = auth.uid()) AND second_factor_ok();
$$;

CREATE OR REPLACE FUNCTION my_support_salon()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT support_salon_of(auth.uid()) WHERE second_factor_ok();
$$;

CREATE OR REPLACE FUNCTION can_manage_salon(p_provider_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT manages_salon(auth.uid(), p_provider_id) AND second_factor_ok();
$$;

-- Die Regeln der Tabellen vergleichen direkt mit auth.uid(). RESTRICTIVE gilt zusaetzlich zu allen anderen
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['providers', 'services', 'staff', 'queue_entries'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Second factor" ON %I', t);
    EXECUTE format('CREATE POLICY "Second factor" ON %I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT second_factor_ok()))', t);
  END LOOP;
END $$;
