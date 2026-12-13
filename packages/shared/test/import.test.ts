import { describe, it, expect } from 'vitest';
import { parsePastedList, parseCsv, buildImportPreview, buildImportPlan, toCsv } from '../src/index.js';

describe('paste parser', () => {
  it('handles Hebrew names, separators, phone-first lines, bidi marks, and rejects junk', () => {
    const r = parsePastedList(`דנה לוי, 050-1234567\n052 765 4321 יוסי כהן\n‎אבא\t+972541112233\nסתם שורה\n\n`);
    expect(r.contacts.map((c) => [c.displayName, c.phone])).toEqual([['דנה לוי', '050-1234567'], ['יוסי כהן', '052 765 4321'], ['אבא', '+972541112233']]);
    expect(r.rejected).toEqual([{ line: 4, text: 'סתם שורה' }]);
  });
});

describe('CSV parser', () => {
  it('detects Hebrew headers, quotes, semicolon delimiter, BOM', () => {
    const r = parseCsv('﻿שם פרטי;שם משפחה;נייד\n"דנה ""הגדולה""";לוי;050-1234567\nיוסי;;\n');
    expect(r.contacts[0]).toMatchObject({ displayName: 'דנה "הגדולה" לוי', phone: '050-1234567' });
    expect(r.rejected).toHaveLength(1);
  });
  it('round-trips our own export (undoes formula escaping, keeps E.164)', () => {
    const csv = toCsv([{ n: '=evil', p: '+972501234567' }], [{ key: 'n', header: 'שם' }, { key: 'p', header: 'טלפון', phone: true }]);
    expect(parseCsv(csv).contacts[0]).toMatchObject({ displayName: '=evil', phone: '+972501234567' });
  });
  it('headerless CSV falls back to line parsing', () => {
    expect(parseCsv('רון,0521234567\nטל,0547654321').contacts).toHaveLength(2);
  });
});

describe('import plan', () => {
  const existing = [
    { guestId: 'g1', displayName: 'דנה לוי', e164: '+972501234567', addedBy: 'groom' },
    { guestId: 'g2', displayName: 'משפחת כהן', e164: '+972521111111', addedBy: 'groom' },
  ];
  const preview = buildImportPreview([
    { localId: 'a', displayName: 'דנה לוי', phone: '0501234567' }, // same person → link
    { localId: 'b', displayName: 'סבתא שושנה', phone: '052-1111111' }, // shared household number, different name → unresolved
    { localId: 'c', displayName: 'חדש', phone: '0549999999' },
    { localId: 'd', displayName: 'חדש שוב', phone: '+972549999999' }, // in-batch dup
    { localId: 'e', displayName: 'שבור', phone: '12' },
  ], existing);
  it('defaults: link exact matches, create new, skip invalid/dups, flag conflicts', () => {
    const p = buildImportPlan(preview);
    expect(p.unresolved).toEqual(['b']);
    expect(p.summary).toEqual({ create: 1, link: 1, skip: 2 });
    expect(p.rows.find((r) => r.local_key === 'a')).toMatchObject({ action: 'link', target_group_id: 'g1' });
  });
  it('TEST 21: user may keep a shared-number person as a separate guest', () => {
    const p = buildImportPlan(preview, { b: { action: 'new' } });
    expect(p.unresolved).toEqual([]);
    expect(p.rows.find((r) => r.local_key === 'b')).toMatchObject({ action: 'new', e164: '+972521111111' });
  });
  it('restricted member: hidden-name match defaults to link, not a conflict', () => {
    const pv = buildImportPreview([{ localId: 'x', displayName: 'דודה', phone: '0501234567' }], [{ guestId: 'g1', displayName: '', e164: '+972501234567', addedBy: '', nameHidden: true }]);
    expect(buildImportPlan(pv)).toMatchObject({ unresolved: [], summary: { link: 1 } });
  });
  it('rejects linking to a group that is not a match (tampered choice)', () => {
    expect(() => buildImportPlan(preview, { b: { action: 'link', targetGroupId: 'g1' } })).toThrow(/not among matches/);
    expect(() => buildImportPlan(preview, { c: { action: 'link', targetGroupId: 'g1' } })).toThrow(/without a match/);
  });
});
