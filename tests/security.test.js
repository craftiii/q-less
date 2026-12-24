// Angriffe auf die Datenbank. Jeder Test ist ein Versuch, der scheitern muss.
import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'

const CHEF = uid(1), CHEF2 = uid(2), ERIK = uid(11), BOB = uid(12), ERIK_LOGIN = uid(21), KUNDE = uid(22), CUT = uid(31), CUT2 = uid(32)
let db
before(async () => { db = await createTestDb() })
beforeEach(async () => {
  await db.exec(`
    SELECT set_config('request.headers', '', false);
    DELETE FROM providers; DELETE FROM auth.users; DELETE FROM storage.objects;
    INSERT INTO auth.users VALUES ('${CHEF}', 'chef@test'), ('${CHEF2}', 'fremd@test'), ('${ERIK_LOGIN}', 'erik@test'), ('${KUNDE}', 'kunde@test');
    INSERT INTO providers (id, name, qr_token) VALUES ('${CHEF}', 'Salon', 'qr'), ('${CHEF2}', 'Fremd', 'qr2');
    UPDATE providers SET approved_at = now();
    INSERT INTO services (id, provider_id, name, duration_min) VALUES ('${CUT}', '${CHEF}', 'Schnitt', 30), ('${CUT2}', '${CHEF2}', 'Bart', 15);
    INSERT INTO staff (id, provider_id, name, user_id) VALUES ('${ERIK}', '${CHEF}', 'Erik', '${ERIK_LOGIN}'), ('${BOB}', '${CHEF2}', 'Bob', NULL);`)
})
const token = c => String(c).padEnd(36, '-')
const checkIn = (c, salon = CHEF, cut = CUT) => as(db, null, 'SELECT check_in_customer($1, $2, $3)', [salon, cut, token(c)])
const from = ip => db.query(`SELECT set_config('request.headers', $1, false)`, [ip ? JSON.stringify({ 'cf-connecting-ip': ip }) : ''])
const denied = (user, sql, params) => assert.rejects(as(db, user, sql, params), /permission denied|row-level security|Kein Zugriff|violates check/, sql)

