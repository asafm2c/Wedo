'use client';
import { useEffect, useState } from 'react';
import s from './rsvp.module.css';

export function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  if (now === null) return <div className={s.countdown} aria-hidden style={{ visibility: 'hidden' }}>.</div>;
  const ms = new Date(target).getTime() - now;
  if (ms <= 0) return null;
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return (
    <div className={s.countdown} role="timer" aria-label={`עוד ${d} ימים`}>
      {[[d, 'ימים'], [h, 'שעות'], [m, 'דקות']].map(([v, l]) => (<div key={l as string}><strong>{v}</strong><span>{l}</span></div>))}
    </div>
  );
}
