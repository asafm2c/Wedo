import { normalizePhone } from './phone.js';

export interface IncomingContact {
  /** Device-local id; never uploaded beyond the import session. */
  localId: string;
  firstName?: string;
  lastName?: string;
  displayName: string;
  phone: string;
}

export interface ExistingGuestPhone {
  guestId: string;
  displayName: string;
  e164: string;
  addedBy: string;
  /** true when the guest record was edited manually; merges must not overwrite it. */
  manuallyEdited?: boolean;
  /** Restricted members (e.g. CONTRIBUTOR) are told a number exists but not whose it is. */
  nameHidden?: boolean;
}

export type PreviewRow =
  | { kind: 'new'; contact: IncomingContact; e164: string }
  | { kind: 'duplicate_in_batch'; contact: IncomingContact; e164: string; firstLocalId: string }
  | { kind: 'existing_match'; contact: IncomingContact; e164: string; matches: ExistingGuestPhone[]; nameConflict: boolean }
  | { kind: 'invalid'; contact: IncomingContact; reason: string };

export interface ImportPreview {
  rows: PreviewRow[];
  counts: { total: number; new: number; duplicateInBatch: number; existingMatch: number; conflicts: number; invalid: number; sharedNumbers: number };
}

const normName = (s: string) => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('he');

/**
 * Build an import preview. Phone is used to DETECT duplicates, never as the
 * identity of a person: a match is surfaced for a human decision (merge / keep
 * both as household members), never auto-merged.
 */
export function buildImportPreview(incoming: IncomingContact[], existing: ExistingGuestPhone[]): ImportPreview {
  const byPhone = new Map<string, ExistingGuestPhone[]>();
  for (const e of existing) {
    const list = byPhone.get(e.e164) ?? [];
    list.push(e);
    byPhone.set(e.e164, list);
  }
  const seenInBatch = new Map<string, string>();
  const rows: PreviewRow[] = [];
  const counts = { total: incoming.length, new: 0, duplicateInBatch: 0, existingMatch: 0, conflicts: 0, invalid: 0, sharedNumbers: 0 };

  for (const contact of incoming) {
    const p = normalizePhone(contact.phone);
    if (!p.valid) {
      rows.push({ kind: 'invalid', contact, reason: p.reason });
      counts.invalid++;
      continue;
    }
    const prior = seenInBatch.get(p.e164);
    if (prior) {
      rows.push({ kind: 'duplicate_in_batch', contact, e164: p.e164, firstLocalId: prior });
      counts.duplicateInBatch++;
      continue;
    }
    seenInBatch.set(p.e164, contact.localId);
    const matches = byPhone.get(p.e164);
    if (matches?.length) {
      // A hidden name can't be compared: treat it as "already on the list" (link), the couple can split later.
      const nameConflict = !matches.some((m) => m.nameHidden || normName(m.displayName) === normName(contact.displayName));
      rows.push({ kind: 'existing_match', contact, e164: p.e164, matches, nameConflict });
      counts.existingMatch++;
      if (nameConflict) counts.conflicts++;
      if (matches.length > 1) counts.sharedNumbers++;
      continue;
    }
    rows.push({ kind: 'new', contact, e164: p.e164 });
    counts.new++;
  }
  return { rows, counts };
}

export interface MergeableGuest {
  id: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  notes?: string;
  maxAttendees: number;
  side: 'groom' | 'bride' | 'shared';
  categoryIds: string[];
  sources: { addedBy: string; source: string }[];
  manuallyEditedFields: string[];
}

/**
 * Merge `secondary` into `primary`. Union of sources and categories; manual
 * edits on primary always win; side becomes 'shared' if both sides invited.
 */
export function mergeGuests(primary: MergeableGuest, secondary: MergeableGuest): MergeableGuest {
  const pick = <K extends keyof MergeableGuest>(k: K): MergeableGuest[K] => {
    if (primary.manuallyEditedFields.includes(k as string)) return primary[k];
    if (secondary.manuallyEditedFields.includes(k as string)) return secondary[k];
    return primary[k] ?? secondary[k];
  };
  const sourceKey = (s: { addedBy: string; source: string }) => `${s.addedBy}|${s.source}`;
  const sources = [...primary.sources];
  for (const s of secondary.sources) if (!sources.some((x) => sourceKey(x) === sourceKey(s))) sources.push(s);
  const notes = [primary.notes, secondary.notes].filter(Boolean).join('\n---\n') || undefined;
  return {
    id: primary.id,
    displayName: pick('displayName'),
    firstName: pick('firstName'),
    lastName: pick('lastName'),
    notes,
    maxAttendees: primary.manuallyEditedFields.includes('maxAttendees') ? primary.maxAttendees : Math.max(primary.maxAttendees, secondary.maxAttendees),
    side: primary.side === secondary.side ? primary.side : 'shared',
    categoryIds: [...new Set([...primary.categoryIds, ...secondary.categoryIds])],
    sources,
    manuallyEditedFields: [...new Set([...primary.manuallyEditedFields, ...secondary.manuallyEditedFields])],
  };
}