test('jede Tabelle hat RLS, Gaeste lesen keine einzige direkt ausser den Vorlagen', async () => {
  const { rows } = await db.query(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm')`)
  assert.deepEqual(rows.filter(r => !r.relrowsecurity), [])
  for (const { relname } of rows.filter(r => r.relname !== 'catalog_templates')) await denied(null, `SELECT * FROM ${relname}`)
})

test('niemand macht sich selbst zum Admin oder verlaengert die eigene Lizenz', async () => {
  for (const user of [CHEF, ERIK_LOGIN, KUNDE]) {
    await denied(user, `INSERT INTO platform_admins (user_id) VALUES ('${user}')`)
    await denied(user, 'SELECT admin_list_salons()')
    await denied(user, `SELECT admin_update_license('${CHEF}', 'premium', NULL, false, NULL)`)
    await denied(user, `SELECT redeem_support_code('AAAABBBB')`)
  }
  for (const set of [`plan_type = 'premium'`, `licensed_until = NULL`, 'is_blocked = false', `id = '${CHEF2}'`])
    await denied(CHEF, `UPDATE providers SET ${set} WHERE id = '${CHEF}'`)
  await denied(CHEF, `UPDATE staff SET user_id = '${CHEF2}' WHERE id = '${ERIK}'`)
})

test('fremde IDs einsetzen bringt nichts', async () => {
  await checkIn('A')
  const { rows: [{ id }] } = await db.query('SELECT id FROM queue_entries')
  for (const user of [CHEF2, KUNDE]) {
    for (const table of ['providers', 'staff', 'services']) assert.deepEqual(
      await as(db, user, `SELECT id FROM ${table} WHERE id IN ('${CHEF}', '${ERIK}', '${CUT}')`), [], table)
    assert.deepEqual(await as(db, user, 'SELECT id FROM queue_entries'), [])
    await denied(user, `SELECT remove_queue_entry('${id}')`)
    assert.deepEqual(await as(db, user, `UPDATE staff SET name = 'x' WHERE id = '${ERIK}' RETURNING id`), [])
  }
  await assert.rejects(as(db, CHEF, `UPDATE queue_entries SET staff_id = '${BOB}' WHERE id = '${id}'`), /Mitarbeiter/)
})

test('Laden und Team lesen weder Wartemarke noch Standort noch Kundennamen aus der Tabelle', async () => {
  await checkIn('A')
  for (const user of [CHEF, ERIK_LOGIN]) {
    assert.equal((await as(db, user, 'SELECT id, status, provider_id FROM queue_entries')).length, 1)
    for (const col of ['customer_token', 'geo_lat', 'geo_lng', 'fcm_token', 'customer_name']) await denied(user, `SELECT ${col} FROM queue_entries`)
  }
})

test('der Laden faelscht keine Eintraege an der Datenbank vorbei', async () => {
  await checkIn('A')
  await denied(CHEF, `INSERT INTO queue_entries (provider_id, service_id, customer_token, position, status) VALUES ('${CHEF}', '${CUT}', '${token('X')}', 1, 'in_service')`)
  await denied(CHEF, 'UPDATE queue_entries SET position = 0')
  await denied(CHEF, `UPDATE queue_entries SET status = 'done'`)
  await denied(CHEF, 'DELETE FROM queue_entries')
})

test('dieselbe Wartemarke steht nur einmal an, danach geht es wieder', async () => {
  await checkIn('A')
  await assert.rejects(checkIn('A'), /schon an/)
  await as(db, null, 'SELECT cancel_customer_entry($1)', [token('A')])
  await checkIn('A')
})

test('ein Anschluss flutet keine Warteschlange, andere kommen weiter dran', async () => {
  await from('1.1.1.1')
  for (let i = 0; i < 10; i++) await checkIn(`A${i}`)
  await assert.rejects(checkIn('A10'), /zu viele/i)
  await from('2.2.2.2')
  await checkIn('B')
  await db.exec(`UPDATE check_in_log SET at = now() - interval '11 minutes'`)
  await from('1.1.1.1')
  await checkIn('A10')
  const { rows } = await db.query('SELECT ip_hash FROM check_in_log')
  assert.ok(rows.every(r => !r.ip_hash.includes('.')))
})

test('irgendwann ist die Schlange voll', async () => {
  await db.exec(`INSERT INTO queue_entries (provider_id, service_id, customer_token, position, status)
    SELECT '${CHEF}', '${CUT}', 'voll-' || i, i, 'waiting' FROM generate_series(1, 100) i`)
  await assert.rejects(checkIn('A'), /voll/)
})

test('Script im Namen bleibt Text, Farbe und Laenge werden geprueft', async () => {
  const script = '<img src=x onerror=alert(1)>'
  await as(db, CHEF, 'UPDATE staff SET name = $1 WHERE id = $2', [script, ERIK])
  assert.equal((await as(db, null, 'SELECT name FROM get_public_staff($1)', [CHEF]))[0].name, script)
  await denied(CHEF, `UPDATE staff SET color = 'red;background:url(https://boese.example)'`)
  await denied(CHEF, `UPDATE staff SET name = repeat('x', 61)`)
  await denied(CHEF, `UPDATE staff SET bio = repeat('x', 1001)`)
  await denied(CHEF, `UPDATE providers SET name = repeat('x', 5000)`)
  await denied(CHEF, `UPDATE services SET name = repeat('x', 5000)`)
  await denied(CHEF, 'UPDATE services SET duration_min = -5')
})

test('hochladen: nur eigener Ordner, nur .jpg mit Zufallsnamen, begrenzte Zahl', async () => {
  const put = (user, bucket, name) => as(db, user, 'INSERT INTO storage.objects (bucket_id, name) VALUES ($1, $2)', [bucket, name])
  const refuse = (...a) => assert.rejects(put(...a), /row-level security/, a.join())
  await put(CHEF, 'banners', `${CHEF}/${uid(50)}.jpg`)
  await put(CHEF, 'avatars', `${CHEF}/${ERIK}/${uid(50)}.jpg`)
  for (const name of ['shell.php', `${uid(51)}.php`, `${uid(51)}.jpg.php`, `${uid(51)}.svg`, `${uid(51)}.html`, `../${uid(51)}.jpg`, `a/${uid(51)}.jpg`]) {
    await refuse(CHEF, 'banners', `${CHEF}/${name}`)
    await refuse(CHEF, 'avatars', `${CHEF}/${ERIK}/${name}`)
  }
  await refuse(CHEF2, 'banners', `${CHEF}/${uid(52)}.jpg`)
  await refuse(KUNDE, 'avatars', `${CHEF}/${ERIK}/${uid(52)}.jpg`)
  await refuse(null, 'banners', `${CHEF}/${uid(52)}.jpg`)
  for (let i = 1; i < 10; i++) await put(CHEF, 'banners', `${CHEF}/${uid(60 + i)}.jpg`)
  await refuse(CHEF, 'banners', `${CHEF}/${uid(80)}.jpg`)
})

test('Leistungen gibt es nur je Salon, nicht als Liste aller Salons', async () => {
  await denied(null, 'SELECT * FROM services')
  assert.deepEqual(await as(db, null, 'SELECT name FROM get_public_services($1)', [CHEF]), [{ name: 'Schnitt' }])
})
