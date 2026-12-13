/** Guest-list view model: pure search / filter / sort / counts, shared by mobile and (later) web. */
export type RsvpStatusV = 'pending' | 'attending' | 'declined' | 'maybe';
export type DeliveryStatusV = 'not_sent' | 'queued' | 'sent' | 'delivered' | 'failed' | 'read';
export type SideV = 'groom' | 'bride' | 'shared';

export interface GuestRow {
  id: string;
  displayName: string;
  phones: string[]; // E.164
  side: SideV;
  maxAttendees: number;
  adults: number;
  children: number;
  rsvpStatus: RsvpStatusV;
  invitationStatus: DeliveryStatusV;
  needsManual: boolean;
  categoryIds: string[];
  addedBy: string[]; // user ids
  respondedAt: string | null;
  contactAttempts: number;
  version: number;
}

/** UI status filter. Delivery and RSVP are separate axes (Phase 6); these chips combine them the way couples think. */
export type StatusFilter = 'all' | 'not_invited' | 'failed' | 'no_answer' | 'attending' | 'declined' | 'maybe' | 'needs_manual';

export interface GuestQuery {
  text?: string;
  status?: StatusFilter;
  side?: SideV | 'all';
  categoryId?: string | 'all';
  addedBy?: string | 'all';
  sort?: 'name' | 'recent_answer' | 'attendees' | 'attempts';
}

export function matchesStatus(g: GuestRow, s: StatusFilter): boolean {
  switch (s) {
    case 'all': return true;
    case 'not_invited': return g.invitationStatus === 'not_sent';
    case 'failed': return g.invitationStatus === 'failed';
    case 'no_answer': return g.invitationStatus !== 'not_sent' && g.rsvpStatus === 'pending';
    case 'needs_manual': return g.needsManual;
    default: return g.rsvpStatus === s;
  }
}

const NIQQUD = /[֑-ׇ]/g;
/** Hebrew-friendly fold: strip niqqud, final letters → regular, lowercase, collapse spaces/quotes. */
export function foldHebrew(s: string): string {
  return s.replace(NIQQUD, '').replace(/[ךםןףץ]/g, (c) => ({ ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' })[c]!)
    .replace(/["'׳״]/g, '').toLocaleLowerCase('he').replace(/\s+/g, ' ').trim();
}

/** Digits typed by a user ("0501", "501234", "+97250") matched against stored E.164. */
function phoneMatches(phones: string[], q: string): boolean {
  let d = q.replace(/\D/g, '');
  if (d.length < 3) return false;
  if (d.startsWith('0')) d = d.slice(1); // local 05x → 5x inside +9725x
  return phones.some((p) => p.replace(/\D/g, '').includes(d));
}

export interface IndexedGuest { g: GuestRow; folded: string }
export function indexGuests(rows: GuestRow[]): IndexedGuest[] {
  return rows.map((g) => ({ g, folded: foldHebrew(g.displayName) }));
}

export function queryGuests(idx: IndexedGuest[], q: GuestQuery): GuestRow[] {
  const text = q.text?.trim() ? foldHebrew(q.text) : '';
  const terms = text ? text.split(' ') : [];
  const out: GuestRow[] = [];
  for (const { g, folded } of idx) {
    if (q.status && !matchesStatus(g, q.status)) continue;
    if (q.side && q.side !== 'all' && g.side !== q.side) continue;
    if (q.categoryId && q.categoryId !== 'all' && !g.categoryIds.includes(q.categoryId)) continue;
    if (q.addedBy && q.addedBy !== 'all' && !g.addedBy.includes(q.addedBy)) continue;
    if (terms.length && !(terms.every((t) => folded.includes(t)) || phoneMatches(g.phones, q.text!))) continue;
    out.push(g);
  }
  const collator = new Intl.Collator('he');
  const by = q.sort ?? 'name';
  out.sort((a, b) =>
    by === 'recent_answer' ? (b.respondedAt ?? '').localeCompare(a.respondedAt ?? '') || collator.compare(a.displayName, b.displayName)
    : by === 'attendees' ? b.adults + b.children - (a.adults + a.children) || collator.compare(a.displayName, b.displayName)
    : by === 'attempts' ? b.contactAttempts - a.contactAttempts || collator.compare(a.displayName, b.displayName)
    : collator.compare(a.displayName, b.displayName));
  return out;
}

/** Chip counts for the current non-status filters, so chips show what you'd get. */
export function statusCounts(idx: IndexedGuest[], q: Omit<GuestQuery, 'status'>): Record<StatusFilter, number> {
  const base = queryGuests(idx, { ...q, status: 'all' });
  const keys: StatusFilter[] = ['all', 'not_invited', 'failed', 'no_answer', 'attending', 'declined', 'maybe', 'needs_manual'];
  return Object.fromEntries(keys.map((k) => [k, base.filter((g) => matchesStatus(g, k)).length])) as Record<StatusFilter, number>;
}

export const STATUS_LABELS: Record<StatusFilter, string> = {
  all: 'הכל', not_invited: 'טרם נשלחה הזמנה', failed: 'ההודעה נכשלה', no_answer: 'טרם ענו',
  attending: 'מאשרים', declined: 'לא מגיעים', maybe: 'מתלבטים', needs_manual: 'נדרש טיפול',
};
