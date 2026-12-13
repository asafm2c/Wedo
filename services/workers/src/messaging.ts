import { DateTime } from 'luxon';
import { checkEligibility, decideNextReminder, renderTemplate, RSVP_BUTTONS, DEFAULT_REMINDER_SETTINGS, type Channel, type ReminderSettings, maskPhone } from '@wedo/shared';
import { generateRsvpToken } from '@wedo/shared/server';
import type { Db } from './db.js';
import type { MessagingProvider } from './providers/types.js';

export interface Deps {
  db: Db;
  providers: Partial<Record<Channel, MessagingProvider>>;
  rsvpBaseUrl: string;
  now?: () => Date;
  log?: (msg: string, meta?: Record<string, unknown>) => void;
}

const nowOf = (d: Deps) => (d.now ? d.now() : new Date());

/** Issue (or rotate) a token for a group. Returns the RAW token — only ever placed inside the guest's own message. */
export async function issueToken(db: Db, workspaceId: string, groupId: string): Promise<string> {
  const { token, hash } = generateRsvpToken();
  await db.query(`update rsvp_tokens set revoked_at = now() where group_id = $1 and revoked_at is null`, [groupId]);
  await db.query(`insert into rsvp_tokens(workspace_id, group_id, token_hash) values ($1,$2,$3)`, [workspaceId, groupId, hash]);
  return token;
}

async function loadEligibility(db: Db, workspaceId: string, groupId: string, channel: Channel) {
  const r = await db.query(
    `select p.e164,
            exists(select 1 from opt_outs o where o.workspace_id = $1 and o.e164 = p.e164 and (o.channel is null or o.channel = $3)) as opted_out,
            coalesce((select json_agg(json_build_object('channel', c.channel, 'status', c.status)) from communication_consents c where c.group_id = $2), '[]') as consents
       from guest_phone_numbers p where p.group_id = $2 and p.is_primary order by p.created_at limit 1`,
    [workspaceId, groupId, channel],
  );
  const row = r.rows[0];
  if (!row) return { e164: null as string | null, eligibility: { eligible: false as const, reason: 'no_phone' } };
  return { e164: row.e164 as string, eligibility: checkEligibility({ channel, phoneValid: true, globalOptOut: row.opted_out, consents: row.consents }) };
}

export interface CampaignPreview {
  recipients: number;
  ineligible: { groupId: string; reason: string }[];
  sharedNumbers: number;
  estimatedCostAgorot: number;
  sample: string;
}

/** Pre-send summary shown to the owner before explicit approval (Phase 9). */
export async function previewInviteCampaign(d: Deps, eventId: string, channel: Channel, template: string): Promise<CampaignPreview> {
  const ev = (await d.db.query(`select * from events where id=$1`, [eventId])).rows[0];
  const groups = (await d.db.query(`select id, display_name from guest_groups where event_id=$1 and deleted_at is null and invitation_status in ('not_sent','failed')`, [eventId])).rows;
  const ineligible: CampaignPreview['ineligible'] = [];
  const phones = new Map<string, number>();
  let cost = 0;
  let sample = '';
  for (const g of groups) {
    const { e164, eligibility } = await loadEligibility(d.db, ev.workspace_id, g.id, channel);
    if (!eligibility.eligible) { ineligible.push({ groupId: g.id, reason: eligibility.reason }); continue; }
    phones.set(e164!, (phones.get(e164!) ?? 0) + 1);
    const body = renderTemplate(template, vars(ev, g.display_name, `${d.rsvpBaseUrl}/r/XXXXXXXX`));
    sample ||= body;
    cost += d.providers[channel]?.estimateCostAgorot(body) ?? 0;
  }
  return { recipients: groups.length - ineligible.length, ineligible, sharedNumbers: [...phones.values()].filter((n) => n > 1).length, estimatedCostAgorot: cost, sample };
}

function vars(ev: any, guestName: string, link: string) {
  const dt = DateTime.fromJSDate(ev.starts_at, { zone: ev.timezone }).setLocale('he');
  return { guest_name: guestName, bride_name: ev.bride_name, groom_name: ev.groom_name, wedding_date: dt.toFormat('d בMMMM yyyy'), venue_name: ev.venue_name ?? '', personal_rsvp_link: link };
}

