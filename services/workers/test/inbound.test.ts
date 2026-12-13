import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { DEFAULT_INVITE_TEMPLATE } from '@wedo/shared';
import { MockProvider, launchInviteCampaign, workerTick, handleWebhook, scheduleReminders, type Deps } from '../src/index.js';

// RSVP by replying inside WhatsApp/SMS, against the mock provider. Phones are in the synthetic +97255 5xxxxxx range.
let db: pg.Pool, wa: MockProvider, sms: MockProvider, deps: Deps;
let ws: string, ev: string, owner: string;
let seq = 0;
const P = { dana: '+972555200001', cohen: '+972555200002', solo: '+972555200003', shared: '+972555200004', opt: '+972555200005', loop: '+972555200006', sms: '+972555200007', late: '+972555200008' };
const g: Record<string, string> = {};

async function addGroup(name: string, phone: string, max = 3, channel: 'whatsapp' | 'sms' = 'whatsapp') {
  const id = (await db.query(`insert into guest_groups(workspace_id,event_id,display_name,side,max_attendees) values ($1,$2,$3,'bride',$4) returning id`, [ws, ev, name, max])).rows[0].id as string;
  await db.query(`insert into guest_phone_numbers(workspace_id,group_id,raw,e164) values ($1,$2,$3,$3)`, [ws, id, phone]);
  await db.query(`insert into communication_consents(workspace_id,group_id,channel,status,basis) values ($1,$2,$3,'granted','guest_opt_in_web')`, [ws, id, channel]);
  return id;
}
const run = async () => { for (let i = 0; i < 10; i++) if (!(await workerTick(deps, 'w1')).processed) return; };
async function inbound(p: MockProvider, from: string, msg: { text?: string; buttonId?: string; inReplyTo?: string }, id = `in-${++seq}`) {
  const body = JSON.stringify({ id, type: 'inbound', from, ...msg });
  const r = await handleWebhook(db, p, body, p.sign(body));
  await run();
  return r.result;
}
const row = async (id: string) => (await db.query(`select rsvp_status s, adults a, children c, needs_manual m, awaiting_count_until is not null w, contact_attempts n from guest_groups where id=$1`, [id])).rows[0];
const repliesTo = (p: MockProvider, phone: string) => p.sent.filter((m) => m.to === phone && !m.body.includes('rsvp.test'));
const inviteIdOf = (p: MockProvider, phone: string, n = 0) => p.sent.filter((m) => m.to === phone && m.body.includes('rsvp.test'))[n]!.id;

beforeAll(async () => {
  // @ts-ignore
  const { resetDb } = await import('../../../packages/database/scripts/reset-local.mjs');
  db = new pg.Pool({ connectionString: await resetDb('wedo_inbound_test'), max: 6 });
  owner = (await db.query(`insert into auth.users(phone) values ('+972555200099') returning id`)).rows[0].id;
  ws = (await db.query(`insert into wedding_workspaces(name, created_by) values ('t',$1) returning id`, [owner])).rows[0].id;
  await db.query(`insert into workspace_members(workspace_id,user_id,role) values ($1,$2,'OWNER')`, [ws, owner]);
  ev = (await db.query(`insert into events(workspace_id,title,bride_name,groom_name,starts_at,venue_name) values ($1,'x','נועה','אור', now() + interval '30 days','גן הוורדים') returning id`, [ws])).rows[0].id;
  g.dana = await addGroup('דנה', P.dana, 4);
  g.cohen = await addGroup('משפחת כהן', P.cohen, 3);
  g.solo = await addGroup('יואב', P.solo, 1);
  g.s1 = await addGroup('סבתא', P.shared, 2);
  g.s2 = await addGroup('דוד משה', P.shared, 2);
  g.opt = await addGroup('רון', P.opt, 2);
  g.loop = await addGroup('עסק עם מענה אוטומטי', P.loop, 2);
  g.late = await addGroup('מאחרת', P.late, 2);
  g.sms = await addGroup('גיל', P.sms, 2, 'sms');
  wa = new MockProvider('mock-wa', 'whatsapp'); sms = new MockProvider('mock-sms', 'sms');
  deps = { db, providers: { whatsapp: wa, sms }, rsvpBaseUrl: 'https://rsvp.test' };
  await launchInviteCampaign(deps, { eventId: ev, channel: 'whatsapp', template: DEFAULT_INVITE_TEMPLATE, approvedBy: owner, costCapAgorot: 100000 });
  await launchInviteCampaign(deps, { eventId: ev, channel: 'sms', template: DEFAULT_INVITE_TEMPLATE, approvedBy: owner, costCapAgorot: 100000 });
  await run();
});
afterAll(async () => db?.end());
beforeEach(() => { deps = { db, providers: { whatsapp: wa, sms }, rsvpBaseUrl: 'https://rsvp.test' }; });

