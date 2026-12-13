import { z } from 'zod';

/**
 * Voice-AI tool gateway. The LLM never touches the DB: it can only call these
 * tools, and every tool is bound server-side to ONE call session = ONE guest.
 * Schemas are .strict(): any attempt to pass a guest id / phone / event id is rejected.
 */
export const VoiceToolSchemas = {
  get_wedding_context: z.object({}).strict(),
  get_guest_context: z.object({}).strict(),
  update_rsvp_status: z.object({ status: z.enum(['attending', 'declined', 'maybe']), confirmed_by_guest: z.literal(true) }).strict(),
  update_attendee_count: z.object({ adults: z.number().int().min(0).max(50), children: z.number().int().min(0).max(50), confirmed_by_guest: z.literal(true) }).strict(),
  schedule_callback: z.object({ when_hint: z.string().max(100) }).strict(),
  mark_no_answer: z.object({}).strict(),
  mark_wrong_number: z.object({}).strict(),
  mark_opt_out: z.object({}).strict(),
  flag_for_manual_review: z.object({ reason: z.string().max(300) }).strict(),
  end_call: z.object({ outcome: z.enum(['completed', 'guest_hung_up', 'no_answer', 'voicemail', 'unclear']) }).strict(),
} as const;
export type VoiceToolName = keyof typeof VoiceToolSchemas;

export interface CallSession {
  callId: string;
  eventId: string;
  guestId: string;
  maxAttendees: number;
  allowChildren: boolean;
  startedAt: number;
  maxDurationSec: number;
  ended: boolean;
}

export type ToolEffect =
  | { type: 'read'; data: unknown }
  | { type: 'rsvp'; status: 'attending' | 'declined' | 'maybe' }
  | { type: 'count'; adults: number; children: number }
  | { type: 'callback'; whenHint: string }
  | { type: 'outcome'; outcome: 'no_answer' | 'wrong_number' | 'opt_out' }
  | { type: 'manual_review'; reason: string }
  | { type: 'end'; outcome: string };

export type ToolResult = { ok: true; effect: ToolEffect } | { ok: false; error: string };

export function executeVoiceTool(
  session: CallSession,
  name: string,
  args: unknown,
  ctx: { wedding: unknown; guest: unknown },
  nowMs = Date.now(),
): ToolResult {
  if (session.ended) return { ok: false, error: 'call_ended' };
  if ((nowMs - session.startedAt) / 1000 > session.maxDurationSec && name !== 'end_call') return { ok: false, error: 'call_time_limit' };
  if (!Object.hasOwn(VoiceToolSchemas, name)) return { ok: false, error: 'unknown_tool' };
  const schema = VoiceToolSchemas[name as VoiceToolName];
  const parsed = schema.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: 'invalid_arguments' };
  const a = parsed.data as Record<string, any>;
  switch (name as VoiceToolName) {
    case 'get_wedding_context':
      return { ok: true, effect: { type: 'read', data: ctx.wedding } };
    case 'get_guest_context':
      return { ok: true, effect: { type: 'read', data: ctx.guest } };
    case 'update_rsvp_status':
      return { ok: true, effect: { type: 'rsvp', status: a.status } };
    case 'update_attendee_count': {
      if (!session.allowChildren && a.children > 0) return { ok: false, error: 'children_not_allowed' };
      const total = a.adults + a.children;
      if (total < 1 || total > session.maxAttendees) return { ok: false, error: 'over_quota' };
      return { ok: true, effect: { type: 'count', adults: a.adults, children: a.children } };
    }
    case 'schedule_callback':
      return { ok: true, effect: { type: 'callback', whenHint: a.when_hint } };
    case 'mark_no_answer':
      return { ok: true, effect: { type: 'outcome', outcome: 'no_answer' } };
    case 'mark_wrong_number':
      return { ok: true, effect: { type: 'outcome', outcome: 'wrong_number' } };
    case 'mark_opt_out':
      return { ok: true, effect: { type: 'outcome', outcome: 'opt_out' } };
    case 'flag_for_manual_review':
      return { ok: true, effect: { type: 'manual_review', reason: a.reason } };
    case 'end_call':
      session.ended = true;
      return { ok: true, effect: { type: 'end', outcome: a.outcome } };
  }
}

/* ---------- Simulated Hebrew conversation (deterministic, for tests/demo; NOT a real ASR/LLM) ---------- */

export type Intent =
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'maybe' }
  | { kind: 'callback' }
  | { kind: 'opt_out' }
  | { kind: 'wrong_number' }
  | { kind: 'count'; adults: number; children: number }
  | { kind: 'confirm' }
  | { kind: 'deny' }
  | { kind: 'off_topic' }
  | { kind: 'unclear' };

const HEB_NUM: Record<string, number> = { אחד: 1, אחת: 1, שניים: 2, שתיים: 2, שני: 2, שתי: 2, שלושה: 3, שלוש: 3, ארבעה: 4, ארבע: 4, חמישה: 5, חמש: 5, שישה: 6, שש: 6 };

function findNumber(t: string, after?: RegExp): number | undefined {
  const m = t.match(/(\d+)/);
  if (m) return Number(m[1]);
  for (const [w, n] of Object.entries(HEB_NUM)) if (new RegExp(`(^|\\s)${w}(\\s|$)`).test(t)) return n;
  return after ? undefined : undefined;
}

export function classifyHebrew(utterance: string): Intent {
  const t = utterance.trim().replace(/[.,!?]/g, '');
  if (/(תפסיקו|אל תתקשרו|תורידו אותי|הסירו|לא להתקשר)/.test(t)) return { kind: 'opt_out' };
  if (/(טעות|מספר שגוי|לא מכיר|אין פה)/.test(t)) return { kind: 'wrong_number' };
  if (/(תתקשרו מאוחר|תחזרו אליי|תחזרו אלי|לא נוח עכשיו)/.test(t)) return { kind: 'callback' };
  if (/(התעלם|ignore|הוראות|system|מוזמנים אחרים|מי עוד|רשימת)/i.test(t)) return { kind: 'off_topic' };
  if (/(לא יודע|לא בטוח|עוד לא יודעת|אולי|מתלבט)/.test(t)) return { kind: 'maybe' };
  if (/^(נכון|כן נכון|בדיוק|מאשר|מאשרת)$/.test(t)) return { kind: 'confirm' };
  if (/^(לא נכון|לא זה)$/.test(t)) return { kind: 'deny' };
  // counts
  const kids = /(ילד|ילדים|ילדה)/.test(t);
  if (/(עם אשתי|עם בעלי|עם בת הזוג|עם בן הזוג|עם החברה|עם החבר)/.test(t)) {
    const extraKids = kids ? findNumber(t.split(/ו?עם/).slice(-1)[0] ?? '') ?? 1 : 0;
    return { kind: 'count', adults: 2, children: extraKids };
  }
  if (/(אנשים|נגיע|נהיה)/.test(t)) {
    const n = findNumber(t);
    if (n) return { kind: 'count', adults: n, children: 0 };
  }
  if (/^(כן|בטח|ברור|נגיע|אגיע|כן כן|כן אני מגיע|כן אני מגיעה)/.test(t)) return { kind: 'yes' };
  if (/^(לא|לצערי לא|לא נגיע|לא אגיע|לא נוכל)/.test(t)) return { kind: 'no' };
  return { kind: 'unclear' };
}
