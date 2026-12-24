import { useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { useApp, type PageRoute } from '../context/AppContext';
import { normalize } from './core';
export function Assistant() {
  const { eventConfig: c, navigateTo: go } = useApp();
  const [q, set] = useState('');
  const items: [string, string, string, PageRoute][] = [
    [
      'موعد التخرّج ومكانه',
      'وين متى وقت شوكت الحفلة القاعة تخرج موعد مكان تاريخ',
      (c.officialGradDateDisplay ||
        c.officialGraduationDate ||
        'بانتظار إعلان الموعد') +
        ' · ' +
        (c.officialGradVenue ||
          c.officialGraduationLocation ||
          'بانتظار إعلان القاعة'),
      'official_grad',
    ],
    [
      'الرسوم والوصولات',
      'فلوس قسط دفع ادفع تسديد رصيد شكد باقي وصل ايصال كي',
      'رسم التخرج ' +
        c.officialGradFeeIQD.toLocaleString('en-US') +
        ' د.ع ورسم السكراب ' +
        c.scrubFeeIQD.toLocaleString('en-US') +
        ' د.ع. افتح دفعاتي لمعرفة رصيدك بعد الربط.',
      'payments',
    ],
    [
      'ربط حسابي بسجلي',
      'اسم تسجيل طالب حساب دخول ربط سجلي',
      'افتح حسابك، اختر ربط السجل وابحث باسمك. اللجنة تراجع الطلب قبل إظهار الرصيد.',
      'graduate_dashboard',
    ],
    [
      'صور الدفعة',
      'صور ذكريات هايلات هايلايت انستا تيك توك',
      'تلكى الألبومات بحسابات المنصة. بعض القصص تتطلب تسجيل دخول إلى إنستغرام.',
      'community',
    ],
    [
      'تصميم صورة تخرّج',
      'صورتي تصميم ترند ذكي ذكاء استوديو',
      'اختار الفكرة والصورة وراجع النتيجة قبل المشاركة.',
      'ai_trends_studio',
    ],
    [
      'حفلة السكراب',
      'سكراب ملابس',
      'الزي المحدد للدفعة هو ' + c.scrubPartyDressCode,
      'scrub_night',
    ],
    [
      'آخر أخبار الدفعة',
      'اعلان تنبيه خبر اخبار',
      'تابع آخر ما نشره فريق التنظيم.',
      'announcements',
    ],
  ];
  const words = normalize(q)
    .split(/\s+/)
    .filter((w) => w.length > 1);
  const results = items
    .map((row) => ({
      row,
      score: words.filter((w) =>
        normalize(row[0] + ' ' + row[1]).includes(w.replace(/^ال/, '')),
      ).length,
    }))
    .filter((x) => !words.length || x.score > 0)
    .sort((a, b) => b.score - a.score);
  return (
    <section className="campus workspace">
      <h1>مساعد الدفعة</h1><button className="primary" onClick={()=>go('study')}>البحث الذكي في الملازم بدون نت</button>
      <p>
        ابحث بمعلومات المنصة، حتى لو الإنترنت ضعيف. لا تكتب معلومات الدفع هنا.
      </p>
      <label className="line">
        <Search />
        <input
          autoComplete="off"
          placeholder="مثلاً، شوكت التخرّج؟"
          aria-label="سؤالك"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {!results.length && (
        <button className="quiet" onClick={() => go('team')}>
          ما لكيت جواب. تواصل مع المنظمين
        </button>
      )}
      {results.map(({ row: [title, , answer, r] }) => (
        <button key={r} className="panel text-right" onClick={() => go(r)}>
          <h2>
            {title} <ArrowLeft size={17} />
          </h2>
          <p>{answer}</p>
        </button>
      ))}
    </section>
  );
}
