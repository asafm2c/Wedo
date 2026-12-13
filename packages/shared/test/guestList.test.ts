import { describe, it, expect } from 'vitest';
import { indexGuests, queryGuests, statusCounts, foldHebrew, type GuestRow } from '../src/index.js';

const g = (o: Partial<GuestRow> & { id: string; displayName: string }): GuestRow => ({
  phones: [], side: 'groom', maxAttendees: 2, adults: 0, children: 0, rsvpStatus: 'pending', invitationStatus: 'sent',
  needsManual: false, categoryIds: [], addedBy: ['u1'], respondedAt: null, contactAttempts: 0, version: 1, ...o,
});
const rows = [
  g({ id: '1', displayName: 'משפחת כהן', phones: ['+972555123456'], rsvpStatus: 'attending', adults: 2, children: 2, maxAttendees: 4, respondedAt: '2027-01-02', categoryIds: ['fam'] }),
  g({ id: '2', displayName: 'דנה לוי', phones: ['+972555111111'], side: 'bride', invitationStatus: 'not_sent', addedBy: ['u2'] }),
  g({ id: '3', displayName: 'אבי בן-חיים', phones: ['+972555112233'], invitationStatus: 'failed', needsManual: true, contactAttempts: 3 }),
  g({ id: '4', displayName: 'יוסי מזרחי', rsvpStatus: 'declined', respondedAt: '2027-01-05', categoryIds: ['work'] }),
  g({ id: '5', displayName: 'מיכל', rsvpStatus: 'maybe', side: 'shared', categoryIds: ['work', 'fam'] }),
];
const idx = indexGuests(rows);
const ids = (r: GuestRow[]) => r.map((x) => x.id);

describe('guest list query', () => {
  it('folds Hebrew: niqqud, final letters', () => expect(foldHebrew('מִשְׁפַּחַת כֹּהֵן')).toBe(foldHebrew('משפחת כהנ')));
  it('searches by name parts in any order, and by phone in local or intl form', () => {
    expect(ids(queryGuests(idx, { text: 'כהן משפחת' }))).toEqual(['1']);
    expect(ids(queryGuests(idx, { text: '055-512' }))).toEqual(['1']);
    expect(ids(queryGuests(idx, { text: '+9725551111' }))).toEqual(['2']);
    expect(ids(queryGuests(idx, { text: '12' }))).toEqual([]); // too short to be a phone, no name match
  });
  it('separates delivery status from RSVP status', () => {
    expect(ids(queryGuests(idx, { status: 'not_invited' }))).toEqual(['2']);
    expect(ids(queryGuests(idx, { status: 'failed' }))).toEqual(['3']);
    expect(ids(queryGuests(idx, { status: 'no_answer' })).sort()).toEqual(['3']); // invited (failed still counts as attempted) and pending
    expect(ids(queryGuests(idx, { status: 'needs_manual' }))).toEqual(['3']);
  });
  it('filters by side, category, added-by; combines filters', () => {
    expect(ids(queryGuests(idx, { side: 'bride' }))).toEqual(['2']);
    expect(ids(queryGuests(idx, { categoryId: 'work' })).sort()).toEqual(['4', '5']);
    expect(ids(queryGuests(idx, { categoryId: 'work', status: 'maybe' }))).toEqual(['5']);
    expect(ids(queryGuests(idx, { addedBy: 'u2' }))).toEqual(['2']);
  });
  it('sorts by recent answer / attendees / attempts', () => {
    expect(ids(queryGuests(idx, { sort: 'recent_answer' })).slice(0, 2)).toEqual(['4', '1']);
    expect(ids(queryGuests(idx, { sort: 'attendees' }))[0]).toBe('1');
    expect(ids(queryGuests(idx, { sort: 'attempts' }))[0]).toBe('3');
  });
  it('chip counts follow other filters', () => {
    expect(statusCounts(idx, {})).toMatchObject({ all: 5, attending: 1, declined: 1, maybe: 1, not_invited: 1, failed: 1 });
    expect(statusCounts(idx, { categoryId: 'work' })).toMatchObject({ all: 2, declined: 1, maybe: 1, attending: 0 });
  });
  it('TEST 24: 5,000 guests — index + 20 keystroke queries under 300ms', () => {
    const big = Array.from({ length: 5000 }, (_, i) => g({ id: String(i), displayName: `אורח ${i} משפחת ${['כהן', 'לוי', 'מזרחי'][i % 3]}`, phones: [`+972555${String(100000 + i)}`], rsvpStatus: (['pending', 'attending', 'declined', 'maybe'] as const)[i % 4] }));
    const t = performance.now();
    const bi = indexGuests(big);
    let n = 0;
    for (const q of 'משפחת לוי 05010042'.split('').map((_, k, a) => a.slice(0, k + 1).join(''))) n += queryGuests(bi, { text: q, status: 'all' }).length;
    expect(performance.now() - t).toBeLessThan(300);
    expect(n).toBeGreaterThan(0);
  });
});
