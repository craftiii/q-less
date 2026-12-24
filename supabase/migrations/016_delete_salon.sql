-- 016: Salon und Konto endgueltig loeschen
-- Nur der Chef selbst, nie der Support. Die App fragt Passwort und Salonname ab; beides prueft diese Funktion nach.

-- Hat sich dieser Nutzer in den letzten 5 Minuten mit Passwort angemeldet?
CREATE OR REPLACE FUNCTION signed_in_just_now()
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr', '[]'::jsonb)) a
    WHERE a ->> 'method' = 'password'
      AND to_timestamp((a ->> 'timestamp')::bigint) > now() - interval '5 minutes');
$$;

CREATE OR REPLACE FUNCTION delete_my_salon(p_name TEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_name   TEXT;
  v_logins UUID[];
BEGIN
  SELECT name INTO v_name FROM providers WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF NOT signed_in_just_now() THEN
    RAISE EXCEPTION 'Bitte gib dein Passwort noch einmal ein.';
  END IF;
  IF lower(btrim(COALESCE(p_name, ''))) <> lower(btrim(v_name)) THEN
    RAISE EXCEPTION 'Der Name des Salons stimmt nicht.';
  END IF;
  -- Dateien lassen sich nur ueber die Storage-API loeschen. Bleibt eine uebrig, waere sie fuer immer oeffentlich
  IF EXISTS (SELECT 1 FROM storage.objects
             WHERE bucket_id IN ('avatars', 'banners') AND split_part(name, '/', 1) = auth.uid()::text) THEN
    RAISE EXCEPTION 'Die Bilder konnten nicht gelöscht werden. Bitte noch einmal versuchen.';
  END IF;

  SELECT array_agg(user_id) INTO v_logins FROM staff WHERE provider_id = auth.uid() AND user_id IS NOT NULL;
  DELETE FROM providers WHERE id = auth.uid();  -- nimmt Team, Leistungen, Schlange, Termine und Supportdaten mit

  -- Logins des Teams, ausser jemand nutzt seinen auch als Kunde, in einem anderen Salon oder als Betreiber
  DELETE FROM auth.users u WHERE u.id = ANY (v_logins) AND u.id <> auth.uid()
    AND NOT EXISTS (SELECT 1 FROM providers WHERE id = u.id)
    AND NOT EXISTS (SELECT 1 FROM staff WHERE user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM customers WHERE user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = u.id);
  -- Der Betreiber behaelt seinen Login, sonst gaebe es niemanden mehr im Adminportal
  DELETE FROM auth.users u WHERE u.id = auth.uid()
    AND NOT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = u.id);
END;
$$;

REVOKE EXECUTE ON FUNCTION signed_in_just_now(), delete_my_salon(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_my_salon(TEXT) TO authenticated;
