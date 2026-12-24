-- 022: Neue Konten nur mit Einladungscode. Codes kommen vom Admin oder von Nutzern, die der Admin dafuer freischaltet.
-- Ein Login allein (E-Mail oder Google) kann noch nichts: Profil und Salon gibt es erst mit eingeloestem Code.
-- Gaeste reihen sich weiter ohne Konto ein.

-- owner NULL = Code vom Admin. Mit owner: der eine Code eines Werbers, code NULL = freigeschaltet, aber noch nicht erzeugt
CREATE TABLE IF NOT EXISTS invite_codes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT UNIQUE,
  owner      UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  note       TEXT CHECK (length(note) <= 80),
  max_uses   INTEGER NOT NULL CHECK (max_uses BETWEEN 0 AND 500),
  uses       INTEGER NOT NULL DEFAULT 0,  -- zaehlt auch geloeschte Konten, sonst braechte Loeschen neue Plaetze und Coins
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS invites (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code_id UUID REFERENCES invite_codes(id) ON DELETE SET NULL,
  at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Jede Gutschrift eine Zeile, der Stand ist die Summe
CREATE TABLE IF NOT EXISTS coin_log (
  id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount  INTEGER NOT NULL,
  reason  TEXT NOT NULL,
  at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coin_log_user ON coin_log (user_id);
ALTER TABLE invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON invite_codes, invites, coin_log FROM PUBLIC, anon, authenticated;

-- 8 Zeichen ohne 0, O, 1 und I: ueber eine Billion Moeglichkeiten, Raten lohnt nicht
CREATE OR REPLACE FUNCTION random_code()
RETURNS TEXT LANGUAGE sql VOLATILE SET search_path TO 'public' AS $$
  -- Die Bytes 6 und 8 einer UUID sind teilweise fest, deshalb nur die zufaelligen
  SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(r.b, i) % 32 + 1, 1), '')
  FROM (SELECT decode(replace(gen_random_uuid()::text, '-', ''), 'hex') AS b) r, unnest(ARRAY[0, 1, 2, 3, 10, 11, 12, 13]) i;
$$;

