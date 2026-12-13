import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { getRsvp } from '@/lib/rsvp';
import { rateLimit, clientIp } from '@/lib/ratelimit';
import { RsvpForm } from './RsvpForm';
import { Countdown } from './Countdown';
import s from './rsvp.module.css';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  token_revoked: 'הקישור הזה כבר אינו פעיל. ייתכן שנשלח אליכם קישור חדש.',
  token_expired: 'תוקף הקישור פג.',
  rate_limited: 'יותר מדי ניסיונות. נסו שוב בעוד מספר דקות.',
};

function fmt(iso: string | null, tz: string, opts: Intl.DateTimeFormatOptions) {
  return iso ? new Intl.DateTimeFormat('he-IL', { timeZone: tz, ...opts }).format(new Date(iso)) : null;
}

export default async function RsvpPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await headers();
  if (!rateLimit(`view:${clientIp(h)}`, 60, 60_000)) return <ErrorCard text={ERRORS.rate_limited!} />;
  const data = await getRsvp(token);
  if ('error' in data) {
    if (data.error === 'not_found') notFound();
    return <ErrorCard text={ERRORS[data.error] ?? 'הקישור אינו זמין.'} />;
  }
  const { guest, event: e } = data;
  const tz = e.timezone;
  const date = fmt(e.starts_at, tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hebDate = fmt(e.starts_at, tz, { calendar: 'hebrew', day: 'numeric', month: 'long', year: 'numeric' } as Intl.DateTimeFormatOptions);
  const reception = fmt(e.reception_at, tz, { hour: '2-digit', minute: '2-digit' });
  const chuppah = fmt(e.chuppah_at, tz, { hour: '2-digit', minute: '2-digit' });
  const q = encodeURIComponent([e.venue_name, e.venue_address].filter(Boolean).join(', '));
  const waze = e.venue_lat != null ? `https://waze.com/ul?ll=${e.venue_lat},${e.venue_lng}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`;
  const gmaps = `https://www.google.com/maps/search/?api=1&query=${e.venue_lat != null ? `${e.venue_lat},${e.venue_lng}` : q}`;
  const closed = new Date() >= new Date(e.closes_at) || e.status !== 'active';

  return (
    <main className={s.page}>
      <article className={s.card} aria-labelledby="names">
        <div className={s.ornament} aria-hidden>
          <svg viewBox="0 0 120 24" width="120" height="24"><path d="M2 12h44M74 12h44" stroke="currentColor" strokeWidth=".8" /><circle cx="60" cy="12" r="5" fill="none" stroke="currentColor" strokeWidth=".8" /><circle cx="60" cy="12" r="1.6" fill="currentColor" /></svg>
        </div>
        <p className={s.kicker}>{guest.display_name}, אנחנו מתחתנים</p>
        <h1 id="names" className={s.names}>
          {e.bride_name}<span className={s.amp}>&</span>{e.groom_name}
        </h1>
        <p className={s.date}>{date}</p>
        {hebDate && <p className={s.hebDate}>{hebDate}</p>}
        <Countdown target={e.starts_at} />
        <dl className={s.details}>
          {reception && (<div><dt>קבלת פנים</dt><dd>{reception}</dd></div>)}
          {chuppah && (<div><dt>חופה</dt><dd>{chuppah}</dd></div>)}
          {e.venue_name && (<div className={s.venue}><dt>מקום</dt><dd>{e.venue_name}{e.venue_address && <span>{e.venue_address}</span>}</dd></div>)}
        </dl>
        <nav className={s.actions} aria-label="ניווט והוספה ליומן">
          <a href={waze} target="_blank" rel="noopener noreferrer" className={s.chip}>Waze</a>
          <a href={gmaps} target="_blank" rel="noopener noreferrer" className={s.chip}>Google Maps</a>
          <a href={`/api/ics/${token}`} className={s.chip}>הוספה ליומן</a>
        </nav>
      </article>

      <section className={s.rsvp} aria-labelledby="rsvp-title">
        <h2 id="rsvp-title" className={s.rsvpTitle}>האם תגיעו לחגוג איתנו?</h2>
        {closed ? (
          <p className={s.muted}>אישור ההגעה נסגר. לשינויים, פנו לבני הזוג.</p>
        ) : (
          <RsvpForm token={token} maxAttendees={guest.max_attendees} allowChildren={e.allow_children}
            initial={{ status: guest.rsvp_status, adults: guest.adults, children: guest.children, dietary: guest.dietary ?? '', note: guest.note ?? '' }} />
        )}
      </section>
      <footer className={s.footer}>הקישור אישי עבורכם — אנא אל תעבירו אותו הלאה.</footer>
    </main>
  );
}

function ErrorCard({ text }: { text: string }) {
  return (<main className={s.page}><article className={s.card}><p className={s.muted}>{text}</p></article></main>);
}
