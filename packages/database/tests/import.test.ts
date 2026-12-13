import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { buildImportPreview, buildImportPlan, normalizePhone, type IncomingContact } from '@wedo/shared';
import { setup, as, mkUser } from './helpers';

let pool: pg.Pool;
let groom: string, bride: string, mom: string, viewer: string, outsider: string;
let ws: string, ev: string, wsB: string, evB: string, foreignGroup: string;

const mobile = (i: number) => `05${2 + (i % 3)}${String(1000000 + i).slice(-7)}`;
function contacts(prefix: string, ids: number[], fmt: (i: number) => string = (i) => mobile(i)): IncomingContact[] {
  return ids.map((i) => ({ localId: `${prefix}-${i}`, displayName: `איש קשר ${i}`, phone: fmt(i) }));
}
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, k) => a + k);

/** The same steps the mobile app runs: normalize → server match → local preview → plan → commit. */
async function importAs(uid: string, list: IncomingContact[], side: 'groom' | 'bride', opts: { session?: string; choices?: Parameters<typeof buildImportPlan>[1] } = {}) {
  const e164s = [...new Set(list.map((c) => normalizePhone(c.phone)).filter((p) => p.valid).map((p: any) => p.e164))];
  const matches = await as(pool, { role: 'authenticated', uid }, async (c) => (await c.query(`select * from import_match($1,$2,$3)`, [ws, ev, e164s])).rows);
  const preview = buildImportPreview(list, matches.map((m) => ({ guestId: m.group_id, displayName: m.display_name ?? '', nameHidden: m.display_name === null, e164: m.e164, addedBy: '' })));
  const plan = buildImportPlan(preview, opts.choices);
  const session = opts.session ?? randomUUID();
  const result = await as(pool, { role: 'authenticated', uid }, async (c) =>
    (await c.query(`select commit_import($1,$2,$3,'ios_contacts',$4,$5) r`, [ws, ev, session, side, JSON.stringify(plan.rows)])).rows[0].r);
  return { preview, plan, result, session, matches };
}

beforeAll(async () => {
  pool = await setup('wedo_import_test');
  [groom, bride, mom, viewer, outsider] = await Promise.all(range(1, 6).map((i) => mkUser(pool, `+97250000000${i}`)));
  ws = await as(pool, { role: 'authenticated', uid: groom }, async (c) => (await c.query(`select create_workspace('t') id`)).rows[0].id);
  ev = (await pool.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at) values ($1,'x','נ','א', now()+interval '60 days') returning id`, [ws])).rows[0].id;
  await pool.query(`insert into workspace_members(workspace_id,user_id,role) values ($1,$2,'CO_OWNER'),($1,$3,'CONTRIBUTOR'),($1,$4,'VIEWER')`, [ws, bride, mom, viewer]);
  wsB = await as(pool, { role: 'authenticated', uid: outsider }, async (c) => (await c.query(`select create_workspace('b') id`)).rows[0].id);
  evB = (await pool.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at) values ($1,'x','a','b', now()) returning id`, [wsB])).rows[0].id;
  foreignGroup = (await pool.query(`insert into guest_groups(workspace_id,event_id,display_name,side) values ($1,$2,'זר','groom') returning id`, [wsB, evB])).rows[0].id;
  await pool.query(`insert into guest_phone_numbers(workspace_id,group_id,raw,e164) values ($1,$2,'x','+972521000400')`, [wsB, foreignGroup]);
});
afterAll(async () => pool?.end());

describe('TEST 01–03 end-to-end through the database', () => {
  it('TEST 01: groom imports 500 contacts', async () => {
    const t = performance.now();
    const r = await importAs(groom, contacts('g', range(0, 500)), 'groom');
    expect(r.result).toEqual({ created: 500, linked: 0, already_linked: 0 });
    expect(performance.now() - t).toBeLessThan(15000);
  });
  it('TEST 02+03: bride imports 700, 150 shared written as +972 → 550 new, 150 linked, no duplicate guests', async () => {
    const shared = contacts('b', range(350, 500), (i) => `+972 ${mobile(i).slice(1, 3)}-${mobile(i).slice(3)}`);
    const own = contacts('b', range(5000, 5550));
    const r = await importAs(bride, [...shared, ...own], 'bride');
    expect(r.preview.counts).toMatchObject({ existingMatch: 150, new: 550, conflicts: 0 });
    expect(r.result).toEqual({ created: 550, linked: 150, already_linked: 0 });
    const q = await pool.query(`select count(*)::int groups, count(*) filter (where side='shared')::int shared from guest_groups where event_id=$1`, [ev]);
    expect(q.rows[0]).toEqual({ groups: 1050, shared: 150 });
    const twoSources = await pool.query(`select count(*)::int n from (select group_id from guest_sources where workspace_id=$1 group by 1 having count(distinct added_by)=2) x`, [ws]);
    expect(twoSources.rows[0].n).toBe(150);
  });
  it('a retried commit with the same session is a no-op that returns the first result', async () => {
    const list = contacts('r', range(9000, 9010));
    const first = await importAs(groom, list, 'groom');
    const again = await importAs(groom, list, 'groom', { session: first.session });
    expect(again.result).toMatchObject({ created: 10, replayed: true });
    expect((await pool.query(`select count(*)::int n from guest_groups where event_id=$1`, [ev])).rows[0].n).toBe(1060);
  });
  it('two simultaneous commits of the same session create rows once', async () => {
    const session = randomUUID();
    const rows = JSON.stringify(contacts('p', range(9100, 9105)).map((c) => ({ local_key: c.localId, name: c.displayName, raw: c.phone, e164: (normalizePhone(c.phone) as any).e164, action: 'new' })));
    const call = () => as(pool, { role: 'authenticated', uid: groom }, async (c) => (await c.query(`select commit_import($1,$2,$3,'csv','groom',$4) r`, [ws, ev, session, rows])).rows[0].r);
    const [a, b] = await Promise.all([call(), call()]);
    expect([a.created, b.created]).toEqual([5, 5]);
    expect([a.replayed, b.replayed].filter(Boolean)).toHaveLength(1);
    expect((await pool.query(`select count(*)::int n from guest_groups where event_id=$1`, [ev])).rows[0].n).toBe(1065);
  });
  it('TEST 21: a household member sharing a known number can be added as a separate guest', async () => {
    const list = [{ localId: 's1', displayName: 'סבתא שושנה', phone: mobile(10) }]; // groom already has "איש קשר 10" on this number
    const auto = await importAs(bride, list, 'bride').catch((e) => e);
    expect(auto.plan?.unresolved ?? ['s1']).toEqual(['s1']); // not silently merged
    const r = await importAs(bride, list, 'bride', { choices: { s1: { action: 'new' } } });
    expect(r.result.created).toBe(1);
    const n = await pool.query(`select count(*)::int n from guest_phone_numbers where workspace_id=$1 and e164=$2`, [ws, (normalizePhone(mobile(10)) as any).e164]);
    expect(n.rows[0].n).toBe(2);
  });
});

