import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), OTHER = uid(2), LENA = uid(5), TOM = uid(6), FREMD = uid(7), CARD = uid(11), CARD2 = uid(12)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${OTHER}', 'chef2@test'), ('${LENA}', 'lena@test'), ('${TOM}', 'tom@test'), ('${FREMD}', 'ohne@test');
    INSERT INTO customers (user_id, name) VALUES ('${LENA}', 'Lena'), ('${TOM}', 'Tom');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon', 'qr'), ('${OTHER}', 'Fremd', 'qr2');
    INSERT INTO staff (id, provider_id, name) VALUES ('${CARD}', '${SALON}', 'Lena'), ('${CARD2}', '${SALON}', 'Tom');`)
})

const call = async (user, sql, params) => Object.values((await as(db, user, `SELECT ${sql}`, params))[0])[0]
const code = async (card = CARD) => (await call(SALON, 'create_staff_code($1)', [card])).code
const redeem = (user, c) => call(user, 'redeem_staff_code($1)', [c])
const card = async (id = CARD) => (await db.query('SELECT * FROM staff WHERE id = $1', [id])).rows[0]

test('Nutzer wird mit dem Code zum Angestellten und behaelt sein Konto', async () => {
  const c = await code()
  assert.deepEqual(await redeem(LENA, ` ${c.slice(0, 4).toLowerCase()}-${c.slice(4)} `), { salon: 'Salon', name: 'Lena' })
  assert.equal((await card()).user_id, LENA)
  assert.equal(await call(LENA, '(get_my_staff_profile()).name'), 'Lena')
  assert.equal(await redeem(TOM, c), null) // gilt nur einmal

  await call(SALON, 'unlink_staff_account($1)', [CARD])
  assert.equal((await card()).user_id, null)
  assert.equal(await call(LENA, '(get_my_staff_profile()).id'), null)
  assert.equal((await call(LENA, 'get_my_customer()')).name, 'Lena')
})

test('nur der Chef der Karte erzeugt einen Code', async () => {
  for (const user of [OTHER, LENA, null]) await assert.rejects(call(user, 'create_staff_code($1)', [CARD]), /Kein Zugriff|permission denied/)
  await assert.rejects(as(db, SALON, 'SELECT * FROM staff_codes'), /permission denied/)
  await redeem(LENA, await code())
  await assert.rejects(code(), /schon einen Login/)
})

test('ohne Profil, als Chef oder mit bestehender Stelle geht es nicht', async () => {
  const c = await code()
  await assert.rejects(redeem(FREMD, c), /Kein Zugriff/)
  await assert.rejects(redeem(null, c), /permission denied/)
  await db.exec(`INSERT INTO customers (user_id, name) VALUES ('${OTHER}', 'Chef')`)
  await assert.rejects(redeem(OTHER, c), /schon zu einem Salon/)
  await redeem(LENA, c)
  await assert.rejects(redeem(LENA, await code(CARD2)), /schon zu einem Salon/)
})

test('Raten lohnt nicht: nach fuenf falschen Codes ist Schluss, abgelaufene gelten nicht', async () => {
  const c = await code()
  await db.exec(`UPDATE staff_codes SET expires_at = now() - interval '1 minute'`)
  assert.equal(await redeem(LENA, c), null)
  for (let i = 0; i < 4; i++) assert.equal(await redeem(LENA, 'FALSCH' + i), null)
  await assert.rejects(redeem(LENA, await code()), /Zu viele falsche Codes/)
  assert.ok(await redeem(TOM, await code(CARD2))) // sperrt nur den, der raet
})

test('Verbindung loesen: Chef oder man selbst, sonst niemand', async () => {
  await redeem(LENA, await code())
  await redeem(TOM, await code(CARD2))
  for (const user of [OTHER, TOM]) await assert.rejects(call(user, 'unlink_staff_account($1)', [CARD]), /Kein Zugriff/)
  await call(LENA, 'unlink_staff_account($1)', [CARD])
  assert.equal((await card()).user_id, null)
  // Logins mit Benutzername gehoeren zur Karte, sie laufen ueber die Server-Funktion
  await db.exec(`UPDATE staff SET username = 'tom.salon' WHERE id = '${CARD2}'`)
  await assert.rejects(call(SALON, 'unlink_staff_account($1)', [CARD2]), /Kein Zugriff/)
})
