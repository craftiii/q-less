import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { createTestDb, uid, as } from './test-db.js'
import { qrTokenFromText } from '../src/utils/qrCodeHelper.js'

let db
before(async () => {
  db = await createTestDb()
  await db.exec(`
    INSERT INTO auth.users VALUES ('${uid(9)}', 'kunde@test');
    INSERT INTO providers (id, name, address, qr_token, is_blocked) VALUES
      ('${uid(1)}', 'Haarstudio Anna', 'Markt 1, Weimar', 'a', false),
      ('${uid(2)}', 'Salon 100% Weimar', NULL, 'b', false),
      ('${uid(3)}', 'Weimarer Schnitt', 'Jena', 'c', false),
      ('${uid(4)}', 'Weimar Gesperrt', NULL, 'd', true);
    UPDATE providers SET approved_at = now();`)
})
const search = async (q, user = uid(9)) =>
  (await as(db, user, 'SELECT search_salons($1) AS r', [q]))[0].r.map(s => s.name)

test('findet nach Name und Ort, Namensanfang zuerst, gesperrte nie', async () => {
  assert.deepEqual(await search(' WEIMAR '), ['Weimarer Schnitt', 'Haarstudio Anna', 'Salon 100% Weimar'])
  assert.deepEqual(await search('anna'), ['Haarstudio Anna'])
})

test('unter 3 Zeichen, mit Platzhaltern oder ohne Login gibt es keine Liste', async () => {
  for (const q of ['', null, 'we', '   ', '%%%', '___']) assert.deepEqual(await search(q), [])
  assert.deepEqual(await search('100%'), ['Salon 100% Weimar'])
  await assert.rejects(search('weimar', null), /permission denied/)
})

test('der Scanner nimmt nur Q-Less-Codes an', () => {
  const read = text => qrTokenFromText(text, 'localhost:5173')
  assert.equal(read('https://qless.cloud/check-in/ab-12_x'), 'ab-12_x')
  assert.equal(read('http://localhost:5173/check-in/qa'), 'qa')
  for (const text of ['https://evil.example/check-in/qa', 'https://qless.cloud.evil.example/check-in/qa',
    'https://qless.cloud/admin', 'https://qless.cloud/check-in/a/b', 'javascript:alert(1)', 'hallo', '']) assert.equal(read(text), null, text)
})
