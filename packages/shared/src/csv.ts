/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) per OWASP CSV-injection guidance. */
export function sanitizeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function quote(s: string): string {
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface CsvColumn<T> {
  key: keyof T;
  header: string;
  /** Phone column: a strict E.164 value (+ and digits only) is passed through; anything else is sanitized. */
  phone?: boolean;
}

/** CSV with UTF-8 BOM so Excel opens Hebrew correctly. */
export function toCsv<T extends Record<string, unknown>>(rows: T[], columns: CsvColumn<T>[]): string {
  const cell = (c: CsvColumn<T>, v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return quote(c.phone && /^\+\d{6,15}$/.test(s) ? s : sanitizeCell(s));
  };
  const head = columns.map((c) => quote(sanitizeCell(c.header))).join(',');
  const body = rows.map((r) => columns.map((c) => cell(c, r[c.key])).join(','));
  return '﻿' + [head, ...body].join('\r\n') + '\r\n';
}
