import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), OTHER = uid(2), ADMIN = uid(3), MAX = uid(11), ERIK = uid(12), MAX_LOGIN = uid(21), CUT = uid(31)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${OTHER}', 'fremd@test'), ('${ADMIN}', 'admin@test'), ('${MAX_LOGIN}', 'max@test');
    INSERT INTO platform_admins VALUES ('${ADMIN}');
    INSERT INTO providers (id, name, qr_token, lat, lng) VALUES
      ('${SALON}', 'Salon', 'qr', 50.93, 11.58), ('${OTHER}', 'Fremd', 'qr2', 50.94, 11.59);
    UPDATE providers SET approved_at = now();
    INSERT INTO staff (id, provider_id, name, user_id) VALUES
      ('${MAX}', '${SALON}', 'Max', '${MAX_LOGIN}'), ('${ERIK}', '${SALON}', 'Erik', NULL);
    INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${SALON}', 'Schnitt', 30);`)
})

const call = async (user, sql, params) => Object.values((await as(db, user, `SELECT ${sql}`, params))[0])[0]
const denied = promise => assert.rejects(promise, /Kein Zugriff|permission denied/)
const checkIn = name => db.query('SELECT check_in_customer($1, $2, $3)', [SALON, CUT, name.padEnd(36, '-')])
const redeem = code => call(ADMIN, 'redeem_support_code($1)', [code])
async function openSupport() {
  const { code } = await call(SALON, 'create_support_code()')
  assert.equal(await redeem(code), SALON)
  return code
}

test('ohne Code sieht der Betreiber nur Stammdaten und Lizenz, nichts aus dem Salon', async () => {
  await checkIn('A')
  const list = await call(ADMIN, 'admin_list_salons()')
  assert.deepEqual(list.map(s => [s.name, s.email, s.staff_count]), [['Fremd', 'fremd@test', 0], ['Salon', 'chef@test', 2]])
  for (const table of ['providers', 'staff', 'queue_entries']) assert.equal((await as(db, ADMIN, `SELECT id FROM ${table}`)).length, 0)
  assert.deepEqual(await call(ADMIN, 'get_queue_board($1)', [SALON]), [])
  await denied(call(ADMIN, 'get_stats($1, current_date, current_date)', [SALON]))
  await denied(call(ADMIN, 'advance_queue($1, $2)', [SALON, MAX]))
})

test('nur der Betreiber darf ins Adminportal und Codes einloesen', async () => {
  const { code } = await call(SALON, 'create_support_code()')
  for (const user of [SALON, OTHER, MAX_LOGIN]) {
    await denied(call(user, 'admin_list_salons()'))
    await denied(call(user, `admin_update_license('${SALON}', 'premium', NULL, false, NULL)`))
    await denied(call(user, 'redeem_support_code($1)', [code]))
    await assert.rejects(as(db, user, `INSERT INTO platform_admins VALUES ('${user}')`), /permission denied/)
    await assert.rejects(as(db, user, 'SELECT * FROM support_codes'), /permission denied/)
  }
  await denied(call(MAX_LOGIN, 'create_support_code()'))
  await denied(call(ADMIN, 'create_support_code()'))
})

test('mit Code: voller Zugriff auf genau diesen Salon, Code gilt nur einmal', async () => {
  await checkIn('A')
  const code = await openSupport()
  assert.equal(await redeem(code), null)
  assert.deepEqual((await as(db, ADMIN, 'SELECT name FROM providers')).map(p => p.name), ['Salon'])
  assert.equal((await call(ADMIN, 'get_queue_board($1)', [SALON])).length, 1)
  assert.equal((await as(db, ADMIN, `UPDATE staff SET name = 'Maxi' WHERE id = '${MAX}' RETURNING id`)).length, 1)
  assert.equal((await as(db, ADMIN, `UPDATE providers SET name = 'Neu' WHERE id = '${SALON}' RETURNING id`)).length, 1)
  assert.equal((await as(db, ADMIN, `UPDATE providers SET name = 'Neu' WHERE id = '${OTHER}' RETURNING id`)).length, 0)
  assert.ok(await call(ADMIN, 'advance_queue($1, $2)', [SALON, MAX]))
  assert.equal((await call(ADMIN, 'get_my_access()')).support.provider_id, SALON)
  await denied(call(ADMIN, 'get_stats($1, current_date, current_date)', [OTHER]))
})

