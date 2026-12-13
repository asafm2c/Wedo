import { getRsvp } from '@/lib/rsvp';

const esc = (s: string) => s.replace(/[\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await getRsvp(token);
  if ('error' in d) return new Response('Not found', { status: 404 });
  const start = new Date(d.event.reception_at ?? d.event.starts_at);
  const end = new Date(start.getTime() + 5 * 3600_000);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WEDO//RSVP//HE', 'BEGIN:VEVENT',
    `UID:${stamp(start)}-${encodeURIComponent(d.event.bride_name)}@wedo`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`החתונה של ${d.event.bride_name} ו${d.event.groom_name}`)}`, `LOCATION:${esc([d.event.venue_name, d.event.venue_address].filter(Boolean).join(', '))}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="wedding.ics"', 'cache-control': 'no-store' } });
}
