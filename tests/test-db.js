import fs from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const MIGRATIONS = new URL('../supabase/migrations/', import.meta.url)

/** Echte Postgres-Datenbank im Speicher, aufgebaut aus den Migrationen des Repos */
export async function createTestDb() {
  const db = new PGlite()
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE PUBLICATION supabase_realtime;`)
  for (const file of fs.readdirSync(MIGRATIONS).sort()) {
    await db.exec(fs.readFileSync(new URL(file, MIGRATIONS), 'utf8'))
  }
  return db
}

export const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** Fuehrt SQL als Gast (userId = null) oder als angemeldeter Nutzer aus */
export async function as(db, userId, sql, params) {
  await db.query(`SELECT set_config('test.uid', $1, false)`, [userId ?? ''])
  await db.exec(`SET ROLE ${userId ? 'authenticated' : 'anon'}`)
  try {
    return (await db.query(sql, params)).rows
  } finally {
    await db.exec('RESET ROLE')
  }
}
