import { pool } from '@/lib/db';
import { computeStats } from '@wedo/shared';

/** DEMO ONLY (DEMO_MODE=1): live stats over SSE driven by Postgres LISTEN rsvp_changed. Production uses Supabase Realtime under RLS. */
export const dynamic = 'force-dynamic';

async function snapshot(eventId: string) {
  const g = (await pool.query(`select rsvp_status, invitation_sent_at, max_attendees, adults, children, side, display_name, responded_at from guest_groups where event_id=$1 and deleted_at is null`, [eventId])).rows;
  const stats = computeStats(g.map((x) => ({ rsvpStatus: x.rsvp_status, invitationSentAt: x.invitation_sent_at, maxAttendees: x.max_attendees, adults: x.adults, children: x.children, side: x.side })));
  const recent = g.filter((x) => x.responded_at).sort((a, b) => +b.responded_at - +a.responded_at).slice(0, 6)
    .map((x) => ({ name: x.display_name, status: x.rsvp_status, total: x.adults + x.children, at: x.responded_at }));
  const daily = (await pool.query(`select to_char(date_trunc('day', h.created_at at time zone 'Asia/Jerusalem'),'MM-DD') d, count(*)::int n from rsvp_history h join guest_groups g on g.id=h.group_id where g.event_id=$1 group by 1 order by 1`, [eventId])).rows;
  const calls = (await pool.query(`select count(*)::int n, coalesce(sum(cost_agorot),0)::int cost, count(*) filter (where needs_review)::int review from ai_calls a join guest_groups g on g.id=a.group_id where g.event_id=$1`, [eventId])).rows[0];
  const msgs = (await pool.query(`select count(*)::int n, coalesce(sum(cost_agorot),0)::int cost from messages m join guest_groups g on g.id=m.group_id where g.event_id=$1`, [eventId])).rows[0];
  const ev = (await pool.query(`select bride_name, groom_name, starts_at, w.automations_stopped from events e join wedding_workspaces w on w.id=e.workspace_id where e.id=$1`, [eventId])).rows[0];
  return { stats, recent, daily, calls, msgs, event: ev };
}

export async function GET(req: Request) {
  if (process.env.DEMO_MODE !== '1') return new Response('Not found', { status: 404 });
  const eventId = new URL(req.url).searchParams.get('event') ?? (await pool.query(`select id from events order by created_at desc limit 1`)).rows[0]?.id;
  if (!eventId) return new Response('no event', { status: 404 });
  const client = await pool.connect();
  const enc = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(ctrl) {
      const push = async () => { if (!closed) ctrl.enqueue(enc.encode(`data: ${JSON.stringify(await snapshot(eventId))}\n\n`)); };
      client.on('notification', () => { push().catch(() => {}); });
      await client.query('listen rsvp_changed');
      await push();
      req.signal.addEventListener('abort', () => { closed = true; client.query('unlisten *').finally(() => client.release()); try { ctrl.close(); } catch {} });
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' } });
}
