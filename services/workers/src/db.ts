import pg from 'pg';
export type Db = pg.Pool;
/** Workers connect with the service role (bypasses RLS) — every query below MUST scope by workspace/group explicitly. */
export function connect(url = process.env.DATABASE_URL!): Db {
  return new pg.Pool({ connectionString: url, max: 10 });
}
