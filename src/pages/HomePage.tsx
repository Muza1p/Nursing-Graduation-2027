import {GraduationClock} from '../platform/GraduationClock';
import { lazy, Suspense, useState, useEffect } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Wallet,
  Sparkles,
  ImagePlus,
  Music,
  Images,
  BookOpen,
  Bell,
  Users,
  WandSparkles,
} from 'lucide-react';
import { useApp, type PageRoute } from '../context/AppContext';
import { Community } from '../platform/Community';
import { nextEvent } from '../platform/core';
import { PWAInstallButton } from '../components/PWAInstallButton';
const Poster = lazy(() =>
  import('../components/OfficialGraduationPoster').then((m) => ({
    default: m.OfficialGraduationPoster,
  })),
);
const tools = [
  ['payments', 'دفعاتي ووصولاتي', Wallet, 'متابعة حالة الدفع'],
  ['gallery', 'ذكريات الدفعة', Images, 'الصور والهايلايت'],
  ['graduation_studio', 'بطاقة التخرج', ImagePlus, 'صمّم بطاقتك'],
  [
    'ai_trends_studio',
    'استوديو الذكاء الاصطناعي',
    WandSparkles,
    'أفكار وصور التخرج',
  ],
  ['music', 'مكتبة الصوتيات', Music, 'أغاني الدفعة'],
  ['team', 'فريق التنظيم', Users, 'التواصل مع المنظمين'],
] as const;
export function HomePage() {
  const {
    navigateTo: go,
    firebaseUser,
    eventConfig: c,
    isModerator,
  } = useApp();
  const [poster, show] = useState(false);
  const account: PageRoute = !firebaseUser
    ? 'login'
    : isModerator
      ? 'admin_dashboard'
      : 'graduate_dashboard';
  return (
    <div className="front">
      <Community/>
<div className="campus launch"><GraduationClock/><button onClick={()=>go('study')}><BookOpen/><span><b>مكتبة الفاينل</b><small>٥ ملازم · اختبارات ومراجعة بدون نت</small></span><ArrowLeft/></button></div>
<section className="campus cover">
        <img
          src={import.meta.env.BASE_URL + 'assets/luxury-hero-scene.png'}
          alt=""
          fetchPriority="high"
        />
        <div className="coverCopy">
          <div className="eyebrow">
            <span /> {c.departmentName || 'قسم تقنيات التمريض'} &nbsp; / &nbsp;
            القادسية
          </div>
          <h1>
            دفعة التمريض <bdi>2027</bdi>
          </h1>
          <p>{c.brandSubtitle || 'من أول محاضرة إلى يوم التخرّج'}</p>
          <div className="actions">
            <button className="primary" onClick={() => go('official_grad')}>
              تفاصيل التخرّج <ArrowLeft size={18} />
            </button>
            <button className="quiet" onClick={() => go(account)}>
              {!firebaseUser
                ? 'تسجيل الدخول'
                : isModerator
                  ? 'لوحة الإدارة'
                  : 'حسابي'}
            </button>
          </div>
        </div>
      </section>
      <div className="campus">

        <div className="jump">
          {(
            [
              ['events', 'الفعاليات', CalendarDays],
              ['announcements', 'الإعلانات', Bell],
              ['assistant', 'مساعد الدفعة', Sparkles],
              ['scrub_night', 'حفلة السكراب', BookOpen],
            ] as const
          ).map(([route, label, Icon]) => (
            <button key={route} onClick={() => go(route)}>
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <div className="sectionHeading">
          <h2>خدمات الطلبة</h2>
          <PWAInstallButton variant="nav" />
        </div>
        <div className="tools">
          {tools.map(([r, title, Icon, detail]) => (
            <button key={r} onClick={() => go(r)}>
              <i>
                <Icon />
              </i>
              <span>
                {title}
                <small>{detail}</small>
              </span>
              <ArrowLeft size={17} />
            </button>
          ))}
        </div>
      </div>

      <div className="campus">
        <button
          className="quiet"
          aria-expanded={poster}
          onClick={() => show(!poster)}
        >
          {poster ? 'إخفاء الملصق' : 'عرض ملصق التخرّج'}
        </button>
        {poster && (
          <Suspense fallback="جارٍ التحميل…">
            <Poster />
          </Suspense>
        )}
      </div>
    </div>
  );
}
