'use client';
import { useEffect, useState } from 'react';
import s from './dash.module.css';

type Snap = {
  stats: { households: number; householdsInvited: number; peopleInvitedMax: number; householdsAttending: number; peopleAttending: number; adultsAttending: number; childrenAttending: number;
    householdsDeclined: number; householdsMaybe: number; householdsPending: number; responseRate: number; bySide: { groom: number; bride: number; shared: number } };
  recent: { name: string; status: string; total: number; at: string }[];
  daily: { d: string; n: number }[];
  calls: { n: number; cost: number; review: number };
  msgs: { n: number; cost: number };
  event: { bride_name: string; groom_name: string; starts_at: string; automations_stopped: boolean };
};
const ST: Record<string, [string, string]> = { attending: ['אישרו', 'var(--sage)'], declined: ['לא מגיעים', 'var(--danger)'], maybe: ['מתלבטים', 'var(--gold)'], pending: ['טרם ענו', 'var(--muted)'] };
const nis = (agorot: number) => `₪${(agorot / 100).toLocaleString('he-IL', { maximumFractionDigits: 0 })}`;

function Ring({ parts }: { parts: { v: number; c: string }[] }) {
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  let acc = 0;
  const R = 54, C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 140 140" className={s.ring} aria-hidden>
      <circle cx="70" cy="70" r={R} fill="none" stroke="var(--line)" strokeWidth="12" />
      {parts.map((p, i) => { const len = (p.v / total) * C; const el = <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={p.c} strokeWidth="12" strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" strokeLinecap="round" />; acc += len; return el; })}
    </svg>
  );
}

export function Dashboard() {
  const [d, setD] = useState<Snap | null>(null);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    const es = new EventSource('/api/demo/stream');
    es.onmessage = (m) => { setD(JSON.parse(m.data)); setPulse(true); setTimeout(() => setPulse(false), 900); };
    return () => es.close();
  }, []);
  if (!d) return <main className={s.page}><div className={s.skeleton} /><div className={s.skeleton} /></main>;
  const { stats: st } = d;
  const days = Math.max(0, Math.ceil((new Date(d.event.starts_at).getTime() - Date.now()) / 86400_000));
  const maxDaily = Math.max(1, ...d.daily.map((x) => x.n));
  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>עוד {days} ימים</p>
        <h1 className={s.title}>{d.event.bride_name} <span>&</span> {d.event.groom_name}</h1>
        <p className={`${s.live} ${pulse ? s.pulse : ''}`}><i />מתעדכן בזמן אמת</p>
      </header>

      <section className={s.headline}>
        <div className={s.big}>
          <span className={s.bigNum}>{st.peopleAttending}</span>
          <span className={s.bigLabel}>אורחים מגיעים</span>
          <span className={s.sub}>{st.adultsAttending} מבוגרים · {st.childrenAttending} ילדים</span>
        </div>
        <div className={s.ringWrap}>
          <Ring parts={[{ v: st.householdsAttending, c: 'var(--sage)' }, { v: st.householdsMaybe, c: 'var(--gold)' }, { v: st.householdsDeclined, c: 'var(--danger)' }, { v: st.householdsPending, c: 'var(--champagne)' }]} />
          <div className={s.ringCenter}><strong>{st.responseRate}%</strong><span>היענות</span></div>
        </div>
      </section>

      <p className={s.explain}>
        <b>{st.householdsInvited}</b> הזמנות נשלחו · <b>{st.householdsAttending}</b> הזמנות אישרו · בפועל מגיעים <b>{st.peopleAttending}</b> אנשים
      </p>

      <section className={s.grid}>
        {(['attending', 'maybe', 'declined', 'pending'] as const).map((k) => {
          const v = k === 'attending' ? st.householdsAttending : k === 'maybe' ? st.householdsMaybe : k === 'declined' ? st.householdsDeclined : st.householdsPending;
          return (<div key={k} className={s.tile}><span className={s.dot} style={{ background: ST[k]![1] }} /><strong>{v}</strong><span>{ST[k]![0]}</span><small>הזמנות</small></div>);
        })}
      </section>

      <section className={s.panel}>
        <h2>אישורי הגעה לפי יום</h2>
        <div className={s.bars}>{d.daily.slice(-14).map((x) => (<div key={x.d} title={`${x.d}: ${x.n}`}><i style={{ height: `${(x.n / maxDaily) * 100}%` }} /><span>{x.d.slice(3)}</span></div>))}</div>
      </section>

      <section className={s.twoCol}>
        <div className={s.panel}>
          <h2>צד החתן / הכלה</h2>
          <div className={s.split}><div><strong>{st.bySide.groom}</strong><span>צד החתן</span></div><div><strong>{st.bySide.bride}</strong><span>צד הכלה</span></div></div>
        </div>
        <div className={s.panel}>
          <h2>אוטומציות</h2>
          <ul className={s.auto}>
            <li><span>הודעות</span><b>{d.msgs.n} · {nis(d.msgs.cost)}</b></li>
            <li><span>שיחות AI</span><b>{d.calls.n} · {nis(d.calls.cost)}</b></li>
            <li><span>לטיפול ידני</span><b>{d.calls.review}</b></li>
            <li><span>מצב</span><b className={d.event.automations_stopped ? s.stopped : s.running}>{d.event.automations_stopped ? 'עצור' : 'פעיל'}</b></li>
          </ul>
        </div>
      </section>

      <section className={s.panel}>
        <h2>תשובות אחרונות</h2>
        <ul className={s.recent}>
          {d.recent.map((r, i) => (<li key={i}><span className={s.dot} style={{ background: ST[r.status]?.[1] }} /><span className={s.rname}>{r.name}</span><span className={s.rmeta}>{ST[r.status]?.[0]}{r.status === 'attending' ? ` · ${r.total}` : ''}</span></li>))}
        </ul>
      </section>
      <p className={s.demoNote}>מצב הדגמה — נתונים סינתטיים בלבד</p>
    </main>
  );
}