describe('RSVP by reply (mock WhatsApp/SMS)', () => {
  it('WhatsApp invitations carry the 3 answer buttons; SMS has none', () => {
    const inv = wa.sent.find((m) => m.to === P.dana)!;
    expect(inv.buttons?.map((b) => b.id)).toEqual(['rsvp:yes', 'rsvp:no', 'rsvp:maybe']);
    expect(sms.sent.find((m) => m.to === P.sms)!.buttons).toBeUndefined();
  });

  it('"מגיעים" button → asked how many (with number buttons) → "3" → recorded as 3', async () => {
    await scheduleReminders(deps, ev); // there may be queued reminders; an answer must cancel them
    expect(await inbound(wa, P.dana, { buttonId: 'rsvp:yes', inReplyTo: inviteIdOf(wa, P.dana) })).toBe('ask_count');
    expect(await row(g.dana!)).toMatchObject({ s: 'pending', w: true });
    const q = repliesTo(wa, P.dana).at(-1)!;
    expect(q.body).toContain('כמה תגיעו');
    expect(q.buttons?.map((b) => b.id)).toEqual(['count:1', 'count:2', 'count:3']);

    expect(await inbound(wa, P.dana, { text: '3' })).toBe('rsvp_attending');
    expect(await row(g.dana!)).toMatchObject({ s: 'attending', a: 3, c: 0, w: false, m: false });
    expect(repliesTo(wa, P.dana).at(-1)!.body).toContain('3 משתתפים');
    const h = (await db.query(`select via, adults from rsvp_history where group_id=$1`, [g.dana])).rows;
    expect(h).toEqual([{ via: 'whatsapp_reply', adults: 3 }]);
    expect((await db.query(`select count(*)::int n from jobs where status='queued' and kind='send_reminder' and payload->>'group_id'=$1`, [g.dana])).rows[0].n).toBe(0);
  });

  it('answering is not a "contact attempt" (only the invitation counted)', async () => {
    expect((await row(g.dana!)).n).toBe(1);
  });

  it('free text with adults and children in one message', async () => {
    expect(await inbound(wa, P.cohen, { text: 'מגיעים! 2 מבוגרים וילד 🎉' })).toBe('rsvp_attending');
    expect(await row(g.cohen!)).toMatchObject({ s: 'attending', a: 2, c: 1 });
  });

  it('guest can change the answer later by replying again', async () => {
    expect(await inbound(wa, P.cohen, { text: 'לצערנו לא נוכל להגיע' })).toBe('rsvp_declined');
    expect(await row(g.cohen!)).toMatchObject({ s: 'declined', a: 0, c: 0 });
    expect((await db.query(`select count(*)::int n from rsvp_history where group_id=$1`, [g.cohen])).rows[0].n).toBe(2);
  });

  it('more than the invitation allows → nothing written, asked again', async () => {
    expect(await inbound(wa, P.late, { text: 'מגיעים 5' })).toBe('over_quota');
    expect(await row(g.late!)).toMatchObject({ s: 'pending', a: 0, w: true });
    expect(repliesTo(wa, P.late).at(-1)!.body).toContain('עד 2');
  });

  it('single-seat invitation: "כן" is enough', async () => {
    expect(await inbound(wa, P.solo, { text: 'כן!' })).toBe('rsvp_attending');
    expect(await row(g.solo!)).toMatchObject({ s: 'attending', a: 1 });
  });

  it('unclear text → flagged for the couple, RSVP untouched', async () => {
    expect(await inbound(sms, P.sms, { text: 'מה הכתובת של האולם?' })).toBe('unclear');
    expect(await row(g.sms!)).toMatchObject({ s: 'pending', m: true });
    expect(repliesTo(sms, P.sms).at(-1)!.body).toContain('לא הצלחנו להבין');
  });

  it('SMS reply works and is recorded as sms_reply; clears the manual flag', async () => {
    expect(await inbound(sms, P.sms, { text: 'מגיעים 2' })).toBe('rsvp_attending');
    expect(await row(g.sms!)).toMatchObject({ s: 'attending', a: 2, m: false });
    expect((await db.query(`select via from rsvp_history where group_id=$1`, [g.sms])).rows[0].via).toBe('sms_reply');
  });

  it('same webhook delivered twice → applied once, one reply', async () => {
    const before = repliesTo(wa, P.solo).length;
    expect(await inbound(wa, P.solo, { text: 'לא מגיע' }, 'dup-1')).toBe('rsvp_declined');
    expect(await inbound(wa, P.solo, { text: 'לא מגיע' }, 'dup-1')).toBe('duplicate');
    expect(repliesTo(wa, P.solo).length).toBe(before + 1);
    expect((await db.query(`select count(*)::int n from rsvp_history where group_id=$1`, [g.solo])).rows[0].n).toBe(2);
  });

  it('TEST 21: one phone on two households — no context → nobody is guessed; with context → the right one', async () => {
    expect(await inbound(wa, P.shared, { text: 'מגיעים 2' })).toBe('ambiguous');
    expect(await row(g.s1!)).toMatchObject({ s: 'pending', m: true });
    expect(await row(g.s2!)).toMatchObject({ s: 'pending', m: true });
    expect(repliesTo(wa, P.shared).length).toBe(0);
    const second = (await db.query(`select provider_message_id id from messages where group_id=$1 and kind='invite'`, [g.s2])).rows[0].id;
    expect(await inbound(wa, P.shared, { buttonId: 'rsvp:no', inReplyTo: second })).toBe('rsvp_declined');
    expect((await row(g.s2!)).s).toBe('declined');
    expect((await row(g.s1!)).s).toBe('pending');
  });

  it('a number we never messaged is ignored silently', async () => {
    const before = wa.sent.length;
    expect(await inbound(wa, '+972555299999', { text: 'מגיעים 2' })).toBe('unknown_sender');
    expect(wa.sent.length).toBe(before);
  });

  it('bad signature is rejected before anything is read', async () => {
    const body = JSON.stringify({ id: 'forged', type: 'inbound', from: P.late, text: 'מגיעים 2' });
    expect((await handleWebhook(db, wa, body, 'a'.repeat(64))).status).toBe(401);
    expect((await row(g.late!)).s).toBe('pending');
  });

  it('opted-out guest: the answer is recorded but we send nothing back', async () => {
    expect(await inbound(wa, P.opt, { text: 'הסר' })).toBe('opted_out');
    const before = wa.sent.length;
    expect(await inbound(wa, P.opt, { text: 'מגיעים 2' })).toBe('rsvp_attending');
    expect((await row(g.opt!)).s).toBe('attending');
    expect(wa.sent.length).toBe(before);
  });

  it('auto-responder ping-pong is capped', async () => {
    for (let i = 0; i < 10; i++) await inbound(wa, P.loop, { text: 'תודה על פנייתך, נחזור אליך בהקדם' });
    expect(repliesTo(wa, P.loop).length).toBe(6);
  });

  it('emergency stop blocks replies too (the answer is still saved)', async () => {
    await db.query(`update system_controls set messaging_stopped = true`);
    const before = wa.sent.length;
    expect(await inbound(wa, P.late, { text: '2' })).toBe('rsvp_attending'); // still inside the "כמה תגיעו?" window
    expect(wa.sent.length).toBe(before);
    await db.query(`update system_controls set messaging_stopped = false`);
    expect(await row(g.late!)).toMatchObject({ s: 'attending', a: 2 });
  });

  it('after RSVP closing time nothing changes and the guest is told', async () => {
    await db.query(`update events set rsvp_closes_at = now() - interval '1 hour' where id=$1`, [ev]);
    expect(await inbound(wa, P.dana, { text: 'לא נגיע' })).toBe('closed');
    expect((await row(g.dana!)).s).toBe('attending');
    expect(repliesTo(wa, P.dana).at(-1)!.body).toContain('נסגרו');
    await db.query(`update events set rsvp_closes_at = null where id=$1`, [ev]);
  });

  it('the app role cannot call the worker-only functions', async () => {
    const c = await db.connect();
    try {
      await c.query(`set role authenticated`);
      await expect(c.query(`select rsvp_submit_inbound($1,'attending',1,0,'whatsapp_reply')`, [g.late])).rejects.toThrow(/permission denied/);
      await expect(c.query(`select inbound_flag($1,'manual')`, [g.late])).rejects.toThrow(/permission denied/);
    } finally { await c.query(`reset role`); c.release(); }
  });
});
