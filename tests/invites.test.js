import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const ADMIN = uid(1), LENA = uid(5), TOM = uid(6), KIM = uid(7), CHEF = uid(8)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM invite_codes; DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${ADMIN}', 'admin@test'), ('${LENA}', 'Lena@test'), ('${TOM}', 'tom@test'), ('${KIM}', 'kim@test'), ('${CHEF}', 'chef@test');
    INSERT INTO platform_admins VALUES ('${ADMIN}');`)
})

const call = async (user, sql, params) => Object.values((await as(db, user, `SELECT ${sql}`, params))[0])[0]
const list = () => call(ADMIN, 'admin_list_invites()')
const newCode = async (uses = 1) => { await call(ADMIN, 'admin_create_invite($1, $2)', ['Test', uses]); return (await list()).codes[0].code }
const join = (user, code, name = 'X') => call(user, 'save_my_customer($1, NULL, $2)', [name, code])
const salon = user => as(db, user, `INSERT INTO providers (id, name, qr_token) VALUES ($1, 'S', $2) RETURNING id`, [user, 'qr-' + user])
const DENIED = /Kein Zugriff|permission denied/

test('ohne Code kein Profil und kein Salon, auch nicht mit Login', async () => {
  for (const code of [null, '', 'AAAABBBB']) await assert.rejects(join(LENA, code), /Einladungscode gilt nicht/)
  await assert.rejects(call(LENA, `save_my_customer('Lena')`), /Einladungscode gilt nicht/)
  await assert.rejects(salon(LENA), /row-level security/)
  assert.equal(await call(LENA, 'get_my_customer()'), null)
})

test('mit Code: Profil, danach auch Salon, und der Name laesst sich ohne Code aendern', async () => {
  const code = await newCode()
  assert.equal(await call(null, 'check_invite_code($1)', [code]), true)
  await join(LENA, ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `, 'Lena')
  await call(LENA, `save_my_customer('Lena P')`)
  assert.equal((await call(LENA, 'get_my_customer()')).name, 'Lena P')
  assert.equal((await salon(LENA)).length, 1)
  // aufgebraucht
  assert.equal(await call(null, 'check_invite_code($1)', [code]), false)
  await assert.rejects(join(TOM, code), /aufgebraucht/)
  assert.equal((await list()).codes[0].uses, 1)
})

test('abgelaufene und geloeschte Codes gelten nicht', async () => {
  const old = await newCode(5)
  await db.exec(`UPDATE invite_codes SET expires_at = now() - interval '1 minute'`)
  await assert.rejects(join(LENA, old), /gilt nicht/)
  const code = await newCode(5)
  await join(TOM, code)
  await call(ADMIN, 'admin_delete_invite($1)', [(await list()).codes.find(c => c.code === code).id])
  await assert.rejects(join(LENA, code), /gilt nicht/)
  assert.equal((await call(TOM, 'get_my_customer()')).name, 'X') // wer drin ist, bleibt drin
})

test('wer schon dabei ist, braucht keinen Code', async () => {
  await db.exec(`INSERT INTO providers (id, name, qr_token) VALUES ('${CHEF}', 'Salon', 'qr'); INSERT INTO staff (provider_id, name, user_id) VALUES ('${CHEF}', 'Tom', '${TOM}')`)
  for (const user of [CHEF, TOM, ADMIN]) await call(user, `save_my_customer('Ich')`)
  assert.equal((await db.query('SELECT 1 FROM customers')).rows.length, 3)
})

test('Werber: erst freigeschaltet, dann Code, Coins je Eingeladenem, Grenze gilt', async () => {
  await join(LENA, await newCode(), 'Lena')
  assert.equal(await call(LENA, 'get_my_invite()'), null)
  await assert.rejects(call(LENA, 'create_my_invite_code()'), /keine Einladungen frei/)

  await call(ADMIN, 'admin_set_promoter($1, 1)', [' lena@TEST '])
  assert.deepEqual(await call(LENA, 'get_my_invite()'), { code: null, uses: 0, max_uses: 1, coins: 0 })
  await call(LENA, 'create_my_invite_code()')
  const first = (await call(LENA, 'get_my_invite()')).code
  await call(LENA, 'create_my_invite_code()')
  const { code } = await call(LENA, 'get_my_invite()')
  await assert.rejects(join(TOM, first), /gilt nicht/) // ersetzt

  await join(TOM, code)
  await assert.rejects(join(KIM, code), /aufgebraucht/)
  // Konto loeschen bringt weder Platz noch Coins zurueck
  await call(TOM, 'delete_my_customer()')
  assert.deepEqual(await call(LENA, 'get_my_invite()'), { code, uses: 1, max_uses: 1, coins: 10 })
  await assert.rejects(join(KIM, code), /aufgebraucht/)

  await call(ADMIN, 'admin_set_promoter($1, 3)', ['lena@test'])
  await join(KIM, code)
  const [p] = (await list()).promoters
  assert.deepEqual([p.email, p.name, p.uses, p.max_uses, p.coins], ['Lena@test', 'Lena', 2, 3, 20])
  await call(ADMIN, 'admin_set_promoter($1, 0)', ['lena@test'])
  assert.equal(await call(null, 'check_invite_code($1)', [code]), false)
})

test('Codes verwaltet nur der Admin, Tabellen sind zu', async () => {
  const code = await newCode()
  await join(LENA, code)
  await assert.rejects(call(ADMIN, 'admin_set_promoter($1, 5)', ['tom@test']), /kein Nutzerprofil/)
  for (const user of [LENA, null]) {
    for (const f of ['admin_list_invites()', `admin_create_invite('x', 5)`, `admin_delete_invite('${uid(9)}')`, `admin_set_promoter('lena@test', 5)`]) {
      await assert.rejects(call(user, f), DENIED)
    }
    for (const t of ['invite_codes', 'invites', 'coin_log']) await assert.rejects(as(db, user, `SELECT * FROM ${t}`), /permission denied/)
    await assert.rejects(call(user, 'random_code()'), /permission denied/)
  }
  for (const n of [0, 501]) await assert.rejects(newCode(n), /1 bis 500/)
})