CREATE OR REPLACE FUNCTION open_invite(p_code TEXT)
RETURNS UUID LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT id FROM invite_codes
  WHERE code = upper(regexp_replace(COALESCE(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
    AND uses < max_uses AND (expires_at IS NULL OR expires_at > now());
$$;

-- Fuer das Formular vor der Anmeldung. Verraet nur, ob der Code gerade gilt
CREATE OR REPLACE FUNCTION check_invite_code(p_code TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT open_invite(p_code) IS NOT NULL;
$$;

-- Wer schon dabei ist, braucht keinen Code: Salon, Team, Admin und alle bisherigen Nutzer
CREATE OR REPLACE FUNCTION is_invited()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM invites WHERE user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM customers WHERE user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM providers WHERE id = auth.uid())
      OR EXISTS (SELECT 1 FROM staff WHERE user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM platform_admins WHERE user_id = auth.uid());
$$;

DROP POLICY IF EXISTS "Provider inserts own profile" ON providers;
CREATE POLICY "Provider inserts own profile" ON providers FOR INSERT WITH CHECK (id = auth.uid() AND is_invited());

-- Wie in 015, dazu der Code beim ersten Mal
DROP FUNCTION IF EXISTS save_my_customer(TEXT, TEXT);
CREATE OR REPLACE FUNCTION save_my_customer(p_name TEXT, p_customer_token TEXT DEFAULT NULL, p_invite_code TEXT DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_invite invite_codes;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Bitte einen Namen eintragen (höchstens 60 Zeichen).';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 22)); -- doppelt getippt zaehlt einmal
  IF NOT is_invited() THEN
    -- Die Bedingung steht noch einmal im UPDATE: beim letzten freien Platz gewinnt genau einer
    UPDATE invite_codes SET uses = uses + 1 WHERE id = open_invite(p_invite_code) AND uses < max_uses RETURNING * INTO v_invite;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Dieser Einladungscode gilt nicht oder ist schon aufgebraucht.';
    END IF;
    INSERT INTO invites (user_id, code_id) VALUES (auth.uid(), v_invite.id);
    IF v_invite.owner IS NOT NULL THEN
      INSERT INTO coin_log (user_id, amount, reason) VALUES (v_invite.owner, 10, 'invite');
    END IF;
  END IF;
  INSERT INTO customers (user_id, name) VALUES (auth.uid(), btrim(p_name))
  ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name;
  INSERT INTO customer_visits
  SELECT q.id, auth.uid() FROM queue_entries q
  WHERE length(p_customer_token) >= 32 AND q.customer_token = p_customer_token AND q.scheduled_at IS NULL
  ON CONFLICT (entry_id) DO NOTHING;
END;
$$;

-- Werber: eigener Code, Zahl der Eingeladenen und Coins. NULL, wenn nie freigeschaltet. Nie, wer eingeladen wurde
CREATE OR REPLACE FUNCTION get_my_invite()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT json_build_object('code', c.code, 'uses', c.uses, 'max_uses', c.max_uses,
    'coins', (SELECT COALESCE(sum(amount), 0) FROM coin_log WHERE user_id = c.owner))
  FROM invite_codes c WHERE c.owner = auth.uid();
$$;

-- Der alte Code gilt danach nicht mehr
CREATE OR REPLACE FUNCTION create_my_invite_code()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE invite_codes SET code = random_code() WHERE owner = auth.uid() AND uses < max_uses;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Du hast gerade keine Einladungen frei.' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Adminportal
CREATE OR REPLACE FUNCTION admin_list_invites()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  RETURN json_build_object(
    'codes', COALESCE((
      SELECT json_agg(json_build_object('id', id, 'code', code, 'note', note, 'uses', uses, 'max_uses', max_uses, 'expires_at', expires_at)
                      ORDER BY created_at DESC)
      FROM invite_codes WHERE owner IS NULL), '[]'::json),
    'promoters', COALESCE((
      SELECT json_agg(json_build_object('id', c.id, 'email', u.email, 'name', k.name, 'uses', c.uses, 'max_uses', c.max_uses,
          'coins', (SELECT COALESCE(sum(amount), 0) FROM coin_log WHERE user_id = c.owner)) ORDER BY c.uses DESC, c.created_at)
      FROM invite_codes c JOIN auth.users u ON u.id = c.owner LEFT JOIN customers k ON k.user_id = c.owner), '[]'::json));
END;
$$;

CREATE OR REPLACE FUNCTION admin_create_invite(p_note TEXT, p_max_uses INTEGER)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF p_max_uses IS NULL OR p_max_uses NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Bitte eine Zahl von 1 bis 500 eintragen.';
  END IF;
  INSERT INTO invite_codes (code, note, max_uses, expires_at)
  VALUES (random_code(), left(nullif(btrim(p_note), ''), 80), p_max_uses, now() + interval '30 days');
END;
$$;

CREATE OR REPLACE FUNCTION admin_delete_invite(p_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  DELETE FROM invite_codes WHERE id = p_id AND owner IS NULL;
END;
$$;

-- Schaltet einen Nutzer als Werber frei. p_max_uses = so viele darf er insgesamt einladen, 0 beendet es
CREATE OR REPLACE FUNCTION admin_set_promoter(p_email TEXT, p_max_uses INTEGER)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user UUID;
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
  IF p_max_uses IS NULL OR p_max_uses NOT BETWEEN 0 AND 500 THEN
    RAISE EXCEPTION 'Bitte eine Zahl von 0 bis 500 eintragen.';
  END IF;
  SELECT u.id INTO v_user FROM auth.users u JOIN customers c ON c.user_id = u.id WHERE lower(u.email) = lower(btrim(p_email));
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Zu dieser E-Mail gibt es kein Nutzerprofil.';
  END IF;
  INSERT INTO invite_codes (owner, max_uses) VALUES (v_user, p_max_uses)
  ON CONFLICT (owner) DO UPDATE SET max_uses = EXCLUDED.max_uses;
END;
$$;

REVOKE EXECUTE ON FUNCTION random_code(), open_invite(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION check_invite_code(TEXT), is_invited(), save_my_customer(TEXT, TEXT, TEXT), get_my_invite(), create_my_invite_code(),
  admin_list_invites(), admin_create_invite(TEXT, INTEGER), admin_delete_invite(UUID), admin_set_promoter(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION check_invite_code(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION is_invited(), save_my_customer(TEXT, TEXT, TEXT), get_my_invite(), create_my_invite_code(),
  admin_list_invites(), admin_create_invite(TEXT, INTEGER), admin_delete_invite(UUID), admin_set_promoter(TEXT, INTEGER) TO authenticated;
