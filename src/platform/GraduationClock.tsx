import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { nextEvent } from './core';
export function GraduationClock() {
  const { eventConfig: c, navigateTo } = useApp(),
    [now, set] = useState(Date.now);
  const raw = c.officialGradCountdownDate || '2027-01-25';
  const event = nextEvent(
    {
      ...c,
      countdownEnabled: false,
      officialGradCountdownDate: raw,
      officialGradCountdownEnabled: c.officialGradCountdownDate
        ? c.officialGradCountdownEnabled
        : true,
    },
    0,
  );
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!event) return null;
  const s = Math.max(0, Math.ceil((event.when - now) / 1000));
  const title = new Date(event.when).toLocaleDateString('ar-IQ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Baghdad',
  });
  return (
    <button className="gradwatch" onClick={() => navigateTo('official_grad')}>
      <span>
        <b>{s ? 'التخرّج الرسمي' : 'مبارك التخرّج'}</b>
        <small>{title} · بغداد</small>
      </span>
      {s > 0 && (
        <span className="digits">
          {[
            Math.floor(s / 86400),
            Math.floor(s / 3600) % 24,
            Math.floor(s / 60) % 60,
            s % 60,
          ].map((n, i) => (
            <span key={i}>
              <b>{String(n).padStart(2, '0')}</b>
              <small>{['يوم', 'ساعة', 'دقيقة', 'ثانية'][i]}</small>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
