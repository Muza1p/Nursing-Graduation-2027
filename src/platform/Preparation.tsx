import { useState } from 'react';
import { CalendarPlus, Share2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { nextEvent } from './core';
const tasks = [
  'تأكدت من اسمي في سجل الدفعة',
  'راجعت دفعاتي ووصولاتي',
  'جهّزت الروب والوشاح',
  'حفظت بطاقة التخرّج',
];
export function Preparation() {
  const { firebaseUser: user, eventConfig: c, navigateTo: go } = useApp();
  const key = 'nursing-v2:checklist:' + (user?.uid || 'visitor');
  const [bits, change] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) & 15;
    } catch {
      return 0;
    }
  });
  const [notice, set] = useState('');
  const event = nextEvent({ ...c, countdownEnabled: false }, Date.now());
  const name = c.officialGraduationTitle || 'تخرّج دفعة التمريض 2027';
  const place = c.officialGradVenue || c.officialGraduationLocation;
  const announced = c.officialGraduationStatus !== 'coming_soon';
  const text = [
    name,
    ...(announced
      ? [
          c.officialGradDateDisplay || c.officialGraduationDate,
          place,
          c.officialGraduationSchedule,
        ]
      : ['التفاصيل قريباً']),
  ]
    .filter(Boolean)
    .join('\n');
  async function share() {
    try {
      if (navigator.share)
        await navigator.share({
          text,
          url: location.origin + location.pathname,
        });
      else {
        await navigator.clipboard.writeText(
          text + '\n' + location.origin + location.pathname,
        );
        set('تم نسخ التفاصيل');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') set(text);
    }
  }
  const stamp = event
    ? new Date(event.when).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
    : '';
  const calendar = new URLSearchParams({
    action: 'TEMPLATE',
    text: name,
    location: place || '',
    dates: stamp + '/' + stamp,
    ctz: 'Asia/Baghdad',
  });
  return (
    <section className="panel max-w-5xl mx-auto">
      <div className="sectionHeading">
        <h2>تجهيزاتي للتخرّج</h2>
        <b>{tasks.filter((_, i) => bits & (1 << i)).length} من ٤</b>
      </div>
      <p>قائمة تذكير على هذا الجهاز. تأكيد التسجيل والدفع من حسابك.</p>
      {tasks.map((task, i) => (
        <label className="line cursor-pointer" key={task}>
          <input
            className="size-5 accent-teal-300"
            type="checkbox"
            checked={!!(bits & (1 << i))}
            onChange={() => {
              const value = bits ^ (1 << i);
              change(value);
              try {
                localStorage.setItem(key, String(value));
              } catch {
                set('تعذّر حفظ القائمة على الجهاز');
              }
            }}
          />
          {task}
        </label>
      ))}
      <div className="flex flex-wrap gap-3">
        <button
          className="primary"
          onClick={() => go(user ? 'payments' : 'login')}
        >
          {user ? 'دفعاتي ووصولاتي' : 'تسجيل الدخول'}
        </button>
        <button className="quiet" onClick={share}>
          <Share2 size={16} /> مشاركة التفاصيل
        </button>
        {announced && event && c.officialGraduationStatus !== 'completed' && (
          <a
            className="quiet"
            target="_blank"
            rel="noopener noreferrer"
            href={'https://calendar.google.com/calendar/render?' + calendar}
          >
            <CalendarPlus size={16} /> تذكير في التقويم
          </a>
        )}
      </div>
      <span role="status" className="whitespace-pre-line">
        {notice}
      </span>
    </section>
  );
}
