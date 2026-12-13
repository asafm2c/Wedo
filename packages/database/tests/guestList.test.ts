import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';
import { setup, as, mkUser } from './helpers';

let pool: pg.Pool;
let owner: string, mom: string, viewer: string, other: string;
let ws: string, ev: string, wsB: string, evB: string;
let gOwner: string, gMom: string, gB: string, catFam: string, catB: string;

const add = (uid: string, wsId: string, evId: string, name: string) =>
  as(pool, { role: 'authenticated', uid }, async (c) => (await c.query(`select add_guest_group($1,$2,$3,'groom',3,'manual',$4) id`, [wsId, evId, name, JSON.stringify([{ raw: 'x', e164: '+972555' + String(Math.floor(1e5 + Math.random() * 8e5)) }])])).rows[0].id as string);
const asU = <T,>(uid: string, f: (c: pg.PoolClient) => Promise<T>) => as(pool, { role: 'authenticated', uid }, f);
const ver = async (id: string) => (await pool.query(`select version from guest_groups where id=$1`, [id])).rows[0].version;

beforeAll(async () => {
  pool = await setup('wedo_guestlist_test');
  [owner, mom, viewer, other] = await Promise.all(['+972555000011', '+972555000012', '+972555000013', '+972555000014'].map((p) => mkUser(pool, p)));
  ws = await asU(owner, async (c) => (await c.query(`select create_workspace('t') id`)).rows[0].id);
  ev = (await pool.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at) values ($1,'x','a','b', now()+interval '30 days') returning id`, [ws])).rows[0].id;
  await pool.query(`insert into workspace_members(workspace_id,user_id,role) values ($1,$2,'CONTRIBUTOR'),($1,$3,'VIEWER')`, [ws, mom, viewer]);
  wsB = await asU(other, async (c) => (await c.query(`select create_workspace('b') id`)).rows[0].id);
  evB = (await pool.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at) values ($1,'x','a','b', now()+interval '30 days') returning id`, [wsB])).rows[0].id;
  gOwner = await add(owner, ws, ev, 'משפחת כהן');
  gMom = await add(mom, ws, ev, 'דודה רחל');
  gB = await add(other, wsB, evB, 'זר');
  catFam = (await pool.query(`select id from guest_categories where workspace_id=$1 and name='משפחה של החתן'`, [ws])).rows[0].id;
  catB = (await pool.query(`select id from guest_categories where workspace_id=$1 limit 1`, [wsB])).rows[0].id;
});
afterAll(async () => pool?.end());

describe('guest_list_v', () => {
  it('returns phones, categories and added_by, under RLS', async () => {
    const r = await asU(owner, (c) => c.query(`select * from guest_list_v order by display_name`));
    expect(r.rows.map((x) => x.display_name)).toEqual(['דודה רחל', 'משפחת כהן']);
    expect(r.rows[1].phones[0]).toMatch(/^\+972555/);
    expect(r.rows[1].added_by).toEqual([owner]);
    const m = await asU(mom, (c) => c.query(`select display_name from guest_list_v`));
    expect(m.rows.map((x) => x.display_name)).toEqual(['דודה רחל']);
    const o = await asU(other, (c) => c.query(`select count(*)::int n from guest_list_v where workspace_id=$1`, [ws]));
    expect(o.rows[0].n).toBe(0);
  });
});