/**
 * Owner approved → create campaign, one message row per eligible group (idempotency key per group+campaign),
 * one queued job per message. Nothing is sent from here; the worker sends.
 */
export async function launchInviteCampaign(d: Deps, args: { eventId: string; channel: Channel; template: string; approvedBy: string; costCapAgorot: number }) {
  const pv = await previewInviteCampaign(d, args.eventId, args.channel, args.template);
  if (pv.estimatedCostAgorot > args.costCapAgorot) throw new Error('cost_cap_exceeded');
  const ev = (await d.db.query(`select * from events where id=$1`, [args.eventId])).rows[0];
  const camp = (await d.db.query(
    `insert into message_campaigns(workspace_id,event_id,kind,channel,template_body,approved_by,recipient_count,estimated_cost_agorot,cost_cap_agorot,status)
     values ($1,$2,'invite',$3,$4,$5,$6,$7,$8,'running') returning id`,
    [ev.workspace_id, ev.id, args.channel, args.template, args.approvedBy, pv.recipients, pv.estimatedCostAgorot, args.costCapAgorot],
  )).rows[0].id;
  const groups = (await d.db.query(`select id, display_name from guest_groups where event_id=$1 and deleted_at is null and invitation_status in ('not_sent','failed')`, [ev.id])).rows;
  let queued = 0;
  for (const g of groups) {
    const { e164, eligibility } = await loadEligibility(d.db, ev.workspace_id, g.id, args.channel);
    if (!eligibility.eligible || !e164) continue;
    const token = await issueToken(d.db, ev.workspace_id, g.id);
    const body = renderTemplate(args.template, vars(ev, g.display_name, `${d.rsvpBaseUrl}/r/${token}`));
    const key = `invite:${g.id}:${camp}`;
    const m = await d.db.query(
      `insert into messages(workspace_id,group_id,campaign_id,kind,channel,to_e164,body,idempotency_key,buttons) values ($1,$2,$3,'invite',$4,$5,$6,$7,$8)
       on conflict (idempotency_key) do nothing returning id`,
      [ev.workspace_id, g.id, camp, args.channel, e164, body, key, buttonsFor(args.channel)],
    );
    if (!m.rows[0]) continue;
    await d.db.query(`insert into jobs(workspace_id, kind, payload, dedupe_key) values ($1,'send_message',$2,$3) on conflict (dedupe_key) do nothing`,
      [ev.workspace_id, { message_id: m.rows[0].id, group_id: g.id }, `send:${key}`]);
    await d.db.query(`update guest_groups set invitation_status='queued' where id=$1`, [g.id]);
    queued++;
  }
  await d.db.query(`insert into audit_logs(workspace_id, actor, action, target_type, target_id, meta) values ($1,$2,'campaign.launch','campaign',$3,$4)`,
    [ev.workspace_id, args.approvedBy, camp, { recipients: queued, channel: args.channel }]);
  return { campaignId: camp as string, queued };
}

/** Scan pending guests and enqueue the next reminder (dedupe key per reminder number → never double-scheduled). */
export async function scheduleReminders(d: Deps, eventId: string, settings: ReminderSettings = DEFAULT_REMINDER_SETTINGS) {
  const now = DateTime.fromJSDate(nowOf(d));
  const ev = (await d.db.query(`select e.*, w.automations_stopped from events e join wedding_workspaces w on w.id=e.workspace_id where e.id=$1`, [eventId])).rows[0];
  const ctrl = (await d.db.query(`select messaging_stopped from system_controls`)).rows[0];
  const groups = (await d.db.query(`select * from guest_groups where event_id=$1 and deleted_at is null and rsvp_status in ('pending','maybe')`, [eventId])).rows;
  let scheduled = 0;
  for (const g of groups) {
    const decision = decideNextReminder(
      { rsvpStatus: g.rsvp_status, invitationSentAt: g.invitation_sent_at?.toISOString() ?? null, lastContactAt: g.last_contact_at?.toISOString() ?? null,
        remindersSent: g.reminders_sent, optedOut: false, remindersPaused: g.reminders_paused, maybeFollowUpAt: g.maybe_follow_up_at?.toISOString() ?? null },
      { startsAt: ev.starts_at.toISOString(), status: ev.status, automationsStopped: ev.automations_stopped || ctrl.messaging_stopped },
      { ...settings, timezone: ev.timezone }, now,
    );
    if (!decision.send) continue;
    const n = g.reminders_sent + 1;
    const r = await d.db.query(`insert into jobs(workspace_id, kind, payload, dedupe_key, run_at) values ($1,'send_reminder',$2,$3,$4) on conflict (dedupe_key) do nothing`,
      [ev.workspace_id, { group_id: g.id, event_id: ev.id, n }, `reminder:${g.id}:${n}`, decision.at.toJSDate()]);
    scheduled += r.rowCount ?? 0;
  }
  return scheduled;
}

