import type { IncomingContact } from './dedup.js';

/**
 * Parse a pasted list ("name, phone" / "phone name" / tab-separated / one per line)
 * or a CSV export (header row detected in Hebrew or English). Never throws: unparseable
 * lines come back in `rejected` so the user sees them in the preview.
 */
export interface ParseResult { contacts: IncomingContact[]; rejected: { line: number; text: string }[] }

const PHONE_RE = /(\+?\d[\d\s\-().]{6,}\d)/;
const NAME_HEADERS = ['name', 'full name', 'שם', 'שם מלא', 'display name'];
const FIRST_HEADERS = ['first name', 'given name', 'שם פרטי'];
const LAST_HEADERS = ['last name', 'family name', 'שם משפחה'];
const PHONE_HEADERS = ['phone', 'mobile', 'phone number', 'טלפון', 'נייד', 'מספר טלפון', 'פלאפון'];

export function parsePastedList(text: string, source = 'paste'): ParseResult {
  const contacts: IncomingContact[] = [];
  const rejected: ParseResult['rejected'] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/[‎‏‪-‮]/g, '').trim();
    if (!line) return;
    const m = line.match(PHONE_RE);
    if (!m) { rejected.push({ line: i + 1, text: line }); return; }
    const name = line.replace(m[1]!, '').replace(/^[\s,;:\-–|]+|[\s,;:\-–|]+$/g, '').replace(/\s{2,}/g, ' ').trim();
    contacts.push({ localId: `${source}-${i + 1}`, displayName: name || m[1]!.trim(), phone: m[1]!.trim() });
  });
  return { contacts, rejected };
}

/** Minimal RFC-4180 CSV row splitter (quotes, escaped quotes, commas/semicolons/tabs). */
export function splitCsvLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export function parseCsv(text: string, source = 'csv'): ParseResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { contacts: [], rejected: [] };
  const first = lines[0]!;
  const delim = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]!;
  const header = splitCsvLine(first, delim).map((h) => h.toLowerCase().replace(/^'/, ''));
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = idx(NAME_HEADERS), iFirst = idx(FIRST_HEADERS), iLast = idx(LAST_HEADERS), iPhone = idx(PHONE_HEADERS);
  if (iPhone === -1) return parsePastedList(lines.map((l) => splitCsvLine(l, delim).join(' ')).join('\n'), source); // headerless
  const contacts: IncomingContact[] = [];
  const rejected: ParseResult['rejected'] = [];
  lines.slice(1).forEach((l, k) => {
    const cells = splitCsvLine(l, delim).map((c) => c.replace(/^'(?=[=+\-@])/, '')); // undo our own export escaping
    const phone = cells[iPhone] ?? '';
    const firstName = iFirst >= 0 ? cells[iFirst] : undefined;
    const lastName = iLast >= 0 ? cells[iLast] : undefined;
    const displayName = (iName >= 0 ? cells[iName] : [firstName, lastName].filter(Boolean).join(' ')) || phone;
    if (!phone) { rejected.push({ line: k + 2, text: l }); return; }
    contacts.push({ localId: `${source}-${k + 2}`, displayName, firstName, lastName, phone });
  });
  return { contacts, rejected };
}
