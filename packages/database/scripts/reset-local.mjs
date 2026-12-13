// Drops and recreates the local test DB, applies all migrations in order. LOCAL ONLY.
import pg from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const base = process.env.WEDO_PG_ADMIN ?? 'postgres://wedo:wedo@localhost:5432/postgres';
const dbName = process.env.WEDO_TEST_DB ?? 'wedo_test';
export async function resetDb() {
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`drop database if exists ${dbName} with (force)`);
  await admin.query(`create database ${dbName}`);
  await admin.end();
  const c = new pg.Client({ connectionString: base.replace(/\/postgres$/, '/' + dbName) });
  await c.connect();
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await c.query(readFileSync(join(dir, f), 'utf8'));
  await c.end();
  return base.replace(/\/postgres$/, '/' + dbName);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) resetDb().then((u) => console.log('migrated', u));