describe('manual RSVP', () => {
  it('records history with actor, enforces quota and version', async () => {
    const v = await ver(gOwner);
    const nv = await asU(owner, async (c) => (await c.query(`select set_rsvp_manual($1,'attending',2,1,$2) v`, [gOwner, v])).rows[0].v);
    expect(nv).toBe(v + 1);
    const h = (await pool.query(`select via, actor, adults, children from rsvp_history where group_id=$1`, [gOwner])).rows[0];
    expect(h).toEqual({ via: 'manual', actor: owner, adults: 2, children: 1 });
    await expect(asU(owner, (c) => c.query(`select set_rsvp_manual($1,'attending',4,0,$2)`, [gOwner, nv]))).rejects.toThrow(/over_quota/);
    await expect(asU(owner, (c) => c.query(`select set_rsvp_manual($1,'declined',0,0,$2)`, [gOwner, v]))).rejects.toThrow(/version_conflict/);
  });
  it('reverting to pending clears responded_at; answered cancels reminders', async () => {
    await pool.query(`insert into jobs(workspace_id, kind, payload) values ($1,'send_reminder',$2)`, [ws, { group_id: gMom }]);
    await asU(mom, async (c) => c.query(`select set_rsvp_manual($1,'declined',0,0,$2)`, [gMom, await ver(gMom)]));
    expect((await pool.query(`select status from jobs`)).rows[0].status).toBe('cancelled');
    await asU(mom, async (c) => c.query(`select set_rsvp_manual($1,'pending',0,0,$2)`, [gMom, await ver(gMom)]));
    expect((await pool.query(`select responded_at from guest_groups where id=$1`, [gMom])).rows[0].responded_at).toBeNull();
  });
  it('CONTRIBUTOR cannot change a guest she did not add; VIEWER cannot change anything; no cross-tenant', async () => {
    await expect(asU(mom, async (c) => c.query(`select set_rsvp_manual($1,'declined',0,0,$2)`, [gOwner, await ver(gOwner)]))).rejects.toThrow(/forbidden/);
    await expect(asU(viewer, async (c) => c.query(`select set_rsvp_manual($1,'declined',0,0,$2)`, [gOwner, await ver(gOwner)]))).rejects.toThrow(/forbidden/);
    await expect(asU(owner, async (c) => c.query(`select set_rsvp_manual($1,'declined',0,0,$2)`, [gB, await ver(gB)]))).rejects.toThrow(/forbidden/);
  });
});

describe('bulk category', () => {
  it('adds/removes on many guests and shows in the view', async () => {
    const n = await asU(owner, async (c) => (await c.query(`select set_group_category($1,$2,true) n`, [[gOwner, gMom], catFam])).rows[0].n);
    expect(n).toBe(2);
    const r = await asU(owner, (c) => c.query(`select category_ids from guest_list_v where id=$1`, [gOwner]));
    expect(r.rows[0].category_ids).toEqual([catFam]);
    await asU(owner, (c) => c.query(`select set_group_category($1,$2,false)`, [[gMom], catFam]));
    expect((await pool.query(`select count(*)::int n from guest_category_links where group_id=$1`, [gMom])).rows[0].n).toBe(0);
  });
  it('one forbidden guest fails the whole batch (contributor), foreign category or guest rejected', async () => {
    await expect(asU(mom, (c) => c.query(`select set_group_category($1,$2,true)`, [[gMom, gOwner], catFam]))).rejects.toThrow(/forbidden/);
    expect((await pool.query(`select count(*)::int n from guest_category_links where group_id=$1`, [gMom])).rows[0].n).toBe(0);
    await expect(asU(owner, (c) => c.query(`select set_group_category($1,$2,true)`, [[gOwner], catB]))).rejects.toThrow(/forbidden/);
    await expect(asU(owner, (c) => c.query(`select set_group_category($1,$2,true)`, [[gB], catFam]))).rejects.toThrow(/forbidden/);
  });
});

describe('remove guests', () => {
  it('soft-deletes, hides from view, revokes RSVP links, cancels jobs; cross-tenant rejected', async () => {
    const token = randomBytes(32).toString('base64url');
    await pool.query(`insert into rsvp_tokens(workspace_id, group_id, token_hash) values ($1,$2,$3)`, [ws, gMom, createHash('sha256').update(token).digest('hex')]);
    await pool.query(`insert into jobs(workspace_id, kind, payload) values ($1,'send_reminder',$2)`, [ws, { group_id: gMom }]);
    await expect(asU(owner, (c) => c.query(`select remove_guests($1)`, [[gMom, gB]]))).rejects.toThrow(/forbidden/);
    expect(await asU(owner, async (c) => (await c.query(`select remove_guests($1) n`, [[gMom]])).rows[0].n)).toBe(1);
    expect((await asU(owner, (c) => c.query(`select count(*)::int n from guest_list_v`))).rows[0].n).toBe(1);
    const r = await as(pool, { role: 'anon' }, async (c) => (await c.query(`select rsvp_submit($1,'attending',1,0) r`, [token])).rows[0].r);
    expect(r.ok).toBe(false);
    expect((await pool.query(`select status from jobs where payload->>'group_id'=$1 order by id desc limit 1`, [gMom])).rows[0].status).toBe('cancelled');
  });
});
