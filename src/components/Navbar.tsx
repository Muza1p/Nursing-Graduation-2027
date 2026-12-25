import { useEffect, useRef, useState } from 'react';
import {
  Menu,
  X,
  Bell,
  Search,
  GraduationCap,
  LogOut,
  ArrowLeft,
} from 'lucide-react';
import { useApp, type PageRoute } from '../context/AppContext';
import { NotificationCenterModal } from './NotificationCenterModal';
import { subscribeToNotifications } from '../services/notificationService';
import { normalize } from '../platform/core';
export const links: Partial<Record<PageRoute, string>> = {
  home: 'الرئيسية',study:'الدراسة والاختبارات',
  events: 'الفعاليات',
  gallery: 'الذكريات',
  announcements: 'الإعلانات',
  assistant: 'مساعد الدفعة',
  payments: 'الدفعات والوصولات',
  official_grad: 'التخرج الرسمي',
  scrub_night: 'حفلة السكراب',
  community: 'حسابات المنصة والهايلايت',
  graduation_studio: 'تصميم بطاقة التخرج',
  ai_trends_studio: 'استوديو الذكاء الاصطناعي',
  music: 'المكتبة الصوتية',
  team: 'فريق التنظيم',
};
export function Navbar() {
  const {
    currentPage,
    navigateTo,
    firebaseUser,
    isModerator,
    logout,
    eventConfig,
  } = useApp();
  const [count, setCount] = useState(0),
    [notice, open] = useState(false),
    [search, set] = useState('');
  const menu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setCount(0);
    if (firebaseUser)
      return subscribeToNotifications(firebaseUser.uid, isModerator, (items) =>
        setCount(items.filter((n) => !n.isRead).length),
      );
  }, [firebaseUser?.uid, isModerator]);
  const go = (r: PageRoute) => {
    menu.current?.close();
    navigateTo(r);
  };
  const items = Object.entries({
    ...links,
    ...(isModerator ? { admin_dashboard: 'إدارة المنصة' } : {}),
    ...(firebaseUser
      ? { graduate_dashboard: 'حسابي' }
      : { login: 'تسجيل الدخول', register: 'حساب جديد' }),
  }) as [PageRoute, string][];
  const buttons = items.map(([r, label]) => (
    <button
      key={r}
      aria-current={currentPage === r ? 'page' : undefined}
      onClick={() => go(r)}
    >
      {label}
    </button>
  ));
  return (
    <header className="mast no-print">
      <div className="campus">
        <button className="logo" onClick={() => go('home')}>
          <GraduationCap />
          <span>
            جمهورية التمريض<small dir="ltr">NURSING · 2027</small>
          </span>
        </button>
        <nav>{buttons.slice(0, 5)}</nav>
        <div className="actions">
          {firebaseUser && (
            <button aria-label="الإشعارات" onClick={() => open(true)}>
              <Bell size={20} />
              {count > 0 && <sup>{count}</sup>}
            </button>
          )}
          {isModerator && (
            <button onClick={() => go('admin_dashboard')}>الإدارة</button>
          )}
          <button
            aria-label="قائمة المنصة"
            onClick={() => {
              set('');
              menu.current?.showModal();
            }}
          >
            <Menu />
          </button>
        </div>
        <dialog ref={menu} className="drawer" aria-label="التنقل">
          <div className="sectionHeading">
            <b>{eventConfig.brandName}</b>
            <button aria-label="إغلاق" onClick={() => menu.current?.close()}>
              <X />
            </button>
          </div>
          <label>
            <Search size={18} />
            <input
              aria-label="بحث بالأقسام"
              placeholder="ابحث عن قسم"
              value={search}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {buttons.filter((_, i) =>
            normalize(items[i][1]).includes(normalize(search)),
          )}
          {items.every(
            ([, v]) => !normalize(v).includes(normalize(search)),
          ) && <p>ما لكينا قسم بهذا الاسم.</p>}
          {firebaseUser && (
            <button
              onClick={() => {
                menu.current?.close();
                logout();
              }}
            >
              <LogOut size={18} /> تسجيل الخروج
            </button>
          )}
        </dialog>
        {notice && (
          <NotificationCenterModal isOpen onClose={() => open(false)} />
        )}
      </div>
    </header>
  );
}
