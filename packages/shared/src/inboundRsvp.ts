/**
 * RSVP by replying inside WhatsApp / SMS (buttons or free Hebrew text).
 * Deterministic and conservative: anything not clearly understood becomes `unclear`,
 * which flags the household for manual handling instead of guessing.
 */
export interface ReplyButton { id: string; title: string }

export const RSVP_BUTTONS: ReplyButton[] = [
  { id: 'rsvp:yes', title: 'מגיעים 🎉' },
  { id: 'rsvp:no', title: 'לא נוכל להגיע' },
  { id: 'rsvp:maybe', title: 'עוד לא יודעים' },
];

/** WhatsApp quick replies allow at most 3 buttons; larger households answer with a number. */
export function countButtons(maxAttendees: number): ReplyButton[] {
  return Array.from({ length: Math.min(maxAttendees, 3) }, (_, i) => ({ id: `count:${i + 1}`, title: String(i + 1) }));
}

export type InboundDecision =
  | { kind: 'rsvp'; status: 'attending'; adults: number; children: number }
  | { kind: 'rsvp'; status: 'declined' | 'maybe' }
  | { kind: 'ask_count' }
  | { kind: 'over_quota'; requested: number }
  | { kind: 'children_not_allowed' }
  | { kind: 'unclear' };

export interface InboundContext { maxAttendees: number; allowChildren: boolean; awaitingCount: boolean }

const NUM_WORDS: Record<string, number> = {
  אחד: 1, אחת: 1, שניים: 2, שתיים: 2, שני: 2, שתי: 2, שנינו: 2, שלושה: 3, שלוש: 3, ארבעה: 4, ארבע: 4,
  חמישה: 5, חמש: 5, שישה: 6, שש: 6, שבעה: 7, שבע: 7, שמונה: 8, תשעה: 9, תשע: 9, עשרה: 10, עשר: 10,
};
const NUM = `(\\d{1,2}|${Object.keys(NUM_WORDS).join('|')})`;
const toNum = (s: string | undefined) => (s === undefined ? undefined : /^\d+$/.test(s) ? Number(s) : NUM_WORDS[s]);

