import { z } from 'zod';

export const RsvpStatus = z.enum(['pending', 'attending', 'declined', 'maybe']);
export type RsvpStatus = z.infer<typeof RsvpStatus>;

export const RsvpSubmission = z
  .object({
    status: RsvpStatus.exclude(['pending']),
    adults: z.number().int().min(0).max(50).default(0),
    children: z.number().int().min(0).max(50).default(0),
    dietary: z.string().trim().max(300).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type RsvpSubmission = z.infer<typeof RsvpSubmission>;

export interface RsvpContext {
  maxAttendees: number;
  allowChildren: boolean;
  /** ISO instant; default = event start. */
  closesAt: string;
  tokenRevoked: boolean;
  tokenExpiresAt?: string | null;
  eventCancelled: boolean;
}

export type RsvpCheck = { ok: true; value: RsvpSubmission & { total: number } } | { ok: false; code: string; message: string };

export function validateRsvp(input: unknown, ctx: RsvpContext, now = new Date()): RsvpCheck {
  if (ctx.eventCancelled) return { ok: false, code: 'event_cancelled', message: 'האירוע בוטל' };
  if (ctx.tokenRevoked) return { ok: false, code: 'token_revoked', message: 'הקישור אינו פעיל' };
  if (ctx.tokenExpiresAt && now >= new Date(ctx.tokenExpiresAt)) return { ok: false, code: 'token_expired', message: 'תוקף הקישור פג' };
  if (now >= new Date(ctx.closesAt)) return { ok: false, code: 'closed', message: 'אישור ההגעה נסגר' };
  const parsed = RsvpSubmission.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid', message: 'נתונים לא תקינים' };
  const v = parsed.data;
  if (v.status !== 'attending') return { ok: true, value: { ...v, adults: 0, children: 0, total: 0 } };
  if (!ctx.allowChildren && v.children > 0) return { ok: false, code: 'children_not_allowed', message: 'האירוע ללא ילדים' };
  const total = v.adults + v.children;
  if (total < 1) return { ok: false, code: 'zero_attendees', message: 'יש לבחור לפחות משתתף אחד' };
  if (total > ctx.maxAttendees) return { ok: false, code: 'over_quota', message: `ניתן לאשר עד ${ctx.maxAttendees} משתתפים` };
  return { ok: true, value: { ...v, total } };
}