/** Guests can answer by tapping a button on WhatsApp; SMS has no buttons (they reply with text or use the link). */
const buttonsFor = (channel: Channel) => (channel === 'whatsapp' ? JSON.stringify(RSVP_BUTTONS) : null);

const BACKOFF_SEC = [30, 120, 600, 1800, 3600];

export class PermanentError extends Error {}

/** Process one claimed job. Throws for retryable failures (caller reschedules / dead-letters). */
export async function processJob(d: Deps, job: { id: number; kind: string; payload: any; attempts: number; max_attempts: number }) {
  if (job.kind === 'send_message') return sendMessageJob(d, job.payload.message_id);
  if (job.kind === 'send_reminder') return sendReminderJob(d, job.payload, job.id);
  throw new PermanentError(`unknown_job_kind:${job.kind}`);
}

async function killSwitchOn(d: Deps, workspaceId: string) {
  const r = await d.db.query(`select w.automations_stopped or s.messaging_stopped as stopped from wedding_workspaces w, system_controls s where w.id=$1`, [workspaceId]);
  return r.rows[0]?.stopped ?? true;
}

async function sendMessageJob(d: Deps, messageId: string) {
  const m = (await d.db.query(`select * from messages where id=$1`, [messageId])).rows[0];
  if (!m) throw new PermanentError('message_missing');
  if (m.status !== 'queued') return 'already_processed'; // idempotent on replay (TEST 11)
  if (await killSwitchOn(d, m.workspace_id)) { await d.db.query(`update messages set status='failed', error='automations_stopped' where id=$1`, [m.id]); return 'stopped'; }
  // Re-check eligibility right before sending (consent/opt-out may have changed since campaign launch).
  // A reply answers a message the guest just sent us (provider service window), so it needs no prior opt-in — but an opt-out still blocks it.
  const eligibility = m.kind === 'reply'
    ? ((await d.db.query(`select 1 from opt_outs where workspace_id=$1 and e164=$2 and (channel is null or channel=$3)`, [m.workspace_id, m.to_e164, m.channel])).rowCount
        ? { eligible: false as const, reason: 'opted_out' } : { eligible: true as const })
    : (await loadEligibility(d.db, m.workspace_id, m.group_id, m.channel)).eligibility;
  if (!eligibility.eligible) { await d.db.query(`update messages set status='failed', error=$2 where id=$1`, [m.id, eligibility.reason]); return 'ineligible'; }
  if (m.kind === 'reminder') {
    const g = (await d.db.query(`select rsvp_status from guest_groups where id=$1`, [m.group_id])).rows[0];
    if (g.rsvp_status === 'attending' || g.rsvp_status === 'declined') { await d.db.query(`update messages set status='failed', error='answered_before_send' where id=$1`, [m.id]); return 'answered'; }
  }
  const provider = d.providers[m.channel as Channel];
  if (!provider) throw new PermanentError('no_provider');
  const res = await provider.send({ to: m.to_e164, body: m.body, idempotencyKey: m.idempotency_key, ...(m.buttons ? { buttons: m.buttons } : {}) });
  const attempt = (await d.db.query(`select count(*)::int n from message_attempts where message_id=$1`, [m.id])).rows[0].n + 1;
  await d.db.query(`insert into message_attempts(message_id, attempt, outcome, error) values ($1,$2,$3,$4)`, [m.id, attempt, res.ok ? 'sent' : 'error', res.ok ? null : res.error]);
  if (!res.ok) {
    if (res.retryable) throw new Error(res.error);
    await d.db.query(`update messages set status='failed', error=$2, updated_at=now() where id=$1`, [m.id, res.error]);
    await d.db.query(`update guest_groups set invitation_status = case when $2='invite' then 'failed'::delivery_status else invitation_status end, needs_manual = true where id=$1`, [m.group_id, m.kind]);
    return 'failed';
  }
  await d.db.query(`update messages set status='sent', provider=$2, provider_message_id=$3, cost_agorot=$4, updated_at=now() where id=$1`, [m.id, provider.name, res.providerMessageId, res.costAgorot]);
  if (m.kind === 'reply') return 'sent'; // answering the guest is not a contact attempt and must not delay reminders
  await d.db.query(
    `update guest_groups set last_contact_at = now(), contact_attempts = contact_attempts + 1,
       invitation_status = case when $2 = 'invite' then 'sent'::delivery_status else invitation_status end,
       invitation_sent_at = case when $2 = 'invite' then coalesce(invitation_sent_at, now()) else invitation_sent_at end,
       reminders_sent = reminders_sent + case when $2 = 'reminder' then 1 else 0 end
     where id = $1`, [m.group_id, m.kind]);
  d.log?.('message.sent', { to: maskPhone(m.to_e164), kind: m.kind });
  return 'sent';
}

