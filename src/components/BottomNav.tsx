import React from 'react';
import { useApp, PageRoute } from '../context/AppContext';
import {
  Home,
  ClipboardList,
  Image as ImageIcon,
  Music,
  Sparkles,
  User,
  ShieldAlert,
} from 'lucide-react';

export const BottomNav: React.FC = () => {
  const {
    currentPage,
    navigateTo,
    currentUser,
    canManageContent,
    isAdmin,
    isModerator,
  } = useApp();

  // Ordered RTL from Right to Left matching the reference image:
  // الرئيسية | الدفعات | المعرض | الأغاني | استوديو AI | حسابي
  const navItems = [
    {
      key: 'home',
      label: 'الرئيسية',
      icon: Home,
      isActive: currentPage === 'home',
      onClick: () => {
        navigateTo('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      key: 'cohorts',
      label: 'الدفعات',
      icon: ClipboardList,
      isActive: currentPage === 'payments',
      onClick: () => {
        navigateTo('payments');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      key: 'gallery',
      label: 'المعرض',
      icon: ImageIcon,
      isActive:
        currentPage === 'gallery' ||
        currentPage === 'events' ||
        currentPage === 'scrub_night' ||
        currentPage === 'official_grad',
      onClick: () => {
        navigateTo('gallery');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      key: 'music',
      label: 'الأغاني',
      icon: Music,
      isActive: currentPage === 'music',
      onClick: () => {
        navigateTo('music');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      key: 'studio',
      label: 'استوديو AI',
      icon: Sparkles,
      isActive:
        currentPage === 'ai_trends_studio' || currentPage === 'graduation_studio',
      onClick: () => {
        navigateTo('ai_trends_studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      key: 'auth',
      label: currentUser ? 'حسابي' : 'الدخول',
      icon:
        currentUser && (isAdmin || isModerator || canManageContent)
          ? ShieldAlert
          : User,
      isActive:
        currentPage === 'login' ||
        currentPage === 'register' ||
        currentPage === 'graduate_dashboard' ||
        currentPage === 'admin_dashboard',
      onClick: () => {
        navigateTo(
          (currentUser
            ? isAdmin || isModerator || canManageContent
              ? 'admin_dashboard'
              : 'graduate_dashboard'
            : 'login') as PageRoute
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
  ];

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-50 px-2 sm:px-6 pb-2 sm:pb-3.5 pt-1 select-none pointer-events-none no-print"
      style={{ paddingBottom: 'max(0.55rem, env(safe-area-inset-bottom))' }}
      dir="rtl"
    >
      <nav
        aria-label="التنقل السفلي الرئيسي"
        className="pointer-events-auto mx-auto max-w-xl rounded-[28px] p-1.5 bg-gradient-to-b from-[#0C1933]/96 via-[#081224]/98 to-[#050B16]/99 backdrop-blur-2xl border-[1.5px] border-[#D4AF37]/65 shadow-[0_16px_48px_rgba(0,0,0,0.92),0_0_28px_rgba(212,175,55,0.22)] transition-all duration-300"
      >
        <div className="grid grid-cols-6 items-center divide-x divide-x-reverse divide-[#D4AF37]/20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.isActive;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-[22px] transition-all duration-300 active:scale-95 cursor-pointer ${
                  active
                    ? 'luxury-gold-gradient border border-[#FFF3C4]/80 shadow-[0_6px_22px_rgba(212,175,55,0.45)]'
                    : 'text-[#F4F8FC]/90 hover:text-[#E5C365] hover:bg-white/5 border border-transparent'
                }`}
              >
                {/* Glowing Golden Orb Indicator Above Active Tab */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-3 w-3 h-3 rounded-full bg-gradient-to-b from-[#FFF3C4] to-[#D4AF37] shadow-[0_0_12px_#E5C365]"
                  />
                )}

                <div
                  className={`w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center transition-transform duration-300 ${
                    active ? 'scale-105' : 'group-hover:scale-105'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 sm:w-5 sm:h-5 transition-colors ${
                      active ? 'text-[#050B16] stroke-[2.4]' : 'text-current stroke-[1.8]'
                    }`}
                  />
                </div>

                <span
                  className={`text-[10px] sm:text-xs tracking-tight mt-1 truncate max-w-full transition-colors ${
                    active
                      ? 'font-black text-[#050B16]'
                      : 'font-extrabold text-[#F4F8FC]/90'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
