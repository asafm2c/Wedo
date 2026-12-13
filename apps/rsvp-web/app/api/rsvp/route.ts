import { NextResponse } from 'next/server';
import { z } from 'zod';
import { asAnon } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/ratelimit';
import { isWellFormedToken } from '@wedo/shared/server';

const Body = z.object({
  token: z.string(),
  status: z.enum(['attending', 'declined', 'maybe']),
  adults: z.number().int().min(0).max(50),
  children: z.number().int().min(0).max(50),
  dietary: z.string().max(300).optional(),
  note: z.string().max(500).optional(),
}).strict();

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  if (!rateLimit(`rsvp:${ip}`, 20, 60_000)) return NextResponse.json({ ok: false, code: 'rate_limited' }, { status: 429 });
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 415 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isWellFormedToken(parsed.data.token)) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 400 });
  const b = parsed.data;
  if (!rateLimit(`rsvp-token:${b.token}`, 10, 60_000)) return NextResponse.json({ ok: false, code: 'rate_limited' }, { status: 429 });
  const r = await asAnon(async (c) => (await c.query('select rsvp_submit($1,$2,$3,$4,$5,$6) r', [b.token, b.status, b.adults, b.children, b.dietary ?? null, b.note ?? null])).rows[0].r);
  return NextResponse.json(r, { status: r.ok ? 200 : r.code === 'not_found' ? 404 : 422, headers: { 'cache-control': 'no-store' } });
}
