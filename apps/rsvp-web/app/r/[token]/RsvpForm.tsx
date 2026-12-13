'use client';
import { useState } from 'react';
import s from './rsvp.module.css';

type Status = 'pending' | 'attending' | 'declined' | 'maybe';
interface Props { token: string; maxAttendees: number; allowChildren: boolean; initial: { status: Status; adults: number; children: number; dietary: string; note: string } }

const ERR: Record<string, string> = {
  over_quota: 'מספר המשתתפים גדול מהמכסה בהזמנה.', zero_attendees: 'בחרו לפחות משתתף אחד.', closed: 'אישור ההגעה נסגר.',
  children_not_allowed: 'האירוע מיועד למבוגרים בלבד.', rate_limited: 'יותר מדי ניסיונות, נסו שוב בעוד דקה.', token_revoked: 'הקישור אינו פעיל.',
};

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className={s.stepper}>
      <span id={`l-${label}`}>{label}</span>
      <div role="group" aria-labelledby={`l-${label}`}>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`הוספת ${label}`}>+</button>
        <output aria-live="polite">{value}</output>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`הפחתת ${label}`}>−</button>
      </div>
    </div>
  );
}

export function RsvpForm({ token, maxAttendees, allowChildren, initial }: Props) {
  const [status, setStatus] = useState<Status>(initial.status);
  const [adults, setAdults] = useState(Math.max(1, initial.adults || Math.min(2, maxAttendees)));
  const [children, setChildren] = useState(initial.children);
  const [dietary, setDietary] = useState(initial.dietary);
  const [note, setNote] = useState(initial.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { status: Status; total: number }>(initial.status !== 'pending' ? { status: initial.status, total: initial.adults + initial.children } : null);
  const [editing, setEditing] = useState(initial.status === 'pending');

  async function submit(st: Status) {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/rsvp', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, status: st, adults: st === 'attending' ? adults : 0, children: st === 'attending' ? children : 0, dietary: dietary || undefined, note: note || undefined }) });
      const j = await res.json();
      if (!j.ok) { setError(ERR[j.code] ?? 'משהו השתבש. נסו שוב.'); return; }
      setDone({ status: st, total: j.total }); setEditing(false);
    } catch { setError('אין חיבור. נסו שוב.'); } finally { setBusy(false); }
  }

  if (done && !editing) {
    const msg = done.status === 'attending' ? `מחכים לראותכם! אישרתם הגעה של ${done.total === 1 ? 'אדם אחד' : `${done.total} אנשים`}.`
      : done.status === 'declined' ? 'תודה שעדכנתם. נתגעגע!' : 'קיבלנו. נשמח שתעדכנו כשתדעו.';
    return (
      <div className={s.thanks} role="status">
        <div className={s.check} aria-hidden>✓</div>
        <p className={s.thanksTitle}>תודה!</p>
        <p>{msg}</p>
        <button type="button" className={s.link} onClick={() => setEditing(true)}>שינוי תשובה</button>
      </div>
    );
  }

  const remaining = maxAttendees - adults;
  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); submit('attending'); }}>
      <div className={s.choices} role="radiogroup" aria-label="תשובה">
        {([['attending', 'כן, נגיע בשמחה'], ['declined', 'לצערנו לא נגיע'], ['maybe', 'עדיין לא בטוחים']] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={status === v} className={`${s.choice} ${status === v ? s.on : ''}`}
            onClick={() => { setStatus(v); if (v !== 'attending') submit(v); }} disabled={busy}>{l}</button>
        ))}
      </div>
      {status === 'attending' && (
        <div className={s.expand}>
          <p className={s.muted}>ההזמנה היא עד {maxAttendees} {maxAttendees === 1 ? 'משתתף' : 'משתתפים'}</p>
          <Stepper label="מבוגרים" value={adults} min={1} max={maxAttendees - children} onChange={setAdults} />
          {allowChildren && maxAttendees > 1 && <Stepper label="ילדים" value={children} min={0} max={Math.max(0, remaining)} onChange={setChildren} />}
          <label className={s.field}>העדפות תזונה (לא חובה)<input value={dietary} maxLength={300} onChange={(e) => setDietary(e.target.value)} placeholder="צמחוני, טבעוני, ללא גלוטן…" /></label>
          <label className={s.field}>ברכה או הערה (לא חובה)<textarea value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} /></label>
          <button type="submit" className={s.primary} disabled={busy}>{busy ? 'שומרים…' : 'אישור הגעה'}</button>
        </div>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  );
}
