import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const SALON = uid(1), MAX = uid(11), SARA = uid(12), MAX_LOGIN = uid(21), STRANGER = uid(22)
const SERVICES = { bart: [15, 0], schnitt: [30, 0], schnittPuffer: [30, 5], farbe: [90, 0] }
const serviceId = name => uid(31 + Object.keys(SERVICES).indexOf(name))
const NOW = '2026-12-01T10:00:00+01:00' // fester Zeitpunkt, 10 Uhr in Berlin

let db, count
const at = (time, day = '2026-12-01') => `${day}T${time}:00+01:00`

before(async () => { db = await createTestDb() })
beforeEach(async () => {
  count = 0
  await db.exec(`
    DELETE FROM providers; DELETE FROM auth.users;
    INSERT INTO auth.users VALUES ('${SALON}', 'chef@test'), ('${MAX_LOGIN}', 'max@test'), ('${STRANGER}', 'x@test');
    INSERT INTO providers (id, name, qr_token) VALUES ('${SALON}', 'Salon', 'qr');
    UPDATE providers SET approved_at = now();
    INSERT INTO staff (id, provider_id, name, user_id, created_at) VALUES
      ('${MAX}', '${SALON}', 'Max', '${MAX_LOGIN}', '2026-01-01'), ('${SARA}', '${SALON}', 'Sara', NULL, '2026-01-02');`)
  for (const [name, [min, buffer]] of Object.entries(SERVICES)) {
    await db.query('INSERT INTO services (id, provider_id, name, duration_min, buffer_min) VALUES ($1, $2, $3, $4, $5)',
      [serviceId(name), SALON, name, min, buffer])
  }
})

