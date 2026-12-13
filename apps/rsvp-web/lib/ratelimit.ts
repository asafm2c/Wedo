/**
 * Fixed-window limiter. In-memory = per instance; production must use a shared store
 * (Upstash/Redis or Postgres) — tracked in TASKS.md (SEC-04). Tokens are 256-bit so
 * this is about abuse/cost, not guessability.
 */
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return true; }
  h.n++;
  return h.n <= limit;
}
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown';
}
