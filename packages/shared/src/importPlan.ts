import type { ImportPreview, PreviewRow } from './dedup.js';

/** What the user decided for one preview row. */
export type RowAction = 'new' | 'link' | 'skip';

export interface CommitRow {
  local_key: string;
  name: string;
  raw: string;
  e164: string;
  action: Exclude<RowAction, 'skip'>;
  target_group_id?: string;
}

export interface PlanResult {
  rows: CommitRow[];
  unresolved: string[]; // localIds that need a human decision before commit
  summary: { create: number; link: number; skip: number };
}

/**
 * Turn a preview + user choices into commit rows.
 * Defaults: new → create; exact-name match → link (same person, keep both sources);
 * name conflict on a known number → UNRESOLVED (could be a household member sharing a phone — TEST 21);
 * invalid / duplicate-in-batch → skip. Nothing is sent anywhere as a side-effect (Phase 4 rule).
 */
export function buildImportPlan(preview: ImportPreview, choices: Record<string, { action: RowAction; targetGroupId?: string }> = {}): PlanResult {
  const rows: CommitRow[] = [];
  const unresolved: string[] = [];
  const summary = { create: 0, link: 0, skip: 0 };
  for (const r of preview.rows as PreviewRow[]) {
    const id = r.contact.localId;
    const choice = choices[id];
    if (r.kind === 'invalid' || r.kind === 'duplicate_in_batch') { summary.skip++; continue; }
    let action: RowAction | undefined = choice?.action;
    let target = choice?.targetGroupId;
    if (!action) {
      if (r.kind === 'new') action = 'new';
      else if (!r.nameConflict) { action = 'link'; target = r.matches.find((m) => m.displayName.trim() === r.contact.displayName.trim())?.guestId ?? r.matches[0]!.guestId; }
      else { unresolved.push(id); continue; }
    }
    if (action === 'skip') { summary.skip++; continue; }
    if (action === 'link') {
      if (r.kind !== 'existing_match') throw new Error(`cannot link a row without a match: ${id}`);
      target ??= r.matches[0]!.guestId;
      if (!r.matches.some((m) => m.guestId === target)) throw new Error(`link target not among matches: ${id}`);
    }
    rows.push({ local_key: id, name: r.contact.displayName.trim().slice(0, 120), raw: r.contact.phone, e164: r.e164, action, ...(action === 'link' ? { target_group_id: target } : {}) });
    summary[action === 'new' ? 'create' : 'link']++;
  }
  return { rows, unresolved, summary };
}
