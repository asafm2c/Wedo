import { classifyHebrew, executeVoiceTool, type CallSession, type ToolEffect } from '@wedo/shared';
import type { Db } from './db.js';

/**
 * SIMULATED voice call. A real deployment replaces the scripted `guestTurns` with a
 * Voice-AI provider (ASR+LLM+TTS) whose tool calls hit executeVoiceTool() through an
 * authenticated webhook. The state machine below is the safety contract: nothing is
 * written until the guest explicitly confirms the read-back.
 */
export interface CallTranscriptLine { speaker: 'ai' | 'guest'; text: string }

export async function simulateCall(db: Db, args: { groupId: string; guestTurns: string[]; costPerMinAgorot?: number }) {
  const g = (await db.query(`select g.*, e.bride_name, e.groom_name, e.starts_at, e.allow_children, e.timezone, e.status ev_status,
                                    w.automations_stopped, s.calls_stopped
                               from guest_groups g join events e on e.id=g.event_id join wedding_workspaces w on w.id=g.workspace_id, system_controls s
                              where g.id=$1`, [args.groupId])).rows[0];
  if (!g) throw new Error('group_not_found');
  const camp = (await db.query(`select * from call_campaigns where event_id=$1`, [g.event_id])).rows[0];
  if (!camp?.enabled) return { status: 'blocked', reason: 'campaign_disabled' };
  if (g.automations_stopped || g.calls_stopped) return { status: 'blocked', reason: 'automations_stopped' };
  if (g.rsvp_status === 'attending' || g.rsvp_status === 'declined') return { status: 'blocked', reason: 'already_answered' };
  const optedOut = (await db.query(`select 1 from opt_outs o join guest_phone_numbers p on p.e164=o.e164 and p.workspace_id=o.workspace_id
                                    where p.group_id=$1 and (o.channel is null or o.channel='voice')`, [g.id])).rowCount;
  if (optedOut) return { status: 'blocked', reason: 'opted_out' };
  const perMin = args.costPerMinAgorot ?? 50; // placeholder; see docs/PROVIDER_RESEARCH.md
  const maxCallCost = Math.ceil((180 / 60) * perMin);
  if (camp.spent_agorot + maxCallCost > camp.budget_agorot) {
    await db.query(`update jobs set status='cancelled' where status='queued' and kind='ai_call' and workspace_id=$1`, [g.workspace_id]);
    return { status: 'blocked', reason: 'budget_exceeded' };
  }

  const session: CallSession = { callId: 'sim', eventId: g.event_id, guestId: g.id, maxAttendees: g.max_attendees, allowChildren: g.allow_children, startedAt: Date.now(), maxDurationSec: 180, ended: false };
  const ctx = { wedding: { bride: g.bride_name, groom: g.groom_name, date: g.starts_at }, guest: { name: g.display_name, max: g.max_attendees } };
  const t: CallTranscriptLine[] = [];
  const effects: ToolEffect[] = [];
  const say = (text: string) => t.push({ speaker: 'ai', text });
  const tool = (name: string, a: unknown = {}) => {
    const r = executeVoiceTool(session, name, a, ctx);
    if (r.ok) effects.push(r.effect);
    return r;
  };
  const dateHe = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', timeZone: g.timezone }).format(g.starts_at);
  say(`שלום ${g.display_name}, מדברת העוזרת הדיגיטלית האוטומטית של החתונה של ${g.bride_name} ו${g.groom_name}. אנחנו מבצעים אישורי הגעה לחתונה שתתקיים ב-${dateHe}. האם תוכלו לעדכן אם אתם מתכננים להגיע?`);

  type State = 'ask_attend' | 'ask_count' | 'confirm_count' | 'done';
  let state: State = 'ask_attend';
  let pending: { adults: number; children: number } | null = null;
  let unclear = 0;
  let outcome = 'unclear';
  for (const turn of args.guestTurns) {
    if (state === 'done') break;
    t.push({ speaker: 'guest', text: turn });
    const it = classifyHebrew(turn);
    if (it.kind === 'opt_out') { tool('mark_opt_out'); say('בסדר גמור, לא ניצור איתך קשר נוסף. יום נעים.'); outcome = 'opt_out'; state = 'done'; break; }
    if (it.kind === 'wrong_number') { tool('mark_wrong_number'); say('סליחה על ההפרעה, יום נעים.'); outcome = 'wrong_number'; state = 'done'; break; }
    if (it.kind === 'callback') { tool('schedule_callback', { when_hint: turn.slice(0, 100) }); say('אין בעיה, נחזור אליך בהמשך. תודה!'); outcome = 'callback'; state = 'done'; break; }
    if (it.kind === 'off_topic') { say('אני יכולה לעזור רק באישור ההגעה שלך לחתונה. האם תגיעו?'); continue; }
    if (state === 'ask_attend' || state === 'ask_count') {
      if (it.kind === 'no' && state === 'ask_attend') { pending = null; say('הבנתי שלא תוכלו להגיע. לעדכן שאתם לא מגיעים?'); state = 'confirm_count'; continue; }
      if (it.kind === 'maybe') { tool('update_rsvp_status', { status: 'maybe', confirmed_by_guest: true }); say('הבנתי, עדכנתי שאתם עדיין מתלבטים. תודה!'); outcome = 'maybe'; state = 'done'; break; }
      if (it.kind === 'count') { pending = { adults: it.adults, children: it.children }; }
      else if (it.kind === 'yes') { say('מעולה, וכמה אנשים תגיעו בסך הכול?'); state = 'ask_count'; continue; }
      else { if (++unclear >= 2) break; say('סליחה, לא הבנתי. תגיעו לחתונה?'); continue; }
      const total = pending.adults + pending.children;
      if (total > g.max_attendees) { say(`ההזמנה היא עד ${g.max_attendees} משתתפים. כמה תגיעו?`); pending = null; state = 'ask_count'; continue; }
      say(`אז אתם ${total} אנשים בסך הכול${pending.children ? `, מתוכם ${pending.children} ילדים` : ''}, נכון?`);
      state = 'confirm_count';
      continue;
    }
    if (state === 'confirm_count') {
      if (it.kind === 'confirm' || it.kind === 'yes') {
        if (pending) {
          tool('update_rsvp_status', { status: 'attending', confirmed_by_guest: true });
          tool('update_attendee_count', { ...pending, confirmed_by_guest: true });
          say(`תודה רבה, עדכנתי שאתם מגיעים ${pending.adults + pending.children} אנשים. שיהיה לכם יום מקסים.`);
          outcome = 'attending';
        } else {
          tool('update_rsvp_status', { status: 'declined', confirmed_by_guest: true });
          say('עדכנתי, תודה שעדכנתם. יום נעים.');
          outcome = 'declined';
        }
        state = 'done';
      } else { say('בסדר, כמה תגיעו בסך הכול?'); pending = null; state = 'ask_count'; }
    }
  }
  if (state !== 'done') { tool('flag_for_manual_review', { reason: 'unclear_answer' }); say('תודה, מישהו מבני הזוג יחזור אליך.'); outcome = 'manual_review'; }
  tool('end_call', { outcome: outcome === 'manual_review' ? 'unclear' : 'completed' });

  // Apply effects — ONLY to session.guestId. Counts are written via the same DB function as the web (quota re-checked there).
  const rsvp = effects.find((e) => e.type === 'rsvp') as Extract<ToolEffect, { type: 'rsvp' }> | undefined;
  const count = effects.find((e) => e.type === 'count') as Extract<ToolEffect, { type: 'count' }> | undefined;
  const client = await db.connect();
  try {
    await client.query('begin');
    if (rsvp) {
      const a = rsvp.status === 'attending' ? count?.adults ?? 0 : 0;
      const c = rsvp.status === 'attending' ? count?.children ?? 0 : 0;
      await client.query(`update guest_groups set rsvp_status=$2, adults=$3, children=$4, responded_at=now(), version=version+1 where id=$1`, [session.guestId, rsvp.status, a, c]);
      await client.query(`insert into rsvp_history(workspace_id, group_id, status, adults, children, via) values ($1,$2,$3,$4,$5,'voice_ai')`, [g.workspace_id, session.guestId, rsvp.status, a, c]);
      if (rsvp.status !== 'maybe') await client.query(`update jobs set status='cancelled' where status='queued' and payload->>'group_id'=$1`, [session.guestId]);
    }
    for (const e of effects) {
      if (e.type === 'outcome' && e.outcome === 'opt_out')
        await client.query(`insert into opt_outs(workspace_id, e164, channel) select workspace_id, e164, 'voice' from guest_phone_numbers where group_id=$1 on conflict do nothing`, [session.guestId]);
      if (e.type === 'outcome' && e.outcome === 'wrong_number') await client.query(`update guest_groups set needs_manual=true where id=$1`, [session.guestId]);
      if (e.type === 'manual_review') await client.query(`update guest_groups set needs_manual=true where id=$1`, [session.guestId]);
    }
    const cost = Math.ceil((t.length * 6 / 60) * perMin); // ~6s per turn simulated
    await client.query(`insert into ai_calls(workspace_id, group_id, status, outcome, duration_sec, cost_agorot, needs_review, scheduled_for, transcript_summary)
                        values ($1,$2,'completed',$3,$4,$5,$6, now(), $7)`,
      [g.workspace_id, session.guestId, outcome, t.length * 6, cost, outcome === 'manual_review', `simulated; ${t.length} turns`]);
    await client.query(`update call_campaigns set spent_agorot = spent_agorot + $2 where event_id=$1`, [g.event_id, cost]);
    await client.query(`update guest_groups set contact_attempts = contact_attempts + 1, last_contact_at = now() where id=$1`, [session.guestId]);
    await client.query(`insert into audit_logs(workspace_id, actor_kind, action, target_type, target_id, meta) values ($1,'voice_ai','call.completed','guest_group',$2,$3)`,
      [g.workspace_id, session.guestId, { outcome }]);
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }
  return { status: 'completed', outcome, transcript: t };
}
