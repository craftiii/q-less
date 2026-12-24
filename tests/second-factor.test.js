import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), ADMIN = uid(3), CUT = uid(31)
let db

const level = aal => db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [aal ? JSON.stringify({ aal }) : ''])
const factor = (user, status = 'verified') => db.query('INSERT INTO auth.mfa_factors VALUES ($1, $2)', [user, status])
const call = async (user, sql) => Object.values((await as(db, user, `SELECT ${sql}`))[0])[0]
const salons = user => as(db, user, 'SELECT id FROM providers')

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await level(null)
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${ADMIN}', 'admin@test');
    INSERT INTO platform_admins VALUES ('${ADMIN}');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon', 'qr');
    INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${SALON}', 'Schnitt', 30);`)
})

test('gestohlenes Passwort reicht nicht: ohne Code kein Adminportal', async () => {
  await factor(ADMIN)
  for (const aal of [null, 'aal1']) {
    await level(aal)
    await assert.rejects(call(ADMIN, 'admin_list_salons()'), /Kein Zugriff/)
    await assert.rejects(call(ADMIN, `admin_approve_salon('${SALON}')`), /Kein Zugriff/)
    assert.equal((await call(ADMIN, 'get_my_access()')).platform_admin, false)
  }
  await level('aal2')
  assert.equal((await call(ADMIN, 'admin_list_salons()')).length, 1)
})

test('auch ein laufender Supportzugriff braucht den Code', async () => {
  const { code } = await call(SALON, 'create_support_code()')
  assert.equal(await call(ADMIN, `redeem_support_code('${code}')`), SALON)
  assert.equal((await salons(ADMIN)).length, 1)
  await factor(ADMIN)
  assert.equal((await salons(ADMIN)).length, 0)
  await level('aal2')
  assert.equal((await salons(ADMIN)).length, 1)
})

test('ohne eingerichteten Faktor aendert sich nichts, ein angefangener zaehlt nicht', async () => {
  await factor(ADMIN, 'unverified')
  await level('aal1')
  assert.equal((await call(ADMIN, 'admin_list_salons()')).length, 1)
  assert.equal((await salons(SALON)).length, 1)
})

test('schuetzt auch den Salon eines Chefs mit zweitem Faktor', async () => {
  await factor(SALON)
  await level('aal1')
  assert.equal((await salons(SALON)).length, 0)
  assert.equal((await as(db, SALON, `UPDATE services SET name = 'X' WHERE id = '${CUT}' RETURNING id`)).length, 0)
  await level('aal2')
  assert.equal((await salons(SALON)).length, 1)
})

test('niemand liest die Faktoren', async () => {
  await assert.rejects(as(db, ADMIN, 'SELECT * FROM auth.mfa_factors'), /permission denied/)
  await assert.rejects(call(null, 'second_factor_ok()'), /permission denied/)
})
