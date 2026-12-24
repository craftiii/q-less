-- 021: Vom Nutzer zum Angestellten. Der Chef erzeugt je Mitarbeiterkarte einen Code, der Nutzer loest ihn in seinem
-- Profil ein. Der Login gehoert dem Nutzer: er bleibt, wenn die Verbindung endet. Logins mit Benutzername (009) bleiben
-- der Weg fuer alle, die kein eigenes Konto wollen.
CREATE TABLE IF NOT EXISTS staff_codes (
  staff_id   UUID PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS staff_code_failures (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_code_failures_user ON staff_code_failures (user_id, at);
ALTER TABLE staff_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_code_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON staff_codes, staff_code_failures FROM PUBLIC, anon, authenticated;

-- 8 Zeichen ohne 0, O, 1 und I, 24 Stunden gueltig, gespeichert wird nur der Hash
CREATE OR REPLACE FUNCTION create_staff_code(p_staff_id UUID)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_random  BYTEA := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code    TEXT := '';
  v_expires TIMESTAMPTZ := now() + interval '24 hours';
  v_staff   staff;
  i         INTEGER;
BEGIN
  SELECT * INTO v_staff FROM staff WHERE id = p_staff_id;
  IF NOT FOUND OR NOT can_manage_salon(v_staff.provider_id) THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF v_staff.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'Dieser Mitarbeiter hat schon einen Login.';
  END IF;
  -- Die Bytes 6 und 8 einer UUID sind teilweise fest, deshalb nur die zufaelligen
  FOREACH i IN ARRAY ARRAY[0, 1, 2, 3, 10, 11, 12, 13] LOOP
    v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(v_random, i) % 32 + 1, 1);
  END LOOP;
  INSERT INTO staff_codes VALUES (p_staff_id, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_expires)
  ON CONFLICT (staff_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at;
  RETURN json_build_object('code', v_code, 'expires_at', v_expires);
END;
$$;

-- Liefert Salon und Name der Karte, NULL bei falschem Code (kein Fehler, sonst waere der Fehlversuch nicht gespeichert)
CREATE OR REPLACE FUNCTION redeem_staff_code(p_code TEXT)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_staff UUID;
BEGIN
  -- Sperrt das Profil: gleichzeitige Versuche nacheinander, sonst laesst sich die Grenze umgehen
  PERFORM 1 FROM customers WHERE user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM providers WHERE id = auth.uid()) OR EXISTS (SELECT 1 FROM staff WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Dein Konto gehört schon zu einem Salon.';
  END IF;
  DELETE FROM staff_code_failures WHERE at < now() - interval '1 day';
  IF (SELECT count(*) FROM staff_code_failures WHERE user_id = auth.uid() AND at > now() - interval '15 minutes') >= 5 THEN
    RAISE EXCEPTION 'Zu viele falsche Codes. Bitte in 15 Minuten noch einmal versuchen.';
  END IF;

  DELETE FROM staff_codes
  WHERE code_hash = encode(sha256(convert_to(upper(regexp_replace(COALESCE(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
    AND expires_at > now()
  RETURNING staff_id INTO v_staff;
  IF v_staff IS NOT NULL THEN
    -- Hat der Chef inzwischen einen anderen Login eingerichtet, gilt der Code nicht mehr
    UPDATE staff SET user_id = auth.uid(), email = NULL, username = NULL, invite_status = 'accepted',
                     must_change_password = false, is_suspended = false
    WHERE id = v_staff AND user_id IS NULL;
    IF NOT FOUND THEN v_staff := NULL; END IF;
  END IF;
  IF v_staff IS NULL THEN
    INSERT INTO staff_code_failures (user_id) VALUES (auth.uid());
    RETURN NULL;
  END IF;
  RETURN (SELECT json_build_object('salon', p.name, 'name', s.name)
          FROM staff s JOIN providers p ON p.id = s.provider_id WHERE s.id = v_staff);
END;
$$;

-- Chef oder der Angestellte selbst. Nur eigene Konten: Logins mit Benutzername haengen an der Karte
CREATE OR REPLACE FUNCTION unlink_staff_account(p_staff_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE staff SET user_id = NULL, invite_status = 'pending', is_suspended = false
  WHERE id = p_staff_id AND user_id IS NOT NULL AND user_id <> provider_id AND username IS NULL
    AND (can_manage_salon(provider_id) OR user_id = auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_staff_code(UUID), redeem_staff_code(TEXT), unlink_staff_account(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_staff_code(UUID), redeem_staff_code(TEXT), unlink_staff_account(UUID) TO authenticated;
