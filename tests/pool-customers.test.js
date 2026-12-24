import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), OTHER = uid(2), ERIK = uid(11), LENA = uid(12), LENA_LOGIN = uid(21), KUNDE = uid(22), CUT = uid(31)
let db

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${OTHER}', 'fremd@test'), ('${LENA_LOGIN}', 'lena@test'), ('${KUNDE}', 'kunde@test');
    INSERT INTO invites (user_id) VALUES ('${KUNDE}');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon', 'qr'), ('${OTHER}', 'Fremd', 'qr2');
    UPDATE providers SET approved_at = now();
    INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${SALON}', 'Schnitt', 30);
    INSERT INTO staff (id, provider_id, name, user_id, takes_pool, top_service_ids, created_at) VALUES
      ('${ERIK}', '${SALON}', 'Erik', NULL, false, ARRAY['${CUT}']::uuid[], '2026-01-01'),
      ('${LENA}', '${SALON}', 'Lena', '${LENA_LOGIN}', true, '{}', '2026-01-02');`)
})

const token = name => name.padEnd(36, '-')
const call = async (user, sql, params) => Object.values((await as(db, user, `SELECT ${sql}`, params))[0])[0]
const checkIn = (name, { user = null, staff = null, expert = false } = {}) =>
  call(user, 'check_in_customer($1, $2, $3, $4, $5)', [SALON, CUT, token(name), staff, expert])
async function plan() {
  const { rows } = await db.query(`SELECT q.customer_token AS t, st.name FROM plan_queue($1) p
    JOIN queue_entries q ON q.id = p.entry_id LEFT JOIN staff st ON st.id = p.lane_id`, [SALON])
  return Object.fromEntries(rows.map(r => [r.t.replaceAll('-', ''), r.name]))
}

test('wer nicht teilnimmt, bekommt nur Kunden, die ihn direkt waehlen', async () => {
  await checkIn('A'); await checkIn('B'); await checkIn('C', { staff: ERIK })
  assert.deepEqual(await plan(), { A: 'Lena', B: 'Lena', C: 'Erik' })
  await call(SALON, 'advance_queue($1, $2)', [SALON, ERIK])
  assert.equal(await call(SALON, 'advance_queue($1, $2)', [SALON, ERIK]), null)
})

test('"Experte" faellt ebenfalls nicht auf ihn', async () => {
  await assert.rejects(checkIn('A', { expert: true }), /kein Experte/)
  const staff = await as(db, null, 'SELECT name, takes_pool FROM get_public_staff($1)', [SALON])
  assert.deepEqual(staff, [{ name: 'Erik', takes_pool: false }, { name: 'Lena', takes_pool: true }])
})

test('nimmt gerade niemand teil, bleibt trotzdem kein Kunde liegen', async () => {
  await checkIn('A')
  await db.exec(`UPDATE staff SET is_active = false WHERE id = '${LENA}'`)
  assert.deepEqual(await plan(), { A: 'Erik' })
})

test('Mitarbeiter stellt es nur um, wenn der Chef es erlaubt', async () => {
  await assert.rejects(call(LENA_LOGIN, 'set_my_pool(false)'), /Chef/)
  await as(db, SALON, `UPDATE staff SET can_self_manage = true WHERE id = '${LENA}'`)
  await call(LENA_LOGIN, 'set_my_pool(false)')
  assert.equal((await db.query(`SELECT takes_pool FROM staff WHERE id = '${LENA}'`)).rows[0].takes_pool, false)
  await assert.rejects(call(KUNDE, 'set_my_pool(false)'), /Chef/)
})

test('Kalender zaehlt Termine je Berliner Tag, nur fuer den Salon', async () => {
  await db.query(`INSERT INTO queue_entries (provider_id, service_id, customer_token, staff_id, status, position, scheduled_at, customer_name) VALUES
    ($1, $2, 't1', $3, 'waiting', 0, '2026-12-01T09:00+01:00', 'A'), ($1, $2, 't2', $4, 'waiting', 0, '2026-12-01T09:00+01:00', 'B'),
    ($1, $2, 't3', $4, 'waiting', 0, '2026-12-02T00:15+01:00', 'C'), ($1, $2, 't4', $4, 'cancelled', 0, '2026-12-03T09:00+01:00', 'D')`,
    [SALON, CUT, ERIK, LENA])
  const counts = user => call(user, `get_appointment_counts($1, '2026-12-01', '2026-12-31')`, [SALON])
  assert.deepEqual(await counts(SALON), { '2026-12-01': 2, '2026-12-02': 1 })
  assert.deepEqual(await counts(LENA_LOGIN), await counts(SALON))
  assert.deepEqual(await counts(OTHER), {})
})

test('Nutzerprofil: aktiver Platz, Verlauf auch aus der Gastzeit, Favoriten', async () => {
  await checkIn('alt')
  await db.exec(`UPDATE queue_entries SET status = 'done', called_at = now(), completed_at = now()`)
  assert.equal((await as(db, KUNDE, 'SELECT get_my_customer() AS c'))[0].c, null)
  await call(KUNDE, 'save_my_customer($1, $2)', [' Kim ', token('alt')])
  await checkIn('neu', { user: KUNDE, staff: LENA })
  await checkIn('gast')
  await call(KUNDE, 'set_my_favorite($1, true)', ['qr'])
  const me = await call(KUNDE, 'get_my_customer()')
  assert.equal(me.name, 'Kim')
  assert.deepEqual(me.active.map(e => e.customer_token), [token('neu')])
  assert.deepEqual(me.history.map(e => [e.salon, e.service]), [['Salon', 'Schnitt']])
  assert.deepEqual(me.favorites.map(f => [f.name, f.waiting]), [['Salon', 2]])
  await call(KUNDE, 'set_my_favorite($1, false)', ['qr'])
  assert.deepEqual((await call(KUNDE, 'get_my_customer()')).favorites, [])
})

test('Salon sieht kein Nutzerkonto, fremde Besuche lassen sich nicht uebernehmen', async () => {
  await call(KUNDE, `save_my_customer('Kim')`)
  await checkIn('neu', { user: KUNDE })
  assert.ok(!JSON.stringify(await as(db, SALON, 'SELECT id, staff_id, service_id, status FROM queue_entries')).includes(KUNDE))
  for (const t of ['customers', 'customer_visits', 'customer_favorites']) await assert.rejects(as(db, SALON, `SELECT * FROM ${t}`), /permission denied/)
  await call(OTHER, 'save_my_customer($1, $2)', ['X', token('neu')])
  assert.deepEqual((await call(OTHER, 'get_my_customer()')).active, [])
  await assert.rejects(call(LENA_LOGIN, `set_my_favorite('qr', true)`), /Kein Zugriff/)
})

test('Profil loeschen: reines Nutzerkonto ganz weg, Chef-Konto bleibt', async () => {
  const exists = async id => (await db.query('SELECT 1 FROM auth.users WHERE id = $1', [id])).rows.length === 1
  for (const user of [KUNDE, SALON]) { await call(user, `save_my_customer('Kim')`); await call(user, 'delete_my_customer()') }
  assert.deepEqual([await exists(KUNDE), await exists(SALON)], [false, true])
})
