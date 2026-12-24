-- 018: Haertung. Die Angriffe dazu stehen in tests/security.test.js

-- 1. Warteschlange: aus der Tabelle nur lesen, was fuer Realtime noetig ist, und nur den Mitarbeiter umbuchen.
--    Wartemarke, Standort und Kundenname waren fuer Chef und Team lesbar, Eintraege frei beschreibbar.
REVOKE ALL ON queue_entries FROM anon, authenticated;
GRANT SELECT (id, provider_id, service_id, staff_id, position, status, checked_in_at, called_at, completed_at,
              scheduled_at, cancelled_at, cancelled_by) ON queue_entries TO authenticated;
GRANT UPDATE (staff_id) ON queue_entries TO authenticated;

CREATE OR REPLACE FUNCTION check_entry_staff()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM staff WHERE id = NEW.staff_id AND provider_id = NEW.provider_id) THEN
    RAISE EXCEPTION 'Diesen Mitarbeiter gibt es hier nicht.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION check_entry_staff() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS queue_entries_staff ON queue_entries;
CREATE TRIGGER queue_entries_staff BEFORE INSERT OR UPDATE OF staff_id ON queue_entries
  FOR EACH ROW WHEN (NEW.staff_id IS NOT NULL) EXECUTE FUNCTION check_entry_staff();

-- 2. Leistungen: je Salon statt als Liste aller Salons
CREATE OR REPLACE FUNCTION get_public_services(p_provider_id UUID)
RETURNS TABLE (id UUID, name TEXT, duration_min INTEGER, buffer_min INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.id, s.name, s.duration_min, s.buffer_min FROM services s
  WHERE s.provider_id = p_provider_id AND s.is_active IS TRUE ORDER BY s.name;
$$;
REVOKE EXECUTE ON FUNCTION get_public_services(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_services(UUID) TO anon, authenticated;
DROP POLICY IF EXISTS "Anyone reads active services" ON services;
REVOKE ALL ON services FROM anon;

-- 3. Einreihen begrenzen. Die Adresse des Anschlusses wird nur als Pruefsumme und hoechstens bis zur
--    naechsten Einreihung nach Ablauf der 10 Minuten gespeichert.
CREATE TABLE IF NOT EXISTS check_in_log (
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  ip_hash     TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS check_in_log_at ON check_in_log (at);
ALTER TABLE check_in_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON check_in_log FROM anon, authenticated;

CREATE OR REPLACE FUNCTION check_in_limits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  -- Setzt Cloudflare vor Supabase, der Besucher kann den Wert nicht selbst bestimmen
  v_ip   TEXT := nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip';
  v_hash TEXT;
BEGIN
  -- check_in_customer sperrt den Salon, deshalb zaehlen gleichzeitige Versuche richtig
  IF EXISTS (SELECT 1 FROM queue_entries
             WHERE provider_id = NEW.provider_id AND customer_token = NEW.customer_token AND scheduled_at IS NULL
               AND status = 'waiting' AND checked_in_at > now() - interval '12 hours') THEN
    RAISE EXCEPTION 'Du stehst hier schon an. Deine Wartemarke gilt weiter.';
  END IF;
  IF (SELECT count(*) FROM queue_entries
      WHERE provider_id = NEW.provider_id AND status = 'waiting' AND scheduled_at IS NULL) >= 100 THEN
    RAISE EXCEPTION 'Die Warteschlange ist gerade voll. Bitte versuch es später noch einmal.';
  END IF;

  DELETE FROM check_in_log WHERE at <= now() - interval '10 minutes';
  IF v_ip IS NOT NULL THEN
    v_hash := encode(sha256(convert_to(NEW.provider_id || v_ip, 'UTF8')), 'hex');
    IF (SELECT count(*) FROM check_in_log WHERE ip_hash = v_hash) >= 10 THEN
      RAISE EXCEPTION 'Gerade kommen zu viele Anmeldungen von diesem Anschluss. Bitte in 10 Minuten noch einmal versuchen.';
    END IF;
    INSERT INTO check_in_log (provider_id, ip_hash) VALUES (NEW.provider_id, v_hash);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION check_in_limits() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS queue_entries_limits ON queue_entries;
CREATE TRIGGER queue_entries_limits BEFORE INSERT ON queue_entries
  FOR EACH ROW WHEN (NEW.scheduled_at IS NULL AND NEW.status = 'waiting') EXECUTE FUNCTION check_in_limits();

-- 4. Laengen und Formate
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_text_limits, ADD CONSTRAINT staff_text_limits
  CHECK (length(name) <= 60 AND length(bio) <= 300 AND color ~ '^#[0-9a-fA-F]{6}$');
ALTER TABLE providers DROP CONSTRAINT IF EXISTS providers_text_limits, ADD CONSTRAINT providers_text_limits
  CHECK (length(name) <= 80 AND length(address) <= 200 AND qr_token ~ '^[A-Za-z0-9_-]{1,64}$');
ALTER TABLE services DROP CONSTRAINT IF EXISTS services_limits, ADD CONSTRAINT services_limits
  CHECK (length(name) <= 80 AND duration_min BETWEEN 1 AND 600 AND buffer_min BETWEEN 0 AND 240);
ALTER TABLE queue_entries DROP CONSTRAINT IF EXISTS queue_entries_text_limits, ADD CONSTRAINT queue_entries_text_limits
  CHECK (length(customer_token) <= 64 AND length(fcm_token) <= 4096);

-- 5. Bilder: nur <uuid>.jpg an der vorgesehenen Stelle, hoechstens 10 je Ordner.
--    Dass der Inhalt als Bild ausgeliefert wird, erzwingt der Bucket (nur image/jpeg).
CREATE OR REPLACE FUNCTION may_upload(p_bucket TEXT, p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p_path ~ ('^([0-9a-f-]{36}/){' || CASE p_bucket WHEN 'avatars' THEN 2 ELSE 1 END || '}[0-9a-f-]{36}\.jpg$')
    AND CASE p_bucket WHEN 'avatars' THEN can_edit_avatar(p_path)
                      WHEN 'banners' THEN can_manage_salon(split_part(p_path, '/', 1)::uuid) ELSE false END
    AND (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = p_bucket
           AND starts_with(o.name, regexp_replace(p_path, '[^/]*$', ''))) < 10;
$$;
REVOKE EXECUTE ON FUNCTION may_upload(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION may_upload(TEXT, TEXT) TO authenticated;
DROP POLICY IF EXISTS "Avatars: upload own" ON storage.objects;
DROP POLICY IF EXISTS "Banners: upload own" ON storage.objects;
CREATE POLICY "Avatars: upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND may_upload(bucket_id, name));
CREATE POLICY "Banners: upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'banners' AND may_upload(bucket_id, name));

-- 6. Einladung per E-Mail: E-Mail-Adressen werden bei der Registrierung nicht bestaetigt, sie beweisen also nichts.
--    Wer die eingeladene Adresse kannte, haette den Mitarbeiter-Zugang uebernehmen koennen.
DROP FUNCTION IF EXISTS link_staff_account(UUID);

-- 7. Von der App nie benutzt
DROP FUNCTION IF EXISTS update_customer_geo(TEXT, DOUBLE PRECISION, DOUBLE PRECISION);
DO $$ BEGIN
  IF current_setting('server_version_num')::int >= 170000 THEN
    EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated';
  END IF;
END $$;