async function sendReminderJob(d: Deps, p: { group_id: string; event_id: string; n: number }, jobId: number) {
  // TOCTOU guard: re-read state inside the job (TEST 10 — guest confirmed a second before).
  const g = (await d.db.query(`select g.*, e.workspace_id ws from guest_groups g join events e on e.id=g.event_id where g.id=$1`, [p.group_id])).rows[0];
  if (!g || g.rsvp_status === 'attending' || g.rsvp_status === 'declined' || g.deleted_at) return 'answered';
  if (g.reminders_sent >= p.n) return 'already_sent';
  const ev = (await d.db.query(`select * from events where id=$1`, [p.event_id])).rows[0];
  if (ev.status !== 'active') return 'event_inactive';
  const channel: Channel = ev.settings?.reminder_channel ?? 'sms';
  const { e164, eligibility } = await loadEligibility(d.db, g.ws, g.id, channel);
  if (!eligibility.eligible || !e164) return 'ineligible';
  const template = ev.settings?.reminder_template ?? (await import('@wedo/shared')).DEFAULT_REMINDER_TEMPLATE;
  const token = await issueToken(d.db, g.ws, g.id);
  const body = renderTemplate(template, vars(ev, g.display_name, `${d.rsvpBaseUrl}/r/${token}`));
  const key = `reminder:${g.id}:${p.n}`;
  const m = await d.db.query(
    `insert into messages(workspace_id,group_id,kind,channel,to_e164,body,idempotency_key,buttons) values ($1,$2,'reminder',$3,$4,$5,$6,$7)
     on conflict (idempotency_key) do update set idempotency_key = excluded.idempotency_key returning id`,
    [g.ws, g.id, channel, e164, body, key, buttonsFor(channel)]);
  return sendMessageJob(d, m.rows[0].id);
}

/** Run one worker tick: claim → process → ack/retry/dead-letter. */
export async function workerTick(d: Deps, workerId: string, limit = 20): Promise<{ processed: number; results: string[] }> {
  const jobs = (await d.db.query(`select * from claim_jobs($1,$2,60)`, [workerId, limit])).rows;
  const results: string[] = [];
  for (const job of jobs) {
    try {
      const r = await processJob(d, job);
      results.push(String(r));
      await d.db.query(`update jobs set status='done', locked_by=null, locked_until=null, updated_at=now() where id=$1`, [job.id]);
    } catch (e: any) {
      const permanent = e instanceof PermanentError || job.attempts >= job.max_attempts;
      results.push(permanent ? 'dead' : 'retry');
      await d.db.query(
        `update jobs set status=$2, run_at = now() + make_interval(secs => $3), last_error=$4, locked_by=null, locked_until=null, updated_at=now() where id=$1`,
        [job.id, permanent ? 'dead' : 'queued', BACKOFF_SEC[Math.min(job.attempts - 1, BACKOFF_SEC.length - 1)], String(e.message).slice(0, 200)]);
    }
  }
  return { processed: jobs.length, results };
}