const token = name => name.padEnd(36, '-')
async function add(name, service, { staff = null, status = 'waiting', called = null, scheduled = null } = {}) {
  await db.query(`INSERT INTO queue_entries
    (provider_id, service_id, customer_token, staff_id, status, position, called_at, scheduled_at, customer_name)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [SALON, serviceId(service), token(name), staff, status, scheduled ? 0 : ++count, called, scheduled, name])
}
const walkIn = (name, service, staff) => add(name, service, { staff })
const appointment = (name, service, staff, time, day) => add(name, service, { staff, scheduled: at(time, day) })
const inService = (name, service, staff, called) => add(name, service, { staff, status: 'in_service', called: at(called) })
const onlyMax = () => db.exec(`UPDATE staff SET is_active = false WHERE id = '${SARA}'`)

/** { Kunde: 'Max 10:30' } */
async function plan(now = NOW) {
  const { rows } = await db.query(`
    SELECT q.customer_name AS name, coalesce(st.name, '-') || ' ' || to_char(p.starts_at AT TIME ZONE 'Europe/Berlin', 'HH24:MI') AS slot
    FROM plan_queue($1, $2) p JOIN queue_entries q ON q.id = p.entry_id LEFT JOIN staff st ON st.id = p.lane_id`, [SALON, now])
  return Object.fromEntries(rows.map(r => [r.name, r.slot]))
}
async function details(name, now = NOW) {
  const { rows } = await db.query(`SELECT p.wait_min, p.place FROM plan_queue($1, $2) p
    JOIN queue_entries q ON q.id = p.entry_id WHERE q.customer_name = $3`, [SALON, now, name])
  return rows[0]
}

test('leere Warteschlange: kein Plan, keine Endlosschleife', async () => {
  assert.deepEqual(await plan(), {})
})

test('Restzeit laeuft herunter', async () => {
  await inService('A', 'schnitt', MAX, '09:50')
  await walkIn('B', 'schnitt', MAX)
  assert.deepEqual(await details('B'), { wait_min: 20, place: 1 })
  assert.deepEqual(await details('B', at('10:05')), { wait_min: 15, place: 1 })
})

test('Puffer nach der Leistung zaehlt mit', async () => {
  await inService('A', 'schnittPuffer', MAX, '09:50')
  await walkIn('B', 'schnittPuffer', MAX)
  await walkIn('C', 'schnitt', MAX)
  assert.deepEqual(await plan(), { B: 'Max 10:25', C: 'Max 11:00' })
})

test('ueberzogene Leistung: noch eine Minute, nie negativ', async () => {
  await inService('A', 'schnitt', MAX, '08:00')
  await walkIn('B', 'schnitt', MAX)
  assert.equal((await details('B')).wait_min, 1)
})

test('"Egal" geht sofort zum freien Mitarbeiter', async () => {
  await inService('A', 'schnitt', MAX, '10:00')
  await walkIn('B', 'schnitt', null)
  assert.deepEqual(await plan(), { B: 'Sara 10:00' })
})

test('"Egal"-Kunden davor werden mitgezaehlt', async () => {
  await inService('A', 'schnitt', MAX, '10:00')
  await inService('B', 'bart', SARA, '10:00')
  for (const n of ['C', 'D', 'E']) await walkIn(n, 'schnitt', null)
  assert.deepEqual(await plan(), { C: 'Sara 10:15', D: 'Max 10:30', E: 'Sara 10:45' })
})

test('nur die Ankunft zaehlt, auch gegen Kunden mit Wunsch-Mitarbeiter', async () => {
  await onlyMax()
  await walkIn('Egal', 'bart', null)
  await walkIn('Eigener', 'schnitt', MAX)
  assert.deepEqual(await plan(), { Egal: 'Max 10:00', Eigener: 'Max 10:15' })
})

test('Laufkunde passt genau in die Luecke vor dem Termin', async () => {
  await walkIn('Lauf', 'schnitt', MAX)
  await appointment('Termin', 'schnitt', MAX, '10:30')
  assert.deepEqual(await plan(), { Lauf: 'Max 10:00', Termin: 'Max 10:30' })
})

test('mit Puffer passt er nicht mehr und kommt nach dem Termin', async () => {
  await walkIn('Lauf', 'schnittPuffer', MAX)
  await appointment('Termin', 'schnitt', MAX, '10:30')
  assert.deepEqual(await plan(), { Termin: 'Max 10:30', Lauf: 'Max 11:00' })
})

test('kuerzere Leistung darf eine Luecke fuellen', async () => {
  await walkIn('Farbe', 'farbe', MAX)
  await walkIn('Bart', 'bart', MAX)
  await appointment('Termin', 'schnitt', MAX, '10:30')
  assert.deepEqual(await plan(), { Bart: 'Max 10:00', Termin: 'Max 10:30', Farbe: 'Max 11:00' })
})

test('"Egal" weicht dem Termin zum anderen Mitarbeiter aus', async () => {
  await inService('A', 'bart', SARA, '10:00')
  await walkIn('Lauf', 'schnitt', null)
  await appointment('Termin', 'schnitt', MAX, '10:20')
  assert.deepEqual(await plan(), { Lauf: 'Sara 10:15', Termin: 'Max 10:20' })
})

test('verspaeteter Termin bleibt vorn', async () => {
  await walkIn('Lauf', 'bart', MAX)
  await appointment('Termin', 'schnitt', MAX, '09:45')
  assert.deepEqual(await plan(), { Termin: 'Max 10:00', Lauf: 'Max 10:30' })
})

test('Termine von gestern und morgen zaehlen nicht', async () => {
  await walkIn('Lauf', 'schnitt', MAX)
  await appointment('Gestern', 'schnitt', MAX, '10:00', '2026-11-30')
  await appointment('Morgen', 'schnitt', MAX, '10:00', '2026-12-02')
  assert.deepEqual(await plan(), { Lauf: 'Max 10:00' })
})

test('Kunde eines pausierten Mitarbeiters geht nicht verloren', async () => {
  await walkIn('Lauf', 'schnitt', SARA)
  await appointment('Termin', 'schnitt', SARA, '11:00')
  await onlyMax()
  assert.deepEqual(await plan(), { Lauf: 'Max 10:00', Termin: '- 11:00' })
})

test('Salon ohne Mitarbeiter ist eine einzige Reihe', async () => {
  await db.exec('DELETE FROM staff')
  await inService('A', 'schnitt', null, '09:45')
  await walkIn('B', 'schnitt', null)
  await walkIn('C', 'bart', null)
  await appointment('Termin', 'schnitt', null, '11:00')
  assert.deepEqual(await plan(), { B: '- 10:15', C: '- 10:45', Termin: '- 11:00' })
})

test('typischer Vormittag mit zwei Mitarbeitern', async () => {
  await inService('L1', 'schnitt', MAX, '09:40')         // Max frei 10:10
  await inService('L2', 'farbe', SARA, '09:15')          // Sara frei 10:45
  await appointment('T1', 'schnittPuffer', MAX, '10:30') // bis 11:05
  await appointment('T2', 'farbe', SARA, '11:30')
  await walkIn('L3', 'schnitt', null)                    // passt bei Max nicht vor T1, nimmt Sara
  await walkIn('L4', 'bart', null)                       // passt bei Max 10:10 bis 10:25
  await walkIn('L5', 'schnitt', SARA)                    // kam nach L3, muss Saras Termin abwarten
  await walkIn('L6', 'schnitt', null)
  assert.deepEqual(await plan(), {
    L4: 'Max 10:10', T1: 'Max 10:30', L3: 'Sara 10:45', L6: 'Max 11:05', T2: 'Sara 11:30', L5: 'Sara 13:00',
  })
})

const expert = (staff, ...services) => db.query('UPDATE staff SET top_service_ids = $1 WHERE id = $2', [services.map(serviceId), staff])

test('"Egal wer": bei Gleichstand bekommt der Experte den Kunden', async () => {
  await expert(SARA, 'farbe')
  await walkIn('Farbe', 'farbe', null)
  await walkIn('Schnitt', 'schnitt', null)
  assert.deepEqual(await plan(), { Farbe: 'Sara 10:00', Schnitt: 'Max 10:00' })
})

test('"Egal wer": ist nur ein anderer frei, wartet niemand auf den Experten', async () => {
  await expert(SARA, 'farbe')
  await inService('A', 'bart', SARA, '09:50') // Sara frei 10:05
  await walkIn('Farbe', 'farbe', null)
  assert.deepEqual(await plan(), { Farbe: 'Max 10:00' })
})

test('Experte ueberholt niemanden: wer zuerst bei ihm ansteht, bleibt vorn', async () => {
  await expert(SARA, 'farbe')
  await walkIn('Wunsch', 'schnitt', SARA)
  await walkIn('Farbe', 'farbe', null)
  assert.deepEqual(await plan(), { Wunsch: 'Sara 10:00', Farbe: 'Max 10:00' })
})

test('zufaellige Tage: jeder genau einmal, nichts ueberlappt, Laufkunden verzoegern keinen Termin', async () => {
  let seed = 7
  const random = n => (seed = (seed * 48271) % 2147483647) % n
  const names = Object.keys(SERVICES)
  for (let day = 0; day < 40; day++) {
    await db.exec('DELETE FROM queue_entries')
    let expected = 0
    for (const staff of [MAX, SARA]) {
      let minute = 10 * 60 + random(90)
      while (minute < 17 * 60) {
        const service = names[random(4)]
        const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
        await appointment(`T${expected++}`, service, staff, time)
        minute += SERVICES[service][0] + SERVICES[service][1] + random(120)
      }
    }
    for (let i = random(12); i > 0; i--) await walkIn(`L${expected++}`, names[random(4)], [MAX, SARA, null][random(3)])

    const { rows } = await db.query(`SELECT p.lane_id, p.starts_at, q.scheduled_at, q.staff_id,
        p.starts_at + make_interval(mins => s.duration_min + s.buffer_min) AS ends_at
      FROM plan_queue($1, $2) p JOIN queue_entries q ON q.id = p.entry_id JOIN services s ON s.id = q.service_id
      ORDER BY p.lane_id, p.starts_at`, [SALON, NOW])
    assert.equal(rows.length, expected)
    rows.forEach((row, i) => {
      if (row.scheduled_at) assert.deepEqual(row.starts_at, row.scheduled_at)
      if (row.staff_id) assert.equal(row.lane_id, row.staff_id)
      if (rows[i + 1]?.lane_id === row.lane_id) assert.ok(row.ends_at <= rows[i + 1].starts_at)
    })
  }
})

// Ab hier mit der echten Uhr, weil die oeffentlichen Funktionen now() benutzen

const fromNow = minutes => new Date(Date.now() + minutes * 60_000).toISOString()
const book = (user, staff, starts, name = 'Lisa', service = 'schnitt') =>
  as(db, user, 'SELECT create_appointment($1, $2, $3, $4, $5) AS id', [SALON, serviceId(service), staff, starts, name])
const advance = async (user, staff) => (await as(db, user, 'SELECT advance_queue($1, $2) AS id', [SALON, staff]))[0].id
const checkIn = (name, service, staff = null, expert = false) =>
  as(db, null, 'SELECT check_in_customer($1, $2, $3, $4, $5)', [SALON, serviceId(service), token(name), staff, expert])
const ticket = async name => (await as(db, null, 'SELECT get_customer_entry($1) AS e', [token(name)]))[0].e
const entry = async id => (await db.query('SELECT * FROM queue_entries WHERE id = $1', [id])).rows[0]

test('aufgerufen wird genau der, den der Plan als Ersten zeigt', async () => {
  await checkIn('egal', 'bart')
  await checkIn('max1', 'schnitt', MAX)
  await checkIn('max2', 'bart', MAX)
  for (let i = 0; i < 3; i++) {
    await db.exec(`UPDATE queue_entries SET status = 'done' WHERE status = 'in_service'`)
    const { rows } = await db.query('SELECT entry_id FROM plan_queue($1) WHERE lane_id = $2 AND place = 1', [SALON, MAX])
    if (rows.length) assert.equal(await advance(MAX_LOGIN, MAX), rows[0].entry_id)
  }
})

test('Laufkunde wird nicht aufgerufen, wenn der Termin gleich beginnt, der Termin selbst schon', async () => {
  const [{ id }] = await book(SALON, MAX, fromNow(10))
  await checkIn('lauf', 'schnitt', MAX)
  assert.equal(await advance(SALON, MAX), null)
  await as(db, MAX_LOGIN, 'SELECT call_queue_entry($1, $2)', [id, MAX])
  assert.equal((await entry(id)).status, 'in_service')
  await assert.rejects(as(db, SALON, 'SELECT call_queue_entry($1, $2)', [id, MAX]), /aktuellen Kunden/)
})

test('Wartemarke zeigt Platz und Wartezeit, automatische Zuteilung nimmt den schnelleren', async () => {
  await db.exec(`UPDATE providers SET staff_assignment = 'auto'`)
  await checkIn('a', 'farbe')
  await checkIn('b', 'schnitt')
  await checkIn('c', 'schnitt')
  assert.deepEqual([(await ticket('a')).staff.name, (await ticket('b')).staff.name], ['Max', 'Sara'])
  const c = await ticket('c')
  assert.deepEqual([c.staff.name, c.place, c.wait_min], ['Sara', 2, 30])
})

test('Termine: Ueberschneidung, Vergangenheit und leerer Name werden abgelehnt', async () => {
  await book(SALON, MAX, fromNow(60))
  await assert.rejects(book(SALON, MAX, fromNow(75)), /anderer Termin/)
  await assert.rejects(book(SALON, MAX, fromNow(45)), /anderer Termin/)
  await book(SALON, SARA, fromNow(60))
  await assert.rejects(book(SALON, MAX, fromNow(-30)), /Vergangenheit/)
  await assert.rejects(book(SALON, MAX, fromNow(300), '  '), /Namen/)
  await assert.rejects(book(SALON, null, fromNow(300)), /Mitarbeiter wählen/)
})

test('Umbuchen auf einen belegten Mitarbeiter wird abgelehnt', async () => {
  const [{ id }] = await book(SALON, MAX, fromNow(60))
  await book(SALON, SARA, fromNow(60))
  await assert.rejects(as(db, SALON, 'UPDATE queue_entries SET staff_id = $1 WHERE id = $2', [SARA, id]), /anderer Termin/)
})

test('Mitarbeiter mit Terminen laesst sich loeschen', async () => {
  await book(SALON, MAX, fromNow(60))
  await book(SALON, MAX, fromNow(120))
  await db.query('DELETE FROM staff WHERE id = $1', [MAX])
  const { rows } = await db.query('SELECT staff_id FROM queue_entries')
  assert.deepEqual(rows, [{ staff_id: null }, { staff_id: null }])
})

test('Rechte: Mitarbeiter nur eigene Termine, Fremde und Gaeste nichts', async () => {
  const [{ id }] = await book(MAX_LOGIN, MAX, fromNow(60))
  await assert.rejects(book(MAX_LOGIN, SARA, fromNow(60)), /Kein Zugriff/)
  await assert.rejects(book(STRANGER, MAX, fromNow(200)), /Kein Zugriff/)
  await assert.rejects(book(null, MAX, fromNow(200)), /permission denied/)
  await assert.rejects(as(db, STRANGER, 'SELECT call_queue_entry($1, $2)', [id, MAX]), /Kein Zugriff/)
  await assert.rejects(as(db, STRANGER, 'SELECT call_queue_entry($1, NULL)', [id]), /Kein Zugriff/)
  await assert.rejects(as(db, MAX_LOGIN, 'SELECT call_queue_entry($1, NULL)', [id]), /Kein Zugriff/)
  await assert.rejects(as(db, MAX_LOGIN, 'SELECT * FROM plan_queue($1)', [SALON]), /permission denied/)

  const day = new Date(Date.now() + 3_600_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  const list = async user => (await as(db, user, 'SELECT get_appointments($1, $2) AS j', [SALON, day]))[0].j
  assert.equal((await list(MAX_LOGIN))[0].customer_name, 'Lisa')
  assert.deepEqual(await list(STRANGER), [])
  await assert.rejects(list(null), /permission denied/)

  const board = async user => (await as(db, user, 'SELECT get_queue_board($1) AS j', [SALON]))[0].j
  await checkIn('gast', 'schnitt')
  assert.ok((await board(MAX_LOGIN)).length >= 1)
  assert.ok(!JSON.stringify(await board(MAX_LOGIN)).includes('customer_token'))
  assert.deepEqual(await board(STRANGER), [])
  await assert.rejects(board(null), /permission denied/)
})

test('weiterschalten nimmt dem freien Experten seinen Kunden nicht weg, uebernehmen geht', async () => {
  await expert(SARA, 'farbe')
  await checkIn('Farbe', 'farbe')
  const [{ next }] = await as(db, SALON, 'SELECT advance_queue($1, $2) AS next', [SALON, MAX])
  assert.equal(next, null)
  const { id } = await ticket('Farbe')
  await as(db, MAX_LOGIN, 'SELECT call_queue_entry($1, $2)', [id, MAX])
  assert.equal((await ticket('Farbe')).status, 'in_service')
})

test('"Experte" steht fest beim schnellsten Experten an', async () => {
  await expert(MAX, 'farbe')
  await assert.rejects(checkIn('Ohne', 'bart', null, true), /kein Experte/)
  await checkIn('A', 'schnitt', MAX)
  await checkIn('B', 'farbe', null, true)
  assert.equal((await ticket('B')).staff.name, 'Max') // obwohl Sara frei ist
  assert.equal((await ticket('B')).wait_min, 30)
  await expert(SARA, 'farbe')
  await checkIn('C', 'farbe', null, true)
  assert.equal((await ticket('C')).staff.name, 'Sara')
})

test('Wartemarke zeigt Balken vor mir, aber nicht was gemacht wird', async () => {
  await checkIn('A', 'farbe', MAX)
  await checkIn('B', 'schnitt', MAX)
  await checkIn('Andere', 'schnitt', SARA)
  await checkIn('C', 'bart', MAX)
  await as(db, SALON, 'SELECT advance_queue($1, $2)', [SALON, MAX])
  const { ahead } = await ticket('C')
  assert.deepEqual(ahead.map(a => a.running), [true, false])
  for (const a of ahead) assert.deepEqual(Object.keys(a).sort(), ['ends_at', 'running', 'starts_at'])
  assert.deepEqual((await ticket('A')).ahead, [])
})

test('Auslastung zaehlt Personen je Mitarbeiter ohne Kundendaten', async () => {
  await checkIn('A', 'schnitt', MAX)
  await checkIn('B', 'bart', MAX)
  await as(db, SALON, 'SELECT advance_queue($1, $2)', [SALON, MAX])
  const [{ load }] = await as(db, null, 'SELECT get_salon_load($1) AS load', [SALON])
  assert.equal(load.waiting, 1)
  assert.equal(load.in_service, 1)
  const [max, sara] = load.lanes
  assert.deepEqual([max.staff_id, max.waiting, max.free_in_min], [MAX, 1, 45])
  assert.deepEqual([sara.staff_id, sara.waiting, sara.free_in_min, sara.running], [SARA, 0, 0, null])
  assert.doesNotMatch(JSON.stringify(load), /token|customer|Bart|bart|schnitt/)
})

test('Profil: Topskills nur aus dem eigenen Salon, Fotos nur im eigenen Ordner', async () => {
  const save = (skills, path = null) => as(db, MAX_LOGIN, 'SELECT update_my_staff_profile($1, $2, $3, $4) AS p', ['Max', '', skills, path])
  const [{ p }] = await save([serviceId('bart'), uid(999)])
  assert.deepEqual(p.top_service_ids, [serviceId('bart')])
  await assert.rejects(save(Object.keys(SERVICES).map(serviceId)), /staff_top_services_max/)
  await assert.rejects(save([], 'https://fremd.example/x.jpg'), /staff_avatar_own_folder/)
  await save([], `${SALON}/${MAX}/foto.jpg`)

  const upload = (user, path) => as(db, user, "INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', $1)", [path])
  await upload(MAX_LOGIN, `${SALON}/${MAX}/${uid(901)}.jpg`)
  await upload(SALON, `${SALON}/${SARA}/${uid(901)}.jpg`)
  await assert.rejects(upload(MAX_LOGIN, `${SALON}/${SARA}/${uid(902)}.jpg`), /row-level security/)
  await assert.rejects(upload(STRANGER, `${SALON}/${MAX}/${uid(902)}.jpg`), /row-level security/)
  await assert.rejects(upload(null, `${SALON}/${MAX}/${uid(902)}.jpg`), /row-level security|permission denied/)
})
