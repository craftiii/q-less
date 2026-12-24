import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), OTHER = uid(2), ADMIN = uid(3), MAX = uid(21), KIM = uid(22), CUT = uid(31), CUT2 = uid(32)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM storage.objects; DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${OTHER}', 'fremd@test'), ('${ADMIN}', 'admin@test'), ('${MAX}', 'max@test'), ('${KIM}', 'kim@test');
    INSERT INTO platform_admins VALUES ('${ADMIN}');
    INSERT INTO customers (user_id, name) VALUES ('${KIM}', 'Kim');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon Eins', 'qr'), ('${OTHER}', 'Fremd', 'qr2');
    UPDATE providers SET approved_at = now();
    INSERT INTO staff (provider_id, name, user_id) VALUES ('${SALON}', 'Max', '${MAX}'), ('${SALON}', 'Kim', '${KIM}'), ('${SALON}', 'Chef', '${SALON}'), ('${OTHER}', 'Lea', NULL);
    INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${SALON}', 'Schnitt', 30), ('${CUT2}', '${OTHER}', 'Schnitt', 30);
    SELECT check_in_customer('${SALON}', '${CUT}', '${'A'.padEnd(36, '-')}');
    SELECT check_in_customer('${OTHER}', '${CUT2}', '${'B'.padEnd(36, '-')}');`)
  await signIn(0)
})

const signIn = (minutesAgo, method = 'password') => db.query(`SELECT set_config('request.jwt.claims', $1, false)`,
  [JSON.stringify({ amr: [{ method, timestamp: Math.floor(Date.now() / 1000) - minutesAgo * 60 }] })])
const remove = (user, name) => as(db, user, 'SELECT delete_my_salon($1)', [name])
const count = async table => (await db.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n
const users = async () => (await db.query('SELECT email FROM auth.users ORDER BY 1')).rows.map(r => r.email)

test('loescht Salon, Team, Schlange und Logins, der andere Salon bleibt unberuehrt', async () => {
  await remove(SALON, ' salon eins ')
  for (const table of ['providers', 'staff', 'services', 'queue_entries']) assert.equal(await count(table), 1, table)
  assert.equal((await db.query('SELECT name FROM providers')).rows[0].name, 'Fremd')
  assert.deepEqual(await users(), ['admin@test', 'fremd@test', 'kim@test']) // Kim ist auch Kundin
  assert.equal(await count('customers'), 1)
})

test('ohne frische Anmeldung mit Passwort oder mit falschem Namen passiert nichts', async () => {
  await assert.rejects(remove(SALON, 'Salon'), /Name des Salons/)
  await assert.rejects(remove(SALON, null), /Name des Salons/)
  await signIn(6)
  await assert.rejects(remove(SALON, 'Salon Eins'), /Passwort/)
  await signIn(0, 'otp')
  await assert.rejects(remove(SALON, 'Salon Eins'), /Passwort/)
  await db.query(`SELECT set_config('request.jwt.claims', '', false)`)
  await assert.rejects(remove(SALON, 'Salon Eins'), /Passwort/)
  assert.equal(await count('providers'), 2)
})

test('Gast, Angestellter und Support koennen keinen Salon loeschen', async () => {
  const [{ create_support_code: { code } }] = await as(db, SALON, 'SELECT create_support_code()')
  const [{ salon }] = await as(db, ADMIN, 'SELECT redeem_support_code($1) AS salon', [code])
  assert.equal(salon, SALON)
  for (const user of [ADMIN, MAX, KIM]) await assert.rejects(remove(user, 'Salon Eins'), /Kein Zugriff/)
  await assert.rejects(remove(null, 'Salon Eins'), /permission denied/)
  assert.equal(await count('providers'), 2)
})

test('solange noch Bilder da sind, wird nichts geloescht', async () => {
  await db.query(`INSERT INTO storage.objects (bucket_id, name) VALUES ('banners', '${SALON}/a.jpg')`)
  await assert.rejects(remove(SALON, 'Salon Eins'), /Bilder/)
  assert.equal(await count('providers'), 2)
})

test('der Betreiber verliert den Salon, aber nicht seinen Login', async () => {
  await db.query(`INSERT INTO platform_admins VALUES ('${SALON}')`)
  await remove(SALON, 'Salon Eins')
  assert.equal(await count('providers'), 1)
  assert.ok((await users()).includes('chef@test'))
})
