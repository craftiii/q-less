import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), OTHER = uid(2), MAX = uid(11), SARA = uid(12), MAX_LOGIN = uid(21), CUT = uid(31), BEARD = uid(32)
const DAY = '2026-12-01'
const at = (time, day = DAY) => `${day}T${time}:00+01:00`
let db, n

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  n = 0
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${OTHER}', 'fremd@test'), ('${MAX_LOGIN}', 'max@test');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon', 'qr'), ('${OTHER}', 'Fremd', 'qr2');
    UPDATE providers SET approved_at = now();
    INSERT INTO staff (id, provider_id, name, user_id, created_at) VALUES
      ('${MAX}', '${SALON}', 'Max', '${MAX_LOGIN}', '2026-01-01'), ('${SARA}', '${SALON}', 'Sara', NULL, '2026-01-02');
    INSERT INTO services (id, provider_id, name, duration_min) VALUES
      ('${CUT}', '${SALON}', 'Schnitt', 30), ('${BEARD}', '${SALON}', 'Bart', 15);`)
})

async function served(staff, service, { came, called, done, scheduled = null }) {
  await db.query(`INSERT INTO queue_entries
    (provider_id, service_id, customer_token, staff_id, status, position, checked_in_at, called_at, completed_at, scheduled_at)
    VALUES ($1, $2, $3, $4, 'done', $5, $6, $7, $8, $9)`,
    [SALON, service, `t${++n}`, staff, n, came, called, done, scheduled])
}
const stats = async (user, from = DAY, to = DAY, staff = null) =>
  (await as(db, user, 'SELECT get_stats($1, $2, $3, $4) AS s', [SALON, from, to, staff]))[0].s
const history = async (user, day = DAY, staff = null) =>
  (await as(db, user, 'SELECT get_history($1, $2, $3) AS h', [SALON, day, staff]))[0].h

test('Tag: Kunden, Wartezeit, Arbeitszeit, Leistungen und Mitarbeiter', async () => {
  await served(MAX, CUT, { came: at('09:00'), called: at('09:10'), done: at('09:50') })
  await served(MAX, CUT, { came: at('09:00'), called: at('09:50'), done: at('10:10') })
  await served(SARA, BEARD, { came: at('10:00'), called: at('10:00'), done: at('10:15') })
  const s = await stats(SALON)
  assert.deepEqual([s.customers, s.avg_wait, s.work_min], [3, 20, 75])
  assert.deepEqual(s.by_hour, [{ hour: 9, count: 2 }, { hour: 10, count: 1 }])
  assert.deepEqual(s.by_service[0], { name: 'Schnitt', count: 2, planned: 30, avg_min: 30, measured: 2 })
  assert.deepEqual(s.by_staff.map(m => [m.name, m.count, m.work_min]), [['Max', 2, 60], ['Sara', 1, 15]])
})

test('durchgeklickt oder "Fertig" vergessen verfaelscht die Dauer nicht', async () => {
  await served(MAX, CUT, { came: at('09:00'), called: at('09:00'), done: '2026-12-01T09:00:30+01:00' })
  await served(MAX, CUT, { came: at('17:00'), called: at('17:00'), done: at('09:00', '2026-12-02') })
  const s = await stats(SALON)
  assert.deepEqual([s.customers, s.work_min, s.by_service[0].avg_min], [2, 60, null])
})

test('Zeitraum: Tage ohne Kunden sind null, Vergleich mit dem Zeitraum davor', async () => {
  await served(MAX, CUT, { came: at('09:00'), called: at('09:00'), done: at('09:30') })
  await served(MAX, CUT, { came: at('09:00', '2026-11-29'), called: at('09:00', '2026-11-29'), done: at('09:30', '2026-11-29') })
  const s = await stats(SALON, '2026-11-30', '2026-12-01')
  assert.deepEqual(s.by_day, [{ day: '2026-11-30', count: 0 }, { day: '2026-12-01', count: 1 }])
  assert.equal(s.previous, 1)
})

test('Termine zaehlen nicht zur Wartezeit, aber zur Puenktlichkeit', async () => {
  await served(MAX, CUT, { came: at('08:00', '2026-11-20'), called: at('10:04'), done: at('10:34'), scheduled: at('10:00') })
  await served(MAX, CUT, { came: at('08:00', '2026-11-20'), called: at('11:20'), done: at('11:50'), scheduled: at('11:00') })
  const s = await stats(SALON)
  assert.deepEqual([s.appointments, s.on_time, s.avg_wait], [2, 1, null])
})

test('nicht erschienen und abgesagt werden unterschieden', async () => {
  const token = c => c.repeat(36)
  for (const c of ['a', 'b']) await as(db, null, 'SELECT check_in_customer($1, $2, $3)', [SALON, CUT, token(c)])
  await as(db, null, 'SELECT cancel_customer_entry($1)', [token('a')])
  const { rows: [{ id, day }] } = await db.query(
    `SELECT id, salon_day(now())::text AS day FROM queue_entries WHERE customer_token = $1`, [token('b')])
  await as(db, SALON, 'SELECT remove_queue_entry($1)', [id])
  const s = await stats(SALON, day, day)
  assert.deepEqual([s.customers, s.no_shows, s.cancelled], [0, 1, 1])
  assert.deepEqual((await history(SALON, day)).map(h => h.kind).sort(), ['cancelled', 'no_show'])
})

test('Mitarbeiter sehen nur sich selbst, Fremde und Gaeste nichts', async () => {
  await served(MAX, CUT, { came: at('09:00'), called: at('09:00'), done: at('09:30') })
  await served(SARA, CUT, { came: at('09:00'), called: at('09:00'), done: at('09:30') })
  const own = await stats(MAX_LOGIN, DAY, DAY, MAX)
  assert.deepEqual([own.customers, own.by_staff], [1, null])
  assert.equal((await history(MAX_LOGIN, DAY, MAX)).length, 1)
  assert.equal((await history(SALON)).length, 2)
  for (const call of [stats(MAX_LOGIN), stats(MAX_LOGIN, DAY, DAY, SARA), history(MAX_LOGIN), stats(OTHER), history(OTHER, DAY, MAX)]) {
    await assert.rejects(call, /Kein Zugriff/)
  }
  await assert.rejects(stats(null), /permission denied/)
})
