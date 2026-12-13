import { isOptOutText, decideInbound, inboundReplyText, countButtons, type InboundDecision } from '@wedo/shared';
import type { Db } from './db.js';
import type { MessagingProvider } from './providers/types.js';

export type ProviderEvent =
  | { id: string; type: 'status'; providerMessageId: string; status: 'delivered' | 'failed' | 'read' }
  /** `buttonId` when the guest tapped a quick reply; `inReplyTo` = provider id of the message they answered (WhatsApp context). */
  | { id: string; type: 'inbound'; from: string; text?: string; buttonId?: string; inReplyTo?: string };

/** Auto-replies per household per day. A normal conversation needs 2–3; the cap stops ping-pong with auto-responders. */
const MAX_REPLIES_PER_DAY = 6;

/**
 * Handle a provider webhook. Order: verify signature → dedupe on (provider, event id) → apply.
 * Returns an HTTP-ish status code.
 */
export async function handleWebhook(db: Db, provider: MessagingProvider, rawBody: string, signature: string | undefined): Promise<{ status: number; result: string }> {
  if (!provider.verifyWebhook(rawBody, signature)) return { status: 401, result: 'bad_signature' };
  let ev: ProviderEvent;
  try { ev = JSON.parse(rawBody); } catch { return { status: 400, result: 'bad_json' }; }
  const fresh = await db.query(`insert into webhook_events(provider, external_id) values ($1,$2) on conflict do nothing`, [provider.name, ev.id]);
  if (!fresh.rowCount) return { status: 200, result: 'duplicate' };
  if (ev.type === 'status') {
    const r = await db.query(
      `update messages set status=$3::delivery_status, updated_at=now() where provider=$1 and provider_message_id=$2
         and not (status = 'read' or (status='delivered' and $3 = 'failed')) returning group_id, kind`,
      [provider.name, ev.providerMessageId, ev.status]);
    if (r.rows[0]?.kind === 'invite') await db.query(`update guest_groups set invitation_status = $2::delivery_status where id=$1`, [r.rows[0].group_id, ev.status]);
    return { status: 200, result: 'status_applied' };
  }
  if (ev.type === 'inbound' && ev.text && isOptOutText(ev.text)) {
    // Opt-out applies in every workspace that messaged this number via this provider.
    const ws = await db.query(`select distinct workspace_id from messages where to_e164=$1 and provider=$2`, [ev.from, provider.name]);
    for (const w of ws.rows) {
      await db.query(`insert into opt_outs(workspace_id, e164, channel) values ($1,$2,null) on conflict do nothing`, [w.workspace_id, ev.from]);
      await db.query(`update jobs set status='cancelled' where workspace_id=$1 and status='queued' and kind in ('send_reminder','ai_call')
                        and (payload->>'group_id')::uuid in (select group_id from guest_phone_numbers where workspace_id=$1 and e164=$2)`, [w.workspace_id, ev.from]);
      await db.query(`insert into audit_logs(workspace_id, actor_kind, action, target_type) values ($1,'guest','optout.received','phone')`, [w.workspace_id]);
    }
    return { status: 200, result: 'opted_out' };
  }
  if (ev.type === 'inbound') return { status: 200, result: await handleInboundRsvp(db, provider, ev) };
  return { status: 200, result: 'ignored' };
}

/**
 * A guest answered inside the conversation. Find the one household this number was messaged about,
 * decide (shared, deterministic), write through rsvp_submit_inbound, and queue a short reply.
 * The reply is a normal `messages` row + job, so the kill switch, opt-outs and exactly-once sending all apply.
 */
async function handleInboundRsvp(db: Db, provider: MessagingProvider, ev: Extract<ProviderEvent, { type: 'inbound' }>): Promise<string> {
  const base = `select distinct m.group_id from messages m join guest_groups g on g.id = m.group_id join events e on e.id = g.event_id
                 where m.to_e164 = $1 and m.provider = $2 and g.deleted_at is null and e.status = 'active' and m.created_at > now() - interval '60 days'`;
  let cands = ev.inReplyTo ? (await db.query(`${base} and m.provider_message_id = $3`, [ev.from, provider.name, ev.inReplyTo])).rows : [];
  if (!cands.length) cands = (await db.query(base, [ev.from, provider.name])).rows;
  if (!cands.length) return 'unknown_sender'; // never messaged by us: do nothing, reply nothing
  if (cands.length > 1) {
    // Same phone on several households/weddings and no message context: do not guess whose answer this is.
    for (const c of cands) await db.query(`select inbound_flag($1,'manual')`, [c.group_id]);
    return 'ambiguous';
  }
  const g = (await db.query(
    `select g.id, g.workspace_id, g.max_attendees, g.awaiting_count_until > now() as awaiting, e.allow_children, e.bride_name, e.groom_name
       from guest_groups g join events e on e.id = g.event_id where g.id = $1`, [cands[0].group_id])).rows[0];
  const ctx = { maxAttendees: g.max_attendees as number, allowChildren: g.allow_children as boolean, awaitingCount: !!g.awaiting };
  let decision: InboundDecision | { kind: 'closed' } = decideInbound({ text: ev.text, buttonId: ev.buttonId }, ctx);
  let result: string = decision.kind;

  if (decision.kind === 'rsvp') {
    const adults = decision.status === 'attending' ? decision.adults : 0, children = decision.status === 'attending' ? decision.children : 0;
    const r = (await db.query(`select rsvp_submit_inbound($1,$2,$3,$4,$5) r`, [g.id, decision.status, adults, children, provider.channel === 'whatsapp' ? 'whatsapp_reply' : 'sms_reply'])).rows[0].r;
    if (r.ok) result = `rsvp_${decision.status}`;
    else if (r.code === 'closed') { decision = { kind: 'closed' }; result = 'closed'; }
    else { await db.query(`select inbound_flag($1,'manual')`, [g.id]); return `rejected_${r.code}`; }
  } else if (decision.kind === 'unclear') {
    await db.query(`select inbound_flag($1,'manual')`, [g.id]);
  } else {
    await db.query(`select inbound_flag($1,'awaiting_count')`, [g.id]); // ask_count / over_quota / children_not_allowed all end with "כמה תגיעו?"
  }

  const recent = (await db.query(`select count(*)::int n from messages where group_id=$1 and kind='reply' and created_at > now() - interval '24 hours'`, [g.id])).rows[0].n;
  if (recent >= MAX_REPLIES_PER_DAY) return `${result}_no_reply`;
  const body = inboundReplyText(decision, { maxAttendees: ctx.maxAttendees, coupleNames: `${g.bride_name} ו${g.groom_name}` });
  const buttons = decision.kind === 'ask_count' || decision.kind === 'over_quota' ? JSON.stringify(countButtons(ctx.maxAttendees)) : null;
  const key = `reply:${provider.name}:${ev.id}`;
  const m = await db.query(
    `insert into messages(workspace_id,group_id,kind,channel,to_e164,body,idempotency_key,buttons) values ($1,$2,'reply',$3,$4,$5,$6,$7)
     on conflict (idempotency_key) do nothing returning id`, [g.workspace_id, g.id, provider.channel, ev.from, body, key, buttons]);
  if (m.rows[0]) await db.query(`insert into jobs(workspace_id, kind, payload, dedupe_key) values ($1,'send_message',$2,$3) on conflict (dedupe_key) do nothing`,
    [g.workspace_id, { message_id: m.rows[0].id, group_id: g.id }, `send:${key}`]);
  return result;
}
