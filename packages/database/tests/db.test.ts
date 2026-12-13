import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { setup, as, mkUser } from './helpers';

let pool: pg.Pool;
let groom: string, bride: string, mom: string, viewer: string, stranger: string;
let wsA: string, wsB: string, eventA: string, eventB: string;
let gGroom: string, gMom: string, gB: string;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const tokenA = randomBytes(32).toString('base64url');

beforeAll(async () => {
  pool = await setup('wedo_test');
  [groom, bride, mom, viewer, stranger] = await Promise.all(['+972500000001', '+972500000002', '+972500000003', '+972500000004', '+972500000005'].map((p) => mkUser(pool, p)));
  wsA = await as(pool, { role: 'authenticated', uid: groom }, async (c) => (await c.query(`select create_workspace('נועה ואור','groom','groom') id`)).rows[0].id);
  wsB = await as(pool, { role: 'authenticated', uid: stranger }, async (c) => (await c.query(`select create_workspace('חתונה אחרת') id`)).rows[0].id);
  // invitations: bride as CO_OWNER, mom as CONTRIBUTOR, viewer
  await as(pool, { role: 'authenticated', uid: groom }, async (c) => {
    for (const [code, role] of [['BRIDE-CODE', 'CO_OWNER'], ['MOM-CODE', 'CONTRIBUTOR'], ['VIEW-CODE', 'VIEWER']])
      await c.query(`insert into workspace_invitations(workspace_id, code_hash, role, created_by, expires_at) values ($1,$2,$3,$4, now() + interval '1 day')`, [wsA, sha(code), role, groom]);
    await c.query(`insert into workspace_invitations(workspace_id, code_hash, role, created_by, expires_at) values ($1,$2,'EDITOR',$3, now() - interval '1 minute')`, [wsA, sha('OLD-CODE'), groom]);
    eventA = (await c.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at,venue_name) values ($1,'החתונה','נועה','אור', now() + interval '30 days','גן אירועים') returning id`, [wsA])).rows[0].id;
  });
  for (const [uid, code] of [[bride, 'BRIDE-CODE'], [mom, 'MOM-CODE'], [viewer, 'VIEW-CODE']] as const)
    await as(pool, { role: 'authenticated', uid }, (c) => c.query(`select join_workspace($1)`, [code]));
  // guests: one added by groom, one by mom
  const addGroup = (uid: string, name: string, src: string) => as(pool, { role: 'authenticated', uid }, async (c) =>
    (await c.query(`select add_guest_group($1,$2,$3,'bride',3,$4,$5) id`, [wsA, eventA, name, src, JSON.stringify([{ raw: '050-1234567', e164: '+972501234567' }])])).rows[0].id as string);
  // mom's insert must happen with her own source row; RLS insert check allows write_own
  gGroom = await addGroup(groom, 'משפחת לוי', 'manual');
  gMom = await addGroup(mom, 'דודה רחל', 'android_contacts');
  await as(pool, { role: 'authenticated', uid: stranger }, async (c) => {
    eventB = (await c.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at) values ($1,'x','a','b', now() + interval '60 days') returning id`, [wsB])).rows[0].id;
    gB = (await c.query(`insert into guest_groups(workspace_id,event_id,display_name,side) values ($1,$2,'סוד','groom') returning id`, [wsB, eventB])).rows[0].id;
  });
  await pool.query(`insert into rsvp_tokens(workspace_id, group_id, token_hash) values ($1,$2,$3)`, [wsA, gGroom, sha(tokenA)]);
});
afterAll(async () => pool?.end());

