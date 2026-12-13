import 'server-only';
import pg from 'pg';

const g = globalThis as unknown as { __wedoPool?: pg.Pool };
export const pool = (g.__wedoPool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));

/**
 * Run as the anonymous role: the RSVP site has NO table access, only rsvp_get/rsvp_submit.
 * In production this is Supabase RPC with the anon key; locally it's `set local role anon`.
 */
export async function asAnon<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('set local role anon');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
