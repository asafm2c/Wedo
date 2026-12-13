import pg from 'pg';
// @ts-ignore
import { resetDb } from '../scripts/reset-local.mjs';

export async function setup(dbName: string) {
  const url: string = await resetDb(dbName);
  const pool = new pg.Pool({ connectionString: url, max: 8 });
  return pool;
}

/** Run fn as a Supabase-style role inside a transaction (role + JWT sub are transaction-local). */
export async function as<T>(pool: pg.Pool, who: { role: 'anon' | 'authenticated' | 'service_role'; uid?: string }, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who.uid ?? '']);
    await c.query(`set local role ${who.role}`);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

export async function mkUser(pool: pg.Pool, phone: string): Promise<string> {
  const r = await pool.query('insert into auth.users(phone) values ($1) returning id', [phone]);
  return r.rows[0].id;
}
