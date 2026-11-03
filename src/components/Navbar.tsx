import React, { useState, useEffect } from 'react';
import { useApp, PageRoute } from '../context/AppContext';
import {
  Menu,
  X,
  User,
  LogOut,
  ShieldAlert,
  Instagram,
  Home,
  GraduationCap,
  CalendarDays,
  Image as ImageIcon,
  LogIn,
  Bell,
  Sparkles,
  Music,
  Megaphone,
} from 'lucide-react';
import { NotificationCenterModal } from './NotificationCenterModal';
import { subscribeToNotifications } from '../services/notificationService';

export const Navbar: React.FC = () => {
  const {
    currentPage,
    navigateTo,
    currentUser,
    firebaseUser,
    isAdmin,
    isModerator,
    canManageContent,
    logout,
    eventConfig,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const currentUid = firebaseUser?.uid || currentUser?.id || 'guest_user';
  const isStaff = Boolean(isAdmin || isModerator);

  useEffect(() => {
    const unsub = subscribeToNotifications(currentUid, isStaff, (items) => {
      const unread = items.filter((n) => !n.isRead).length;
      setUnreadCount(unread);
    });
    return () => unsub();
  }, [currentUid, isStaff]);

  const navLinks = [
    {
      key: 'home',
      label: 'الرئيسية',
      icon: Home,
      isActive: currentPage === 'home',
      onClick: () => {
        navigateTo('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'cohorts',
      label: 'الدفعات',
      icon: GraduationCap,
      isActive: currentPage === 'payments',
      onClick: () => {
        navigateTo('payments');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'events',
      label: 'الحفلات',
      icon: CalendarDays,
      isActive:
        currentPage === 'events' ||
        currentPage === 'scrub_night' ||
        currentPage === 'official_grad',
      onClick: () => {
        navigateTo('events');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'gallery',
      label: 'المعرض',
      icon: ImageIcon,
      isActive: currentPage === 'gallery',
      onClick: () => {
        navigateTo('gallery');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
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
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'announcements',
      label: 'الإعلانات',
      icon: Megaphone,
      isActive: currentPage === 'announcements',
      onClick: () => {
        navigateTo('announcements');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'ai_trends_studio',
      label: 'استوديو ترندات AI',
      icon: Sparkles,
      isActive: currentPage === 'ai_trends_studio',
      onClick: () => {
        navigateTo('ai_trends_studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
    {
      key: 'graduation_studio',
      label: 'استوديو التخرج',
      icon: GraduationCap,
      isActive: currentPage === 'graduation_studio',
      onClick: () => {
        navigateTo('graduation_studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setMobileMenuOpen(false);
      },
    },
  ];

  return (
    <header
      className="sticky top-0 z-50 border-b border-[#D4AF37]/30 bg-[#050B16]/94 backdrop-blur-2xl shadow-[0_8px_30px_rgba(0,0,0,0.8)]"
      dir="rtl"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20 gap-2">
          {/* Logo & Brand Name */}
          <div
            onClick={() => {
              navigateTo('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 sm:gap-3.5 cursor-pointer group min-w-0"
          >
            <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full p-0.5 bg-gradient-to-b from-[#F4DF96] via-[#D4AF37] to-[#9E7318] shadow-[0_4px_16px_rgba(212,175,55,0.3)] shrink-0 overflow-hidden">
              <img
                src="/assets/luxury-gold-emblem.png"
                alt="شعار تخرج دفعة التمريض 2027"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-black text-sm sm:text-lg tracking-tight text-white group-hover:text-[#E5C365] transition-colors truncate">
                  {eventConfig.brandName || 'تخرج دفعة التمريض 2027'}
                </span>
                <span className="hidden xs:inline-block px-2 py-0.5 text-[10px] font-black rounded-full bg-[#D4AF37]/15 text-[#E5C365] border border-[#D4AF37]/40 shrink-0">
                  2027
                </span>
              </div>
              <span className="text-[11px] sm:text-xs text-[#E5C365]/90 font-bold truncate">
                حلم .. تعب .. وتخرج يليق بكم
              </span>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={item.onClick}
                  className={`px-3 py-2 rounded-xl text-xs xl:text-sm font-extrabold transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                    item.isActive
                      ? 'bg-[#D4AF37]/20 text-[#E5C365] border border-[#D4AF37]/50 shadow-sm'
                      : 'text-[#E8EEF2]/85 hover:text-[#E5C365] hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop User Actions & Circular Gold-Rimmed Notification Bell */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setIsNotificationOpen(true)}
              className="relative w-10 h-10 rounded-full bg-gradient-to-b from-[#0E1E3A] to-[#060E1D] hover:border-[#E5C365] text-[#E5C365] border-[1.5px] border-[#D4AF37]/60 flex items-center justify-center shadow-md transition-all cursor-pointer"
              title="مركز الإشعارات والتنبيهات"
              aria-label="الإشعارات"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-lg border border-[#050B16]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <a
              href={eventConfig.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-10 h-10 rounded-full bg-gradient-to-b from-[#0E1E3A] to-[#060E1D] hover:border-[#E5C365] text-[#E5C365] border-[1.5px] border-[#D4AF37]/60 flex items-center justify-center shadow-md transition-all"
              title="حساب الدفعة على الإنستغرام @uofaon.1"
              aria-label="Instagram @uofaon.1"
            >
              <Instagram className="w-4 h-4" />
            </a>

            {currentUser ? (
              <div className="flex items-center gap-2">
                {(isAdmin || isModerator || canManageContent) && (
                  <button
                    onClick={() => navigateTo('admin_dashboard')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                      currentPage === 'admin_dashboard'
                        ? 'luxury-gold-gradient shadow-lg'
                        : 'bg-[#D4AF37]/15 text-[#E5C365] border border-[#D4AF37]/45 hover:bg-[#D4AF37]/25'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{isAdmin ? 'لوحة الإدارة' : 'لوحة الإشراف'}</span>
                  </button>
                )}

                <button
                  onClick={() => navigateTo('graduate_dashboard')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    currentPage === 'graduate_dashboard'
                      ? 'luxury-gold-gradient border-[#FFF3C4] font-black'
                      : 'bg-[#091326] text-white border-[#D4AF37]/40 hover:border-[#E5C365]'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-current" />
                  <span>حسابي ({currentUser.fullName.split(' ')[0]})</span>
                </button>

                <button
                  onClick={() => logout()}
                  title="تسجيل الخروج"
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigateTo('login')}
                className="px-4 py-2.5 rounded-xl text-xs font-black luxury-gold-gradient hover:brightness-105 transition-all shadow-lg cursor-pointer flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </button>
            )}
          </div>

          {/* Mobile Circular Gold-Rimmed Notification Bell & Menu Buttons (Matching Reference Image Top-Left) */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={() => setIsNotificationOpen(true)}
              className="relative w-10 h-10 rounded-full bg-gradient-to-b from-[#0E1E3A] to-[#060E1D] text-[#E5C365] border-[1.5px] border-[#D4AF37]/65 flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)]"
              aria-label="الإشعارات"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border border-[#050B16]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="w-10 h-10 rounded-full bg-gradient-to-b from-[#0E1E3A] to-[#060E1D] border-[1.5px] border-[#D4AF37]/65 text-white hover:text-[#E5C365] flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] focus:outline-none"
              aria-label="القائمة الرئيسية"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#071122]/98 border-b border-[#D4AF37]/35 px-4 pt-3 pb-5 space-y-2.5 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={item.onClick}
                  className={`flex items-center gap-2 px-3.5 py-3 rounded-xl text-xs font-extrabold text-right transition-all ${
                    item.isActive
                      ? 'luxury-gold-gradient shadow-md'
                      : 'bg-[#0B1830]/90 text-[#E8EEF2] border border-[#D4AF37]/25 hover:border-[#D4AF37]/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      item.isActive ? 'text-[#050B16]' : 'text-[#E5C365]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#D4AF37]/20">
            {currentUser ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0B1830] border border-[#D4AF37]/30">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 text-[#E5C365] flex items-center justify-center font-bold text-xs">
                      {currentUser.fullName.charAt(0)}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{currentUser.fullName}</div>
                      <div className="text-[10px] text-[#E5C365]">{currentUser.studentId}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                    }}
                    className="text-xs text-rose-400 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>خروج</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      navigateTo('graduate_dashboard');
                      setMobileMenuOpen(false);
                    }}
                    className="py-2.5 px-3 rounded-xl text-xs font-black bg-[#2BC0B4] text-[#050B16] text-center"
                  >
                    بوابة الخريج
                  </button>
                  {(isAdmin || isModerator || canManageContent) && (
                    <button
                      onClick={() => {
                        navigateTo('admin_dashboard');
                        setMobileMenuOpen(false);
                      }}
                      className="py-2.5 px-3 rounded-xl text-xs font-black luxury-gold-gradient text-center"
                    >
                      {isAdmin ? 'لوحة الإدارة' : 'لوحة الإشراف'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                onClick={() => {
                  navigateTo('login');
                  setMobileMenuOpen(false);
                }}
                className="w-full py-3 rounded-xl text-xs font-black luxury-gold-gradient text-center"
              >
                تسجيل الدخول إلى حسابي
              </button>
            )}
          </div>
        </div>
      )}

      <NotificationCenterModal
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
    </header>
  );
};