describe('workspace & join', () => {
  it('creator is OWNER and default categories seeded', async () => {
    const r = await as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select count(*)::int n from guest_categories where workspace_id=$1`, [wsA]));
    expect(r.rows[0].n).toBe(10);
  });
  it('join code is single-use and expiry is enforced', async () => {
    const other = await mkUser(pool, '+972500000099');
    await expect(as(pool, { role: 'authenticated', uid: other }, (c) => c.query(`select join_workspace('BRIDE-CODE')`))).rejects.toThrow(/invalid_or_expired/);
    await expect(as(pool, { role: 'authenticated', uid: other }, (c) => c.query(`select join_workspace('OLD-CODE')`))).rejects.toThrow(/invalid_or_expired/);
  });
  it('both partners see the same list', async () => {
    const n = async (uid: string) => (await as(pool, { role: 'authenticated', uid }, (c) => c.query(`select count(*)::int n from guest_groups`))).rows[0].n;
    expect(await n(groom)).toBe(2);
    expect(await n(bride)).toBe(2);
  });
});

describe('TEST 17: tenant isolation', () => {
  it('member of A cannot read or modify B', async () => {
    await as(pool, { role: 'authenticated', uid: groom }, async (c) => {
      expect((await c.query(`select * from guest_groups where id=$1`, [gB])).rowCount).toBe(0);
      expect((await c.query(`select * from events where id=$1`, [eventB])).rowCount).toBe(0);
      expect((await c.query(`update guest_groups set display_name='hacked' where id=$1`, [gB])).rowCount).toBe(0);
      expect((await c.query(`delete from guest_groups where id=$1`, [gB])).rowCount).toBe(0);
      expect((await c.query(`select * from wedding_workspaces where id=$1`, [wsB])).rowCount).toBe(0);
    });
  });
  it('cannot add guests to another tenant via function', async () => {
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select add_guest_group($1,$2,'x','groom',2,'manual')`, [wsB, eventB]))).rejects.toThrow(/forbidden/);
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select add_guest_group($1,$2,'x','groom',2,'manual')`, [wsA, eventB]))).rejects.toThrow(/event_not_in_workspace/);
  });
  it('cannot insert rows into another tenant', async () => {
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`insert into guest_groups(workspace_id,event_id,display_name,side) values ($1,$2,'x','groom')`, [wsB, eventB]))).rejects.toThrow(/row-level security/);
  });
  it('cannot add self to another workspace', async () => {
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`insert into workspace_members(workspace_id,user_id,role) values ($1,$2,'OWNER')`, [wsB, groom]))).rejects.toThrow(/row-level security/);
  });
  it('cannot stop automations of another workspace', async () => {
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select stop_all_automations($1)`, [wsB]))).rejects.toThrow(/forbidden/);
  });
  it('anon has no direct table access', async () => {
    await expect(as(pool, { role: 'anon' }, (c) => c.query(`select * from guest_groups`))).rejects.toThrow(/permission denied/);
    await expect(as(pool, { role: 'anon' }, (c) => c.query(`select * from guest_phone_numbers`))).rejects.toThrow(/permission denied/);
  });
  it('authenticated users cannot touch the job queue or claim jobs', async () => {
    await as(pool, { role: 'authenticated', uid: groom }, async (c) => expect((await c.query(`select * from jobs`)).rowCount).toBe(0));
    await expect(as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select * from claim_jobs('x',10)`))).rejects.toThrow(/permission denied/);
  });
});

describe('scoped permissions', () => {
  it('CONTRIBUTOR (mother of bride) sees only her own guests', async () => {
    const r = await as(pool, { role: 'authenticated', uid: mom }, (c) => c.query(`select id from guest_groups`));
    expect(r.rows.map((x) => x.id)).toEqual([gMom]);
    const u = await as(pool, { role: 'authenticated', uid: mom }, (c) => c.query(`update guest_groups set notes='x' where id=$1`, [gGroom]));
    expect(u.rowCount).toBe(0);
  });
  it('VIEWER reads all but cannot write; TEST 22: has no export capability', async () => {
    await as(pool, { role: 'authenticated', uid: viewer }, async (c) => {
      expect((await c.query(`select count(*)::int n from guest_groups`)).rows[0].n).toBe(2);
      expect((await c.query(`update guest_groups set notes='x'`)).rowCount).toBe(0);
      expect((await c.query(`select has_cap($1,'guests.export') ok`, [wsA])).rows[0].ok).toBe(false);
    });
  });
  it('non-managers cannot change roles; nobody can edit OWNER row', async () => {
    const r = await as(pool, { role: 'authenticated', uid: mom }, (c) => c.query(`update workspace_members set role='OWNER' where user_id=$1`, [mom]));
    expect(r.rowCount).toBe(0);
    const r2 = await as(pool, { role: 'authenticated', uid: bride }, (c) => c.query(`update workspace_members set role='VIEWER' where user_id=$1`, [groom]));
    expect(r2.rowCount).toBe(0);
  });
});

describe('RSVP via token (anonymous)', () => {
  const submit = (st: string, a: number, ch: number, token = tokenA) =>
    as(pool, { role: 'anon' }, async (c) => (await c.query(`select rsvp_submit($1,$2,$3,$4) r`, [token, st, a, ch])).rows[0].r);
  it('rsvp_get exposes only this guest + public event data', async () => {
    const r = await as(pool, { role: 'anon' }, async (c) => (await c.query(`select rsvp_get($1) r`, [tokenA])).rows[0].r);
    expect(r.guest.display_name).toBe('משפחת לוי');
    expect(JSON.stringify(r)).not.toContain('+972');
    expect(JSON.stringify(r)).not.toContain('דודה רחל');
    expect(r.guest).not.toHaveProperty('notes');
  });
  it('TEST 06/07/08: confirm 2 → change to 3 → cancel; history kept', async () => {
    expect(await submit('attending', 2, 0)).toMatchObject({ ok: true, total: 2 });
    expect(await submit('attending', 2, 1)).toMatchObject({ ok: true, total: 3 });
    expect(await submit('declined', 2, 0)).toMatchObject({ ok: true, total: 0 });
    const h = await pool.query(`select status, adults+children total from rsvp_history where group_id=$1 order by id`, [gGroom]);
    expect(h.rows).toEqual([{ status: 'attending', total: 2 }, { status: 'attending', total: 3 }, { status: 'declined', total: 0 }]);
  });
  it('TEST 16: over quota rejected at DB level', async () => {
    expect(await submit('attending', 4, 0)).toMatchObject({ ok: false, code: 'over_quota' });
  });
  it('TEST 27: unknown, revoked, expired tokens rejected', async () => {
    expect(await submit('attending', 1, 0, randomBytes(32).toString('base64url'))).toMatchObject({ ok: false, code: 'not_found' });
    const t2 = randomBytes(32).toString('base64url');
    await pool.query(`insert into rsvp_tokens(workspace_id, group_id, token_hash, revoked_at) values ($1,$2,$3, now())`, [wsA, gGroom, sha(t2)]);
    expect(await submit('attending', 1, 0, t2)).toMatchObject({ code: 'token_revoked' });
    const t3 = randomBytes(32).toString('base64url');
    await pool.query(`insert into rsvp_tokens(workspace_id, group_id, token_hash, expires_at) values ($1,$2,$3, now() - interval '1 s')`, [wsA, gGroom, sha(t3)]);
    expect(await submit('attending', 1, 0, t3)).toMatchObject({ code: 'token_expired' });
  });
  it('TEST 10: answering cancels queued reminders and AI calls for that guest only', async () => {
    await pool.query(`insert into jobs(workspace_id, kind, payload, run_at) values ($1,'send_reminder',$2, now() + interval '1 s'), ($1,'ai_call',$2, now()+interval '1 day'), ($1,'send_reminder',$3, now())`,
      [wsA, { group_id: gGroom }, { group_id: gMom }]);
    await submit('attending', 1, 0);
    const r = await pool.query(`select payload->>'group_id' g, status from jobs order by id`);
    expect(r.rows.filter((x) => x.g === gGroom).every((x) => x.status === 'cancelled')).toBe(true);
    expect(r.rows.find((x) => x.g === gMom)?.status).toBe('queued');
  });
  it('TEST 20: cancelled event blocks RSVP', async () => {
    await pool.query(`update events set status='cancelled' where id=$1`, [eventA]);
    expect(await submit('attending', 1, 0)).toMatchObject({ ok: false, code: 'event_cancelled' });
    await pool.query(`update events set status='active' where id=$1`, [eventA]);
  });
});

describe('concurrency & queue', () => {
  it('TEST 05: concurrent edits — second writer with stale version gets a conflict', async () => {
    const v = (await pool.query(`select version from guest_groups where id=$1`, [gGroom])).rows[0].version;
    await as(pool, { role: 'authenticated', uid: groom }, (c) => c.query(`select update_group($1,$2,$3)`, [gGroom, v, { notes: 'מהחתן' }]));
    await expect(as(pool, { role: 'authenticated', uid: bride }, (c) => c.query(`select update_group($1,$2,$3)`, [gGroom, v, { notes: 'מהכלה' }]))).rejects.toThrow(/version_conflict/);
    expect((await pool.query(`select notes, manually_edited_fields from guest_groups where id=$1`, [gGroom])).rows[0]).toMatchObject({ notes: 'מהחתן', manually_edited_fields: ['notes'] });
  });
  it('TEST 11: crashed worker lease expires and job is reclaimed exactly once', async () => {
    await pool.query(`delete from jobs`);
    await pool.query(`insert into jobs(kind, dedupe_key) values ('noop','k1')`);
    const a = await as(pool, { role: 'service_role' }, (c) => c.query(`select * from claim_jobs('w1', 10, 1)`));
    expect(a.rowCount).toBe(1);
    const b = await as(pool, { role: 'service_role' }, (c) => c.query(`select * from claim_jobs('w2', 10, 1)`));
    expect(b.rowCount).toBe(0); // still leased
    await pool.query(`update jobs set locked_until = now() - interval '1 s'`); // simulate crash past lease
    const c2 = await as(pool, { role: 'service_role' }, (c) => c.query(`select * from claim_jobs('w2', 10, 1)`));
    expect(c2.rows[0]).toMatchObject({ locked_by: 'w2', attempts: 2 });
  });
  it('parallel claimers never get the same job (SKIP LOCKED)', async () => {
    await pool.query(`delete from jobs`);
    await pool.query(`insert into jobs(kind) select 'noop' from generate_series(1,50)`);
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => as(pool, { role: 'service_role' }, (c) => c.query(`select id from claim_jobs($1, 20)`, ['w' + i]))));
    const ids = results.flatMap((r) => r.rows.map((x) => x.id));
    expect(ids.length).toBe(50);
    expect(new Set(ids).size).toBe(50);
  });
  it('dedupe_key prevents double-scheduling', async () => {
    await pool.query(`insert into jobs(kind, dedupe_key) values ('x','reminder:g:1')`);
    await expect(pool.query(`insert into jobs(kind, dedupe_key) values ('x','reminder:g:1')`)).rejects.toThrow(/duplicate key/);
  });
  it('TEST 13: duplicate webhook is detected by primary key', async () => {
    const ins = () => pool.query(`insert into webhook_events(provider, external_id) values ('mock','evt-1') on conflict do nothing`);
    expect((await ins()).rowCount).toBe(1);
    expect((await ins()).rowCount).toBe(0);
  });
  it('message idempotency key blocks a second send row', async () => {
    const q = `insert into messages(workspace_id, group_id, kind, channel, to_e164, body, idempotency_key) values ($1,$2,'invite','sms','+972501234567','x','invite:k') on conflict (idempotency_key) do nothing`;
    expect((await pool.query(q, [wsA, gMom])).rowCount).toBe(1);
    expect((await pool.query(q, [wsA, gMom])).rowCount).toBe(0);
  });
  it('TEST 20 (stop): emergency stop cancels all queued jobs of the workspace only', async () => {
    await pool.query(`delete from jobs`);
    await pool.query(`insert into jobs(workspace_id, kind) values ($1,'send_reminder'), ($1,'ai_call'), ($2,'send_reminder')`, [wsA, wsB]);
    const n = await as(pool, { role: 'authenticated', uid: bride }, async (c) => (await c.query(`select stop_all_automations($1) n`, [wsA])).rows[0].n);
    expect(n).toBe(2);
    const r = await pool.query(`select workspace_id, status from jobs order by id`);
    expect(r.rows.map((x) => x.status)).toEqual(['cancelled', 'cancelled', 'queued']);
    expect((await pool.query(`select automations_stopped from wedding_workspaces where id=$1`, [wsA])).rows[0].automations_stopped).toBe(true);
  });
  it('CONTRIBUTOR cannot hit emergency stop', async () => {
    await expect(as(pool, { role: 'authenticated', uid: mom }, (c) => c.query(`select stop_all_automations($1)`, [wsA]))).rejects.toThrow(/forbidden/);
  });
});

describe('TEST 26: account deletion revokes access', () => {
  it('deleting the user removes membership and all access', async () => {
    await pool.query(`delete from auth.users where id=$1`, [viewer]);
    const m = await pool.query(`select 1 from workspace_members where user_id=$1`, [viewer]);
    expect(m.rowCount).toBe(0);
  });
  it('soft-deleted workspace becomes invisible to members', async () => {
    await pool.query(`update wedding_workspaces set deleted_at=now() where id=$1`, [wsB]);
    const r = await as(pool, { role: 'authenticated', uid: stranger }, (c) => c.query(`select count(*)::int n from guest_groups`));
    expect(r.rows[0].n).toBe(0);
  });
});

describe('schema invariants', () => {
  it('cannot store attendees above quota or counts on non-attending', async () => {
    await expect(pool.query(`update guest_groups set rsvp_status='attending', adults=9 where id=$1`, [gMom])).rejects.toThrow(/attendees_within_quota/);
    await expect(pool.query(`update guest_groups set rsvp_status='declined', adults=1 where id=$1`, [gMom])).rejects.toThrow(/counts_match_status/);
  });
  it('rejects non-E.164 phone storage', async () => {
    await expect(pool.query(`insert into guest_phone_numbers(workspace_id,group_id,raw,e164) values ($1,$2,'x','0501234567')`, [wsA, gMom])).rejects.toThrow(/check/);
  });
});
