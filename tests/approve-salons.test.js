import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createTestDb, uid, as } from './test-db.js'

const OLD = uid(1), NEW = uid(2), ADMIN = uid(3), CUT = uid(31)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${OLD}', 'alt@test'), ('${NEW}', 'neu@test'), ('${ADMIN}', 'admin@test');
    INSERT INTO platform_admins VALUES ('${ADMIN}');
    INSERT INTO invites (user_id) VALUES ('${NEW}');
    INSERT INTO providers (id, name, qr_token, lat, lng, approved_at, approved_name) VALUES
      ('${OLD}', 'Salon Alt', 'alt', 50.93, 11.58, now(), 'Salon Alt'), ('${uid(4)}', 'Salon Zwei', 'zwei', 50.93, 11.57, now(), 'Salon Zwei');`)
  // so legt die App einen Salon an
  await as(db, NEW, `INSERT INTO providers (id, name, qr_token) VALUES ('${NEW}', 'Salon Neu', 'neu')`)
  await as(db, NEW, `UPDATE providers SET lat = 50.931, lng = 11.58 WHERE id = '${NEW}'`)
  await as(db, NEW, `INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${NEW}', 'Schnitt', 30)`)
})

const call = async (user, sql) => Object.values((await as(db, user, `SELECT ${sql}`))[0])[0]
const found = async () => (await call(OLD, `search_salons('salon')`)).map(s => s.name)
const near = async () => JSON.stringify(await call(null, 'get_salons_nearby(50.93, 11.58)'))
const checkIn = () => as(db, null, `SELECT check_in_customer('${NEW}', '${CUT}', '${'a'.repeat(36)}')`)
const approve = user => call(user, `admin_approve_salon('${NEW}')`)

test('ohne Freigabe: nicht zu finden und keine Laufkunden', async () => {
  assert.deepEqual(await found(), ['Salon Alt', 'Salon Zwei'])
  assert.match(await near(), /Salon Alt/)
  assert.doesNotMatch(await near(), /Salon Neu/)
  assert.equal((await call(null, `get_provider_by_qr('neu')`)).queue_open, false)
  await assert.rejects(checkIn(), /geschlossen/)
})

test('nach der Freigabe ist der Salon da und nimmt Kunden an', async () => {
  assert.deepEqual((await call(ADMIN, 'admin_list_salons()')).map(s => [s.name, !!s.approved_at]),
    [['Salon Neu', false], ['Salon Alt', true], ['Salon Zwei', true]])
  await approve(ADMIN)
  assert.deepEqual(await found(), ['Salon Alt', 'Salon Neu', 'Salon Zwei'])
  assert.match(await near(), /Salon Neu/)
  await checkIn()
})

test('niemand gibt sich selbst frei', async () => {
  for (const user of [NEW, OLD, null]) await assert.rejects(approve(user), /Kein Zugriff|permission denied/)
  await assert.rejects(as(db, NEW, `UPDATE providers SET approved_at = now() WHERE id = '${NEW}'`), /permission denied/)
  await assert.rejects(as(db, NEW, `UPDATE providers SET approved_name = 'x' WHERE id = '${NEW}'`), /permission denied/)
  await db.exec(`DELETE FROM providers WHERE id = '${NEW}'`)
  await assert.rejects(as(db, NEW, `INSERT INTO providers (id, name, qr_token, approved_at) VALUES ('${NEW}', 'X', 'x', now())`), /permission denied/)
})

test('Umbenennen nach der Freigabe sieht der Betreiber', async () => {
  await approve(ADMIN)
  await as(db, NEW, `UPDATE providers SET name = 'Salon Alt' WHERE id = '${NEW}'`)
  const row = async () => (await call(ADMIN, 'admin_list_salons()')).find(s => s.id === NEW)
  assert.equal((await row()).approved_name, 'Salon Neu')
  await approve(ADMIN)
  assert.equal((await row()).approved_name, 'Salon Alt')
})

test('eine Wiederholung der Migration gibt keine wartenden Salons frei', async () => {
  await db.exec(fs.readFileSync(new URL('../supabase/migrations/019_approve_salons.sql', import.meta.url), 'utf8'))
  assert.equal((await db.query(`SELECT approved_at FROM providers WHERE id = '${NEW}'`)).rows[0].approved_at, null)
})