function normalize(text: string): string {
  return text.normalize('NFKC').replace(/[֑-ׇ‎‏‪-‮]/g, '')
    .replace(/[^א-ת0-9a-zA-Z\s]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

function extractCount(t: string): { adults?: number; children?: number; vagueChildren?: boolean } {
  const out: { adults?: number; children?: number; vagueChildren?: boolean } = {};
  const kids = t.match(new RegExp(`${NUM} (?:ילדים|ילדות|קטנים)`));
  if (kids) out.children = toNum(kids[1]);
  else if (/(?:^| )ו?(?:ילד|ילדה|תינוק|תינוקת)(?: |$)/.test(t)) out.children = 1;
  else if (/(?:ילדים|ילדות)/.test(t)) out.vagueChildren = true; // "עם הילדים" — how many?
  const adults = t.match(new RegExp(`${NUM} (?:מבוגרים|מבוגרות|אנשים|איש|אורחים|נפשות)`));
  if (adults) out.adults = toNum(adults[1]);
  else if (/(?:^| )(לבד|רק אני|אני בלבד|יחיד|יחידה)(?: |$)/.test(t)) out.adults = 1;
  else if (/(זוג|שנינו|אני ואשתי|אני ובעלי|עם אשתי|עם בעלי|עם בן הזוג|עם בת הזוג|עם בן זוגי|עם בת זוגי|עם החבר|עם החברה|פלוס אחד|1\+)/.test(t)) out.adults = 2;
  else {
    // A lone number that is not the children count ("מגיעים 3", "3").
    const rest = kids ? t.replace(kids[0], ' ') : t;
    const m = rest.match(new RegExp(`(?:^| )${NUM}(?: |$)`));
    if (m) out.adults = toNum(m[1]);
  }
  return out;
}

export function decideInbound(input: { text?: string; buttonId?: string }, ctx: InboundContext): InboundDecision {
  const finish = (adults: number, children: number): InboundDecision => {
    const total = adults + children;
    if (!Number.isInteger(total) || adults < 0 || children < 0 || total < 1) return { kind: 'unclear' };
    if (children > 0 && !ctx.allowChildren) return { kind: 'children_not_allowed' };
    if (total > ctx.maxAttendees) return { kind: 'over_quota', requested: total };
    return { kind: 'rsvp', status: 'attending', adults, children };
  };
  const yes = (): InboundDecision => (ctx.maxAttendees === 1 ? finish(1, 0) : { kind: 'ask_count' });

  if (input.buttonId) {
    if (input.buttonId === 'rsvp:yes') return yes();
    if (input.buttonId === 'rsvp:no') return { kind: 'rsvp', status: 'declined' };
    if (input.buttonId === 'rsvp:maybe') return { kind: 'rsvp', status: 'maybe' };
    const m = /^count:(\d{1,2})$/.exec(input.buttonId);
    return m ? finish(Number(m[1]), 0) : { kind: 'unclear' };
  }

  const t = normalize(input.text ?? '');
  if (!t || t.length > 200) return { kind: 'unclear' };
  if (/(אולי|לא בטוח|לא בטוחה|לא יודע|לא יודעת|לא יודעים|מתלבט|עוד לא|נעדכן|אעדכן)/.test(t)) return { kind: 'rsvp', status: 'maybe' };
  if (/(לא נוכל|לא אוכל|לא מגיע|לא נגיע|לא אגיע|לא נבוא|לא נהיה|לא אהיה|לא יכול)/.test(t) || /^(לא|לא תודה|(לצערי|לצערנו)( לא)?)$/.test(t)) return { kind: 'rsvp', status: 'declined' };
  // Any other "לא …" ("לא הבנתי", "לא קיבלתי הזמנה") is not an answer; never read it as attending.
  if (/(?:^| )לא(?: |$)/.test(t)) return { kind: 'unclear' };

  const c = extractCount(t);
  const saysYes = /(?:^| )(כן|מגיע|מגיעה|מגיעים|מגיעות|נגיע|אגיע|נבוא|אבוא|בטח|ברור|בשמחה|מאשר|מאשרת|מאשרים|נהיה|אהיה)(?: |$)/.test(t);
  const hasCount = c.adults !== undefined || c.children !== undefined;
  if (c.vagueChildren && (saysYes || ctx.awaitingCount || hasCount)) return { kind: 'ask_count' };
  const explicit = c.adults !== undefined && /(מבוגרים|אנשים|זוג|שנינו|לבד|אשתי|בעלי)/.test(t); // "2 מבוגרים" is an answer even without "כן"
  if (hasCount && (saysYes || ctx.awaitingCount || explicit)) {
    // "ילד" with no adult count means the sender plus a child.
    return finish(c.adults ?? 1, c.children ?? 0);
  }
  if (saysYes) return yes();
  return { kind: 'unclear' };
}

/** Hebrew auto-reply for each outcome. Kept short: these are sent inside the guest's own conversation. */
export function inboundReplyText(d: InboundDecision | { kind: 'closed' }, ctx: { maxAttendees: number; coupleNames: string }): string {
  switch (d.kind) {
    case 'rsvp':
      if (d.status === 'attending') {
        const total = d.adults + d.children;
        return `תודה! רשמנו ${total === 1 ? 'משתתף אחד' : `${total} משתתפים`} 🎉\nמחכים לראותכם — ${ctx.coupleNames}\nלשינוי אפשר פשוט להשיב כאן.`;
      }
      if (d.status === 'declined') return `תודה שעדכנתם ❤️ נצטער שלא תהיו איתנו.\n${ctx.coupleNames}\nאם משהו ישתנה — אפשר להשיב כאן.`;
      return `אין בעיה, נחזור לשאול בהמשך 🙂\nכשתדעו — אפשר להשיב כאן "מגיעים" או "לא מגיעים".`;
    case 'ask_count':
      return ctx.maxAttendees <= 3 ? 'איזה כיף! כמה תגיעו?' : `איזה כיף! כמה תגיעו? אפשר להשיב במספר (עד ${ctx.maxAttendees}).`;
    case 'over_quota':
      return `ההזמנה היא עד ${ctx.maxAttendees} משתתפים. כמה תגיעו? (1–${ctx.maxAttendees})\nלבקשה מיוחדת כדאי לדבר ישירות עם בני הזוג.`;
    case 'children_not_allowed':
      return 'האירוע מיועד למבוגרים בלבד 🙏 כמה מבוגרים תגיעו?';
    case 'closed':
      return 'אישורי ההגעה לאירוע הזה כבר נסגרו. לשינויים כדאי לפנות ישירות לבני הזוג.';
    case 'unclear':
      return 'לא הצלחנו להבין 🙏 אפשר להשיב "מגיעים" ומספר משתתפים, או "לא מגיעים".\nהעברנו את ההודעה לבני הזוג.';
  }
}