test('Zugriff endet durch den Chef, nach 60 Minuten und wenn der Betreiber keiner mehr ist', async () => {
  const visible = async () => (await as(db, ADMIN, 'SELECT * FROM providers')).length
  await openSupport()
  assert.ok((await call(SALON, 'get_support_status()')).active_until)
  await call(OTHER, 'end_support_access()')
  assert.equal(await visible(), 1)
  await call(SALON, 'end_support_access()')
  assert.equal(await visible(), 0)
  assert.equal((await call(SALON, 'get_support_status()')).history.length, 1)

  await openSupport()
  await db.exec(`UPDATE support_sessions SET expires_at = now() - interval '1 second' WHERE ended_at IS NULL`)
  assert.equal(await visible(), 0)

  await openSupport()
  await db.exec('DELETE FROM platform_admins')
  assert.equal(await visible(), 0)
})

test('Code: abgelaufen, ersetzt oder geraten geht nicht, nach 5 Fehlversuchen ist Pause', async () => {
  const old = (await call(SALON, 'create_support_code()')).code
  const { code } = await call(SALON, 'create_support_code()')
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/)
  assert.equal(await redeem(old), null)
  await db.exec('UPDATE support_codes SET expires_at = now()')
  assert.equal(await redeem(code), null)
  for (let i = 0; i < 3; i++) assert.equal(await redeem('FALSCH22'), null)
  const fresh = (await call(SALON, 'create_support_code()')).code
  await assert.rejects(redeem(fresh), /Zu viele falsche Codes/)
  await db.exec(`UPDATE support_failures SET at = now() - interval '16 minutes'`)
  assert.equal(await redeem(` ${fresh.slice(0, 4).toLowerCase()}-${fresh.slice(4)} `), SALON)
})

test('Lizenz: abgelaufen oder gesperrt heisst keine neuen Kunden, wer ansteht, bleibt', async () => {
  await checkIn('A')
  const open = async () => (await db.query(`SELECT get_provider_by_qr('qr') AS p`)).rows[0].p.queue_open
  const license = (until, blocked) => call(ADMIN, 'admin_update_license($1, $2, $3, $4, $5)', [SALON, 'basic', until, blocked, 'Pilot'])
  await license('2020-01-01', false)
  assert.equal(await open(), false)
  await assert.rejects(checkIn('B'), /geschlossen/)
  assert.ok(await call(SALON, 'advance_queue($1, $2)', [SALON, MAX]))
  await license(null, true)
  await assert.rejects(checkIn('B'), /geschlossen/)
  await license('2999-01-01', false)
  assert.equal(await open(), true)
  await checkIn('B')
  assert.equal((await call(ADMIN, 'admin_list_salons()'))[1].note, 'Pilot')
})

test('der Chef kann sich Lizenz und QR-Code nicht selbst aendern', async () => {
  for (const change of [`plan_type = 'premium'`, 'licensed_until = NULL', 'is_blocked = false', `qr_token = 'x'`])
    await assert.rejects(as(db, SALON, `UPDATE providers SET ${change} WHERE id = '${SALON}'`), /permission denied/)
  await as(db, SALON, `UPDATE providers SET name = 'Neu', queue_open = false WHERE id = '${SALON}'`)
  await assert.rejects(as(db, SALON, `UPDATE providers SET banner_path = '${OTHER}/x.jpg' WHERE id = '${SALON}'`), /banner_own_folder/)
})

test('Chef verbindet seine eigene Karte, fremde und vergebene Karten nicht', async () => {
  const linked = async () => (await db.query(`SELECT name FROM staff WHERE user_id = '${SALON}'`)).rows.map(r => r.name)
  await call(SALON, 'set_my_staff_card($1)', [ERIK])
  assert.deepEqual(await linked(), ['Erik'])
  await assert.rejects(call(SALON, 'set_my_staff_card($1)', [MAX]), /anderen Login/)
  assert.deepEqual(await linked(), ['Erik'])
  await assert.rejects(call(OTHER, 'set_my_staff_card($1)', [ERIK]), /anderen Login/)
  await denied(call(MAX_LOGIN, 'set_my_staff_card($1)', [ERIK]))
  await call(SALON, 'set_my_staff_card($1)', [null])
  assert.deepEqual(await linked(), [])
})

test('In der Naehe: erst ab zwei Laeden, nur mit Lizenz und im Umkreis', async () => {
  const near = async (lat = 50.93, lng = 11.58) => (await db.query('SELECT get_salons_nearby($1, $2) AS n', [lat, lng])).rows[0].n
  await checkIn('A')
  const list = await near()
  assert.deepEqual(list.map(s => [s.name, s.waiting]), [['Salon', 1], ['Fremd', 0]])
  assert.ok(list[0].meters === 0 && list[1].meters > 1200 && list[1].meters < 1400)
  assert.deepEqual(Object.keys(list[0]).sort(), ['address', 'meters', 'name', 'qr_token', 'queue_open', 'waiting'])
  assert.deepEqual(await near(52.5, 13.4), [])
  await db.exec(`UPDATE providers SET is_blocked = true WHERE id = '${OTHER}'`)
  assert.deepEqual(await near(), [])
})
