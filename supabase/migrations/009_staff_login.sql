-- 009: Mitarbeiter-Login mit Benutzername.
-- Das Auth-Konto heisst intern <username>@internal.qless.cloud (siehe functions/invite-staff).

ALTER TABLE staff
  ADD COLUMN IF NOT EXISTS username             TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_username_format;
ALTER TABLE staff ADD CONSTRAINT staff_username_format
  CHECK (username ~ '^[a-z0-9]+([._-][a-z0-9]+)*$' AND length(username) BETWEEN 3 AND 40);
CREATE UNIQUE INDEX IF NOT EXISTS staff_username_idx ON staff(username) WHERE username IS NOT NULL;

-- Geloeschter Mitarbeiter: Verlauf bleibt, wartende Kunden fallen in den Pool
ALTER TABLE queue_entries DROP CONSTRAINT IF EXISTS queue_entries_staff_id_fkey;
ALTER TABLE queue_entries ADD CONSTRAINT queue_entries_staff_id_fkey
  FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE SET NULL;

-- Der Chef aendert nur Stammdaten direkt. Login-Felder (user_id, email, username ...) und
-- Loeschen laufen ueber die Server-Funktion, sonst liesse sich ein fremdes Konto eintragen.
REVOKE INSERT, UPDATE, DELETE ON staff FROM authenticated;
GRANT INSERT (provider_id, name, color, can_self_manage) ON staff TO authenticated;
GRANT UPDATE (name, color, can_self_manage, is_active, is_suspended, avatar_url, bio, specialties)
  ON staff TO authenticated;

-- Fehlte live: ohne diese Rechte konnte die Server-Funktion nie ein Konto anlegen
GRANT SELECT, UPDATE, DELETE ON staff TO service_role;
GRANT SELECT ON queue_entries TO service_role;

CREATE OR REPLACE FUNCTION confirm_my_password_change()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE staff SET must_change_password = false WHERE user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION confirm_my_password_change() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION confirm_my_password_change() TO authenticated;

-- Wie 008, zusaetzlich: wer per E-Mail eingeladen wurde, vergibt beim ersten Mal ein Passwort
CREATE OR REPLACE FUNCTION link_staff_account(p_staff_id UUID)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE staff s SET
    must_change_password = (s.user_id IS NULL OR s.must_change_password),
    user_id = auth.uid(), invite_status = 'accepted'
  WHERE s.id = p_staff_id
    AND (s.user_id = auth.uid()
         OR (s.user_id IS NULL AND lower(s.email) =
              (SELECT lower(u.email) FROM auth.users u WHERE u.id = auth.uid())));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kein Zugriff' USING ERRCODE = '42501';
  END IF;
END;
$$;
