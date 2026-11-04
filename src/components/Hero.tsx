import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useMusic } from '../context/MusicContext';
import { CountdownTimer } from './CountdownTimer';
import { formatSongDuration } from '../services/musicLibrary';
import { fetchTelegramBotServerStatus } from '../services/telegramAndAnnouncementsService';
import {
  GraduationCap,
  Shirt,
  Wallet,
  Users,
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Sparkles,
  User,
  Send,
  Instagram,
  ShieldCheck,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';

export const Hero: React.FC = () => {
  const {
    navigateTo,
    currentUser,
    isAdmin,
    isModerator,
    eventConfig,
    scrubStudents,
  } = useApp();

  const {
    songs,
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    toggleMute,
    setIsPlaylistOpen,
  } = useMusic();

  const [botUsername, setBotUsername] = useState<string>('');
  const [isMusicBoxOpen, setIsMusicBoxOpen] = useState<boolean>(true);

  useEffect(() => {
    fetchTelegramBotServerStatus()
      .then((st) => {
        if (st?.botUsername) setBotUsername(st.botUsername);
      })
      .catch(() => {});
  }, []);

  // Real Non-Repetitive Statistics from Cohort Database
  const activeStudents = scrubStudents.filter((s) => s.status === 'active');
  const activeStudentsCount = activeStudents.length || 244;
  const participatingScrubCount = activeStudents.filter(
    (s) =>
      (s.verifiedPaidIQD || 0) > 0 ||
      s.paymentStatus === 'completed' ||
      s.paymentStatus === 'partial'
  ).length;

  const effectiveDuration =
    duration > 0 ? duration : currentSong?.durationSeconds || 0;

  const statCards = [
    {
      label: 'طلاب الدفعة',
      value: String(activeStudentsCount),
      Icon: GraduationCap,
      onClick: () => navigateTo('payments'),
    },
    {
      label: 'مشاركو السكراب',
      value: String(participatingScrubCount),
      Icon: Shirt,
      onClick: () => navigateTo('scrub_night'),
    },
    {
      label: 'رسم السكراب',
      value: '35K',
      Icon: Wallet,
      onClick: () => navigateTo('payments'),
    },
    {
      label: 'الشعب الدراسية',
      value: '4',
      Icon: Users,
      onClick: () => navigateTo('team'),
    },
  ];

  const telegramDirectLink = botUsername
    ? `https://t.me/${botUsername}?start=nursing2027`
    : undefined;

  return (
    <section
      className="relative overflow-hidden pt-3 pb-10 sm:pt-6 sm:pb-14 bg-gradient-to-b from-[#050B16] via-[#081326] to-[#050B16] border-b border-[#D4AF37]/25"
      dir="rtl"
    >
      {/* Ambient Golden Bokeh Particles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute top-8 right-1/4 w-72 h-72 bg-[#D4AF37]/10 rounded-full blur-[110px]" />
        <div className="absolute top-1/3 left-1/4 w-80 h-80 bg-[#2BC0B4]/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-12 right-1/3 w-72 h-72 bg-[#D4AF37]/12 rounded-full blur-[110px]" />
      </div>

      <div className="relative max-w-4xl mx-auto px-3 sm:px-6">
        {/* ================================================================= */}
        {/* 1. LUXURY TOP IDENTITY HEADER + GOLDEN CREST + ECG HEARTLINE      */}
        {/* ================================================================= */}
        <div className="relative z-20 flex items-center justify-between gap-3 pt-1 pb-3 sm:pb-5">
          {/* Right Side (RTL Start): Circular Metallic Gold Graduation & Stethoscope Emblem */}
          <div
            onClick={() => navigateTo('home')}
            className="cursor-pointer shrink-0 w-16 h-16 sm:w-22 sm:h-22 rounded-full p-0.5 bg-gradient-to-b from-[#F4DF96] via-[#D4AF37] to-[#9E7318] shadow-[0_8px_28px_rgba(0,0,0,0.8),0_0_22px_rgba(212,175,55,0.35)] hover:scale-105 transition-transform"
          >
            <img
              src="/assets/luxury-gold-emblem.png"
              alt="شعار تخرج دفعة التمريض 2027"
              className="w-full h-full rounded-full object-cover"
            />
          </div>

          {/* Center Title, Subtitle & Golden ECG Heartbeat */}
          <div className="flex-1 text-center space-y-1">
            <h1 className="text-xl sm:text-4xl md:text-5xl font-black text-white tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
              {eventConfig.brandName || 'تخرج دفعة التمريض 2027'}
            </h1>
            <p className="text-xs sm:text-lg font-extrabold text-[#E5C365] tracking-wide">
              حلم .. تعب .. وتخرج يليق بكم
            </p>

            {/* Golden ECG Heartbeat Pulse Line with Center Heart */}
            <div
              aria-hidden="true"
              className="flex items-center justify-center pt-0.5"
            >
              <svg
                viewBox="0 0 280 34"
                fill="none"
                className="w-44 sm:w-64 h-6 text-[#D4AF37]"
              >
                <path
                  d="M10 18 H88 L96 10 L103 25 L110 6 L117 26 L123 18 H128"
                  stroke="url(#goldEcgLeft)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Center Golden Heart */}
                <path
                  d="M140 27 C140 27 128 19 128 11.5 C128 7.5 131.2 5 134.8 5 C137.2 5 139.1 6.3 140 8.2 C140.9 6.3 162.8 5 145.2 5 C148.8 5 152 7.5 152 11.5 C152 19 140 27 140 27 Z"
                  stroke="#E5C365"
                  strokeWidth="1.8"
                  fill="rgba(212, 175, 55, 0.12)"
                />
                <path
                  d="M152 18 H157 L163 11 L170 25 L177 8 L184 22 L191 18 H270"
                  stroke="url(#goldEcgRight)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <defs>
                  <linearGradient id="goldEcgLeft" x1="10" y1="18" x2="128" y2="18" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#D4AF37" stopOpacity="0" />
                    <stop offset="100%" stopColor="#E5C365" stopOpacity="1" />
                  </linearGradient>
                  <linearGradient id="goldEcgRight" x1="152" y1="18" x2="270" y2="18" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#E5C365" stopOpacity="1" />
                    <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </div>

          {/* Left Side (RTL End): Quick Instagram & Portal Badge */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <a
              href={eventConfig.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="انستغرام الدفعة @uofaon.1"
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-[#0E1E3A] to-[#060E1D] border-[1.5px] border-[#D4AF37]/65 text-[#E5C365] hover:text-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.75)] transition-all hover:scale-105"
            >
              <Instagram className="w-5 h-5" />
            </a>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 2. CINEMATIC PHOTOGRAPHIC GRADUATION & NURSING SCENE              */}
        {/* ================================================================= */}
        <div className="relative mx-auto max-w-2xl rounded-3xl overflow-hidden border border-[#D4AF37]/30 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
          <img
            src="/assets/luxury-hero-scene.png"
            alt="قبعة التخرج والسماعة الطبية والشهادة الملفوفة بالوشاح التركوازي — دفعة التمريض 2027"
            className="w-full h-48 sm:h-68 md:h-76 object-cover object-center block"
          />
          {/* Top & Bottom Vignette Gradients for Seamless Blending */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#050B16]/75 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#050B16] via-[#050B16]/65 to-transparent"
          />
        </div>

        {/* ================================================================= */}
        {/* 3. DOMINANT METALLIC GOLD COUNTDOWN TIMER                         */}
        {/* ================================================================= */}
        <div className="relative z-20 -mt-10 sm:-mt-12">
          <CountdownTimer />
        </div>

        {/* ================================================================= */}
        {/* 4. FOUR LUXURY NON-REPETITIVE COHORT STAT CARDS                   */}
        {/* ================================================================= */}
        <div className="relative z-20 max-w-2xl mx-auto mt-3 sm:mt-4 grid grid-cols-4 gap-2 sm:gap-3.5">
          {statCards.map((card, idx) => {
            const CardIcon = card.Icon;
            return (
              <button
                key={idx}
                type="button"
                onClick={card.onClick}
                className="group relative flex flex-col items-center justify-between py-3 sm:py-4 px-2 sm:px-3 rounded-[22px] bg-gradient-to-b from-[#102242]/95 via-[#09152B]/98 to-[#050C1A]/99 border-[1.5px] border-[#D4AF37]/50 hover:border-[#E5C365] shadow-[0_12px_30px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(243,220,139,0.25)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
              >
                {/* Golden Icon */}
                <div className="text-[#E5C365] mb-1.5 group-hover:scale-110 transition-transform">
                  <CardIcon className="w-5 h-5 sm:w-6 sm:h-6 stroke-[1.8]" />
                </div>

                {/* Clear Bold Stat Number */}
                <span className="text-xl sm:text-3xl font-black text-white font-mono leading-none tracking-tight">
                  {card.value}
                </span>

                {/* Arabic Stat Label */}
                <span className="text-[10px] sm:text-xs font-extrabold text-[#E8EEF2] mt-1.5 truncate max-w-full">
                  {card.label}
                </span>

                {/* Bottom Metallic Gold Underline Accent */}
                <span className="w-10 sm:w-14 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mt-2 opacity-85" />
              </button>
            );
          })}
        </div>

        {/* ================================================================= */}
        {/* 5. LUXURY EMBEDDED «أغاني التخرج» MUSIC PLAYER CARD (COLLAPSIBLE) */}
        {/* ================================================================= */}
        <div className="relative z-20 max-w-2xl mx-auto mt-4 sm:mt-5">
          <div className="relative rounded-[26px] p-[1.8px] bg-gradient-to-r from-[#E5C365] via-[#B88B28] to-[#E5C365] shadow-[0_18px_48px_rgba(0,0,0,0.88),0_0_32px_rgba(212,175,55,0.22)]">
            <div className="relative rounded-[24px] bg-gradient-to-b from-[#0B1A34]/98 via-[#071225]/99 to-[#050B18]/99 px-3.5 sm:px-6 py-3.5 sm:py-4 overflow-hidden transition-all duration-300">
              {/* Top Row: Section Title "أغاني التخرج" with Open/Close Toggle */}
              <div
                className={`flex items-center justify-between gap-2 ${
                  isMusicBoxOpen ? 'border-b border-[#D4AF37]/25 pb-2.5 mb-3' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsMusicBoxOpen((prev) => !prev)}
                  className="flex items-center gap-2 text-right cursor-pointer group"
                  title={isMusicBoxOpen ? 'إغلاق خانة الموسيقى' : 'فتح خانة الموسيقى'}
                >
                  <div className="w-8 h-8 rounded-full bg-[#0E1E3C] border border-[#D4AF37]/60 flex items-center justify-center text-[#E5C365] shadow-md group-hover:scale-105 transition-transform">
                    <Music className={`w-4 h-4 ${isPlaying ? 'animate-pulse' : ''}`} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-xl font-black text-white tracking-tight flex items-center gap-1.5">
                      <span>أغاني التخرج</span>
                      {!isMusicBoxOpen && currentSong && (
                        <span className="text-xs font-bold text-[#E5C365] truncate max-w-[140px] sm:max-w-[220px]">
                          • {currentSong.title}
                        </span>
                      )}
                    </h3>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {/* When collapsed, show a quick Play/Pause mini button */}
                  {!isMusicBoxOpen && (
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="w-8 h-8 rounded-full luxury-gold-gradient text-[#050B16] flex items-center justify-center shadow-md hover:scale-105 transition-transform cursor-pointer"
                      aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الأغنية'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsPlaylistOpen(true)}
                    className="text-[11px] sm:text-xs font-extrabold text-[#E5C365] hover:text-white px-2.5 sm:px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 transition-colors cursor-pointer"
                  >
                    المكتبة ({songs.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMusicBoxOpen((prev) => !prev)}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-[#D4AF37]/40 text-[#E5C365] hover:text-white text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer"
                    aria-expanded={isMusicBoxOpen}
                    aria-label={isMusicBoxOpen ? 'إغلاق خانة الموسيقى' : 'فتح خانة الموسيقى'}
                  >
                    <span>{isMusicBoxOpen ? 'إغلاق' : 'فتح'}</span>
                    {isMusicBoxOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Collapsible Body */}
              {isMusicBoxOpen && (
                <div className="animate-in fade-in duration-200">
                  {/* Middle Row: Studio Headphones (Right) + Song Info + Brushed Gold Controls + Treble Clef (Left) */}
                  <div className="flex items-center justify-between gap-2 sm:gap-4">
                    {/* Right Visual (RTL Start): Studio Headphones & Soundwave Illustration */}
                    <div
                      onClick={() => setIsPlaylistOpen(true)}
                      className="hidden xs:flex flex-col items-center justify-center shrink-0 cursor-pointer group"
                      title="فتح مكتبة أغاني التخرج"
                    >
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-b from-[#13284C] to-[#081326] border border-[#D4AF37]/45 flex items-center justify-center shadow-lg">
                        <svg
                          viewBox="0 0 64 64"
                          fill="none"
                          className="w-10 h-10 sm:w-12 sm:h-12"
                        >
                          <path
                            d="M14 34V30C14 19.5 22.1 11 32 11C41.9 11 50 19.5 50 30V34"
                            stroke="url(#headphoneBand)"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                          />
                          <rect
                            x="9"
                            y="31"
                            width="9"
                            height="18"
                            rx="4.5"
                            fill="url(#earCup)"
                            stroke="#E5C365"
                            strokeWidth="1.5"
                          />
                          <rect
                            x="46"
                            y="31"
                            width="9"
                            height="18"
                            rx="4.5"
                            fill="url(#earCup)"
                            stroke="#E5C365"
                            strokeWidth="1.5"
                          />
                          <path
                            d="M25 40L28 34L32 45L36 32L39 40"
                            stroke="#E5C365"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <defs>
                            <linearGradient id="headphoneBand" x1="14" y1="11" x2="50" y2="34" gradientUnits="userSpaceOnUse">
                              <stop offset="0%" stopColor="#F3DC8B" />
                              <stop offset="50%" stopColor="#CBD5E1" />
                              <stop offset="100%" stopColor="#D4AF37" />
                            </linearGradient>
                            <linearGradient id="earCup" x1="0" y1="31" x2="0" y2="49" gradientUnits="userSpaceOnUse">
                              <stop offset="0%" stopColor="#E2E8F0" />
                              <stop offset="100%" stopColor="#64748B" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </div>
                    </div>

                    {/* Center: Song Title & Subtitle (Clickable to open playlist) */}
                    <div
                      onClick={() => setIsPlaylistOpen(true)}
                      className="flex-1 min-w-0 text-right cursor-pointer px-1"
                    >
                      <div className="text-sm sm:text-lg font-black text-white truncate hover:text-[#E5C365] transition-colors">
                        {currentSong ? currentSong.title : 'مكتبة أغاني التخرج'}
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-300 truncate mt-0.5">
                        {currentSong
                          ? currentSong.artist || 'أغاني دفعة التمريض 2027'
                          : 'اضغط هنا لاختيار أغنية ...'}
                      </div>
                    </div>

                    {/* Left Side Controls (Prev, Metallic Gold Play/Pause Circle, Next) + Golden Treble Clef */}
                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0" dir="ltr">
                      <button
                        type="button"
                        onClick={playPrevious}
                        disabled={songs.length === 0}
                        className="p-1.5 text-[#E5C365] hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                        aria-label="الأغنية السابقة"
                      >
                        <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                      </button>

                      <button
                        type="button"
                        onClick={togglePlayPause}
                        className="w-11 h-11 sm:w-13 sm:h-13 rounded-full luxury-gold-gradient border border-[#FFF3C4]/80 shadow-[0_6px_20px_rgba(212,175,55,0.45)] flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الأغنية'}
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5 sm:w-6 sm:h-6 text-[#050B16] fill-current" />
                        ) : (
                          <Play className="w-5 h-5 sm:w-6 sm:h-6 text-[#050B16] fill-current ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={playNext}
                        disabled={songs.length === 0}
                        className="p-1.5 text-[#E5C365] hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                        aria-label="الأغنية التالية"
                      >
                        <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                      </button>

                      {/* Decorative Golden Treble Clef Emblem */}
                      <div
                        aria-hidden="true"
                        className="hidden sm:flex items-center justify-center pl-1 text-3xl font-serif luxury-gold-text select-none"
                      >
                        𝄞
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Progress Scrubber + 00:00 Timestamps + Golden Volume Button */}
                  <div className="flex items-center gap-2.5 sm:gap-3 mt-3.5 pt-2 border-t border-white/10" dir="ltr">
                    <span className="text-[11px] font-mono font-bold text-white w-9 text-left shrink-0">
                      {formatSongDuration(currentTime)}
                    </span>

                    <input
                      type="range"
                      min={0}
                      max={effectiveDuration > 0 ? effectiveDuration : 100}
                      step={1}
                      value={Math.min(
                        currentTime,
                        effectiveDuration > 0 ? effectiveDuration : 100
                      )}
                      onChange={(e) => seekTo(Number(e.target.value))}
                      aria-label="شريط تقدم الأغنية"
                      className="flex-1 h-1.5 rounded-lg appearance-none bg-white/20 accent-[#D4AF37] cursor-pointer"
                    />

                    <span className="text-[11px] font-mono font-bold text-white w-9 text-right shrink-0">
                      {formatSongDuration(effectiveDuration)}
                    </span>

                    <button
                      type="button"
                      onClick={toggleMute}
                      className="w-7 h-7 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/60 flex items-center justify-center text-[#E5C365] hover:text-white transition-colors cursor-pointer shrink-0"
                      aria-label={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 6. QUICK PORTAL ACTIONS & DIRECT TELEGRAM BOT SUBSCRIPTION        */}
        {/* ================================================================= */}
        <div className="relative z-20 max-w-2xl mx-auto mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (currentUser) {
                navigateTo(
                  isAdmin || isModerator ? 'admin_dashboard' : 'graduate_dashboard'
                );
              } else {
                navigateTo('login');
              }
            }}
            className="w-full py-3 px-4 rounded-2xl luxury-gold-gradient font-black text-xs flex items-center justify-center gap-2 shadow-lg hover:brightness-105 transition-all cursor-pointer"
          >
            <User className="w-4 h-4 shrink-0" />
            <span>
              {currentUser ? 'دخول لوحتي الشخصية' : 'تسجيل الدخول لحسابي'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('ai_trends_studio')}
            className="w-full py-3 px-4 rounded-2xl bg-[#0B1A34] hover:bg-[#11264B] text-[#E5C365] border border-[#D4AF37]/50 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>استوديو ترندات التخرج AI</span>
          </button>

          {telegramDirectLink ? (
            <a
              href={telegramDirectLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-2xl bg-[#0F2942] hover:bg-[#163859] text-[#35D6C5] border border-[#2BC0B4]/50 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>اشترك ببوت الإشعارات (Start)</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('announcements')}
              className="w-full py-3 px-4 rounded-2xl bg-[#0F2942] hover:bg-[#163859] text-[#35D6C5] border border-[#2BC0B4]/50 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>الإعلانات وإشعارات Telegram</span>
            </button>
          )}
        </div>

        {/* Bottom Golden ECG Heartbeat & Turquoise Ribbon Wave Divider */}
        <div
          aria-hidden="true"
          className="relative z-10 max-w-2xl mx-auto pt-5 flex flex-col items-center justify-center"
        >
          <svg
            viewBox="0 0 320 36"
            fill="none"
            className="w-52 sm:w-72 h-7 text-[#D4AF37]"
          >
            <path
              d="M10 18 H108 L116 10 L123 25 L130 6 L137 26 L143 18 H148"
              stroke="url(#bottomGoldLeft)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M160 27 C160 27 148 19 148 11.5 C148 7.5 151.2 5 154.8 5 C157.2 5 159.1 6.3 160 8.2 C160.9 6.3 162.8 5 165.2 5 C168.8 5 172 7.5 172 11.5 C172 19 160 27 160 27 Z"
              stroke="#E5C365"
              strokeWidth="1.8"
              fill="rgba(212, 175, 55, 0.14)"
            />
            <path
              d="M172 18 H177 L183 11 L190 25 L197 8 L204 22 L211 18 H310"
              stroke="url(#bottomGoldRight)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <defs>
              <linearGradient id="bottomGoldLeft" x1="10" y1="18" x2="148" y2="18" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0" />
                <stop offset="100%" stopColor="#E5C365" stopOpacity="1" />
              </linearGradient>
              <linearGradient id="bottomGoldRight" x1="172" y1="18" x2="310" y2="18" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E5C365" stopOpacity="1" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>

          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>منصة تنظيم شؤون طلاب دفعة التمريض 2027</span>
          </div>
        </div>
      </div>
    </section>
  );
};