describe('import privacy & tampering', () => {
  it('CONTRIBUTOR learns only that a number exists, not the guest name; linking reveals only that guest', async () => {
    const r = await importAs(mom, contacts('m', [20, 30]), 'bride');
    expect(r.matches.every((m: any) => m.display_name === null)).toBe(true);
    expect(r.result.linked).toBe(2);
    const visible = await as(pool, { role: 'authenticated', uid: mom }, (c) => c.query(`select display_name from guest_groups order by display_name`));
    expect(visible.rows.map((x) => x.display_name)).toEqual(['איש קשר 20', 'איש קשר 30']);
  });
  it('VIEWER cannot import or probe numbers', async () => {
    await expect(as(pool, { role: 'authenticated', uid: viewer }, (c) => c.query(`select * from import_match($1,$2,$3)`, [ws, ev, ['+972521000001']]))).rejects.toThrow(/forbidden/);
  });
  const commitRaw = (uid: string, rows: unknown[], wsId = ws, evId = ev) =>
    as(pool, { role: 'authenticated', uid }, (c) => c.query(`select commit_import($1,$2,$3,'csv','groom',$4)`, [wsId, evId, randomUUID(), JSON.stringify(rows)]));
  const count = async () => (await pool.query(`select count(*)::int n from guest_groups where event_id=$1`, [ev])).rows[0].n;
  it('link to another tenant\'s guest is rejected and the whole batch rolls back', async () => {
    const before = await count();
    await expect(commitRaw(groom, [
      { local_key: 'ok', name: 'תקין', raw: 'x', e164: '+972549990001', action: 'new' },
      { local_key: 'evil', name: 'x', raw: 'x', e164: '+972521000400', action: 'link', target_group_id: foreignGroup },
    ])).rejects.toThrow(/invalid_target/);
    expect(await count()).toBe(before);
  });
  it('link to an in-workspace guest whose phone differs is rejected (no attaching to arbitrary ids)', async () => {
    const someGroup = (await pool.query(`select id from guest_groups where event_id=$1 limit 1`, [ev])).rows[0].id;
    await expect(commitRaw(mom, [{ local_key: 'x', name: 'x', raw: 'x', e164: '+972549990002', action: 'link', target_group_id: someGroup }])).rejects.toThrow(/target_phone_mismatch/);
  });
  it('non-E.164 phones, bad actions, other workspaces and oversized batches are rejected', async () => {
    await expect(commitRaw(groom, [{ local_key: 'x', name: 'x', raw: 'x', e164: '0501234567', action: 'new' }])).rejects.toThrow(/invalid_phone/);
    await expect(commitRaw(groom, [{ local_key: 'x', name: 'x', raw: 'x', e164: '+972501234567', action: 'delete' }])).rejects.toThrow(/invalid_action/);
    await expect(commitRaw(groom, [], wsB, evB)).rejects.toThrow(/forbidden/);
    await expect(commitRaw(groom, [], ws, evB)).rejects.toThrow(/event_not_in_workspace/);
    await expect(commitRaw(groom, Array.from({ length: 3001 }, () => ({})))).rejects.toThrow(/invalid_rows/);
  });
  it('a session id cannot be hijacked by another user', async () => {
    const r = await importAs(groom, contacts('h', [9200]), 'groom');
    await expect(as(pool, { role: 'authenticated', uid: bride }, (c) => c.query(`select commit_import($1,$2,$3,'csv','bride','[]')`, [ws, ev, r.session]))).rejects.toThrow(/forbidden/);
  });
  it('import never queues messages (Phase 4: no automatic sending)', async () => {
    expect((await pool.query(`select count(*)::int n from jobs`)).rows[0].n).toBe(0);
    expect((await pool.query(`select count(*)::int n from messages`)).rows[0].n).toBe(0);
  });
});
