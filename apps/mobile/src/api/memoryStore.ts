import type { GuestRow, RsvpStatusV } from '@wedo/shared';
import type { ImportApi, PhoneMatch, CommitResult } from './types';
import { VersionConflictError, type Category, type GuestApi } from './guests';

/**
 * One in-memory backend for the web preview (until Supabase, TASKS F-04): imports land in the same list
 * the guest screen shows. Synthetic data only. Mirrors the server rules that matter for the UI:
 * quota, optimistic versions, idempotent import sessions.
 */
const CATS: Category[] = [
  { id: 'c1', name: 'משפחה של החתן', color: '#8C6F3E' }, { id: 'c2', name: 'משפחה של הכלה', color: '#A2463B' },
  { id: 'c3', name: 'חברים של החתן', color: '#5E7A8C' }, { id: 'c4', name: 'חברות של הכלה', color: '#B86B8F' },
  { id: 'c5', name: 'חברים מהצבא', color: '#6F7A4E' }, { id: 'c6', name: 'חברים מהעבודה', color: '#7A6A9A' },
  { id: 'c7', name: 'חברים משותפים', color: '#8A9A7B' },
];
const FIRST = ['נועם', 'יעל', 'איתי', 'מאיה', 'עומר', 'שירה', 'דניאל', 'תמר', 'אורי', 'רוני', 'אלון', 'הילה', 'גיל', 'ליאור', 'עדי', 'יונתן', 'נטע', 'אביב', 'שני', 'רועי'];
const LAST = ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'אברהם', 'פרידמן', 'דהן', 'אזולאי', 'שפירא', 'גולן', 'ברק', 'רוזן', 'חדד', 'סגל'];
export const ME = 'me', PARTNER = 'partner';

function seedGuests(n: number, partnerExisting: { e164: string; name: string }[]): GuestRow[] {
  let s = 7;
  const r = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const rows: GuestRow[] = partnerExisting.map((p, i) => ({
    id: `p${i}`, displayName: p.name, phones: [p.e164], side: 'groom', maxAttendees: 2, adults: 0, children: 0, rsvpStatus: 'pending',
    invitationStatus: 'not_sent', needsManual: false, categoryIds: ['c1'], addedBy: [PARTNER], respondedAt: null, contactAttempts: 0, version: 1,
  }));
  for (let i = 0; i < n; i++) {
    const family = r() < 0.45, max = family ? 2 + Math.floor(r() * 3) : r() < 0.6 ? 2 : 1;
    const side = (['groom', 'bride', 'bride', 'groom', 'shared'] as const)[i % 5];
    const sent = r() < 0.9;
    const x = r();
    const st: RsvpStatusV = !sent ? 'pending' : x < 0.5 ? 'attending' : x < 0.62 ? 'declined' : x < 0.7 ? 'maybe' : 'pending';
    const adults = st === 'attending' ? Math.min(max, family ? 2 : max) : 0;
    const children = st === 'attending' && family ? Math.min(max - adults, Math.floor(r() * 3)) : 0;
    const failed = sent && r() < 0.04;
    rows.push({
      id: `g${i}`, displayName: family ? `משפחת ${pick(LAST)}` : `${pick(FIRST)} ${pick(LAST)}`, phones: [`+97255${String(5200000 + i)}`],
      side, maxAttendees: max, adults, children, rsvpStatus: failed ? 'pending' : st,
      invitationStatus: !sent ? 'not_sent' : failed ? 'failed' : r() < 0.7 ? 'read' : 'delivered',
      needsManual: failed || (st === 'pending' && r() < 0.05), categoryIds: [CATS[Math.floor(r() * CATS.length)]!.id],
      addedBy: [side === 'groom' ? PARTNER : ME], respondedAt: st !== 'pending' && !failed ? new Date(Date.now() - r() * 12 * 864e5).toISOString() : null,
      contactAttempts: sent ? 1 + Math.floor(r() * 3) : 0, version: 1,
    });
  }
  return rows;
}

export function createMemoryBackend(partnerExisting: { e164: string; name: string }[], opts: { latencyMs?: number; guests?: number } = {}) {
  const guests = seedGuests(opts.guests ?? 348, partnerExisting);
  const sessions = new Map<string, CommitResult>();
  const listeners = new Set<() => void>();
  const wait = () => new Promise((res) => setTimeout(res, opts.latencyMs ?? 250));
  const emit = () => listeners.forEach((l) => l());
  const find = (id: string) => { const g = guests.find((x) => x.id === id); if (!g) throw new Error('not_found'); return g; };
  let seq = 0;

  const guestApi: GuestApi = {
    async list() { await wait(); return { guests: guests.map((g) => ({ ...g, phones: [...g.phones], categoryIds: [...g.categoryIds] })), categories: CATS }; },
    async setRsvp(id, status, adults, children, expected) {
      await wait();
      const g = find(id);
      if (g.version !== expected) throw new VersionConflictError();
      if (status !== 'attending') { adults = 0; children = 0; }
      if (status === 'attending' && adults + children < 1) throw new Error('zero_attendees');
      if (adults + children > g.maxAttendees) throw new Error('over_quota');
      Object.assign(g, { rsvpStatus: status, adults, children, needsManual: false, respondedAt: status === 'pending' ? null : new Date().toISOString(), version: g.version + 1 });
      emit();
      return g.version;
    },
    async setCategory(ids, cat, add) {
      await wait();
      for (const id of ids) { const g = find(id); g.categoryIds = add ? [...new Set([...g.categoryIds, cat])] : g.categoryIds.filter((c) => c !== cat); g.version++; }
      emit();
    },
    async remove(ids) {
      await wait();
      let n = 0;
      for (const id of ids) { const i = guests.findIndex((g) => g.id === id); if (i >= 0) { guests.splice(i, 1); n++; } }
      emit();
      return n;
    },
    subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };

  const importApi: ImportApi = {
    async matchPhones(e164s) {
      await wait();
      const set = new Set(e164s);
      return guests.flatMap((g) => g.phones.filter((p) => set.has(p)).map<PhoneMatch>((p) => ({ e164: p, groupId: g.id, displayName: g.displayName, addedByMe: g.addedBy.includes(ME) })));
    },
    async commit(sessionId, _source, side, rows) {
      await wait();
      const prior = sessions.get(sessionId);
      if (prior) return { ...prior, replayed: true };
      let created = 0, linked = 0;
      for (const row of rows) {
        if (row.action === 'new') {
          guests.push({ id: `n${++seq}`, displayName: row.name, phones: [row.e164], side, maxAttendees: 2, adults: 0, children: 0, rsvpStatus: 'pending', invitationStatus: 'not_sent',
            needsManual: false, categoryIds: [], addedBy: [ME], respondedAt: null, contactAttempts: 0, version: 1 });
          created++;
        } else {
          const g = find(row.target_group_id!);
          if (!g.addedBy.includes(ME)) g.addedBy.push(ME);
          if (g.side !== side && g.side !== 'shared') g.side = 'shared';
          linked++;
        }
      }
      const res = { created, linked, already_linked: 0 };
      sessions.set(sessionId, res);
      emit();
      return res;
    },
  };
  return { guestApi, importApi, categories: CATS };
}
