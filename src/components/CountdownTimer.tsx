import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  Clock,
  Sparkles,
  Calendar,
  MapPin,
  Hourglass,
} from 'lucide-react';

// Fixed Event Configuration Source of Truth:
// Date: 2026-12-12 | Time: 09:00:00 AM | Iraq Time (UTC+03:00)
const FIXED_EVENT_DATE = '2026-12-12';
const FIXED_EVENT_TIME = '09:00:00';
const FIXED_IRAQ_ISO = '2026-12-12T09:00:00+03:00';
const FIXED_TARGET_TIMESTAMP = new Date(FIXED_IRAQ_ISO).getTime();

interface CountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isCompleted: boolean;
}

function parseIraqTargetTimestamp(dateInput?: string, timeInput?: string): number {
  const rawDate = (dateInput || FIXED_EVENT_DATE).trim();
  const rawTime = (timeInput || FIXED_EVENT_TIME).trim();

  let year = 2026;
  let month = 12;
  let day = 12;

  const isoDateMatch = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const slashDateMatch = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (isoDateMatch) {
    year = Number(isoDateMatch[1]);
    month = Number(isoDateMatch[2]);
    day = Number(isoDateMatch[3]);
  } else if (slashDateMatch) {
    day = Number(slashDateMatch[1]);
    month = Number(slashDateMatch[2]);
    year = Number(slashDateMatch[3]);
  }

  let hours = 9;
  let minutes = 0;
  let seconds = 0;

  const timeMatch = rawTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|am|pm)?$/);
  if (timeMatch) {
    hours = Number(timeMatch[1]);
    minutes = Number(timeMatch[2]);
    seconds = timeMatch[3] ? Number(timeMatch[3]) : 0;
    const meridiem = timeMatch[4]?.toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  }

  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hours).padStart(2, '0');
  const min = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const iraqIso = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+03:00`;
  const parsedMs = new Date(iraqIso).getTime();

  if (Number.isNaN(parsedMs)) {
    return FIXED_TARGET_TIMESTAMP;
  }
  return parsedMs;
}

function calculateRemainingTime(targetMs: number): CountdownState {
  const nowMs = Date.now();
  const difference = targetMs - nowMs;

  if (difference <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isCompleted: true,
    };
  }

  const days = Math.max(0, Math.floor(difference / (1000 * 60 * 60 * 24)));
  const hours = Math.max(0, Math.floor((difference / (1000 * 60 * 60)) % 24));
  const minutes = Math.max(0, Math.floor((difference / (1000 * 60)) % 60));
  const seconds = Math.max(0, Math.floor((difference / 1000) % 60));

  return {
    days,
    hours,
    minutes,
    seconds,
    isCompleted: false,
  };
}

export const CountdownTimer: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { eventConfig } = useApp();

  const targetDateStr = eventConfig?.countdownDate || FIXED_EVENT_DATE;
  const targetTimeStr = eventConfig?.countdownTime || FIXED_EVENT_TIME;
  const targetTimestamp = parseIraqTargetTimestamp(targetDateStr, targetTimeStr);

  const [timeLeft, setTimeLeft] = useState<CountdownState>(() =>
    calculateRemainingTime(targetTimestamp)
  );

  useEffect(() => {
    const updateCountdown = () => {
      setTimeLeft(calculateRemainingTime(targetTimestamp));
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [targetTimestamp]);

  // 4 Columns ordered in RTL: الأيام | الساعات | الدقائق | الثواني
  const timeUnits = [
    {
      label: 'الأيام',
      value: timeLeft.days,
      Icon: Calendar,
    },
    {
      label: 'الساعات',
      value: timeLeft.hours,
      Icon: Hourglass,
    },
    {
      label: 'الدقائق',
      value: timeLeft.minutes,
      Icon: Clock,
    },
    {
      label: 'الثواني',
      value: timeLeft.seconds,
      Icon: Calendar,
    },
  ];

  // Compact mode (used inside event sub-headers)
  if (compact) {
    if (timeLeft.isCompleted) {
      return (
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#091326] border border-[#D4AF37]/50 text-sm font-black text-[#E5C365]">
          <Sparkles className="w-4 h-4" />
          <span>بدأ الحفل</span>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center gap-2 text-center" dir="rtl">
        {timeUnits.map((unit, idx) => (
          <div
            key={idx}
            className="flex flex-col items-center bg-[#091326]/95 border border-[#D4AF37]/40 rounded-xl px-3 py-1.5 min-w-[62px] shadow-md"
          >
            <span className="text-base font-black font-mono leading-none text-[#E5C365]">
              {String(unit.value).padStart(2, '0')}
            </span>
            <span className="text-[10px] text-white font-bold mt-1">{unit.label}</span>
          </div>
        ))}
      </div>
    );
  }

  const venueName = eventConfig?.scrubVenue || 'مسرح تفاحة المصور — بغداد';
  const photographerName = eventConfig?.scrubPhotographer
    ? ` • المصور ${eventConfig.scrubPhotographer}`
    : '';

  // Target reached -> Display "بدأ الحفل" inside the luxury frame
  if (timeLeft.isCompleted) {
    return (
      <div className="relative mx-auto max-w-2xl pt-5 pb-4" dir="rtl">
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-b from-[#08152C] via-[#061022] to-[#040A16] border-[1.5px] border-[#D4AF37]/70 p-6 sm:p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.85),0_0_35px_rgba(212,175,55,0.28)]">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-[#E5C365] mb-3">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-2xl sm:text-4xl font-black text-[#E5C365] mb-2">
            بدأ الحفل
          </h2>
          <p className="text-xs sm:text-base text-white/90 font-bold max-w-xl mx-auto">
            مبارك لخريجي معهد التمريض (دفعة 2027) — نتمنى لكم يوماً خالداً يليق برسالة التمريض الإنسانية.
          </p>
        </div>
      </div>
    );
  }

  // Luxury Ornate Royal Navy & Metallic Champagne Gold Countdown Frame (Matching Reference Image)
  return (
    <div className="relative mx-auto max-w-2xl pt-5 pb-5 select-none" dir="rtl">
      {/* Top Floating Metallic Champagne Gold Ribbon Banner */}
      <div className="relative z-20 flex justify-center -mb-5">
        <div className="relative px-6 sm:px-10 py-2 sm:py-2.5 rounded-2xl bg-gradient-to-b from-[#F4DF96] via-[#D8B454] to-[#B68928] border border-[#FFF3C4]/80 shadow-[0_8px_24px_rgba(0,0,0,0.65),0_0_22px_rgba(212,175,55,0.45)]">
          {/* Decorative Side Diamonds on the Gold Ribbon */}
          <span
            aria-hidden="true"
            className="hidden xs:block absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 bg-[#D4AF37] border border-[#FFF3C4]/70"
          />
          <span
            aria-hidden="true"
            className="hidden xs:block absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 bg-[#D4AF37] border border-[#FFF3C4]/70"
          />
          <h2 className="text-sm sm:text-lg font-black text-[#061020] tracking-tight text-center drop-shadow-[0_1px_0_rgba(255,255,255,0.4)]">
            العد التنازلي لفعالية حفلة السكراب
          </h2>
        </div>
      </div>

      {/* Main Ornate Midnight Navy & Metallic Gold Box */}
      <div className="relative z-10 rounded-[26px] p-[2px] bg-gradient-to-b from-[#F0D78C] via-[#C99E36] to-[#E5C365] shadow-[0_20px_55px_rgba(0,0,0,0.88),0_0_38px_rgba(212,175,55,0.26)]">
        <div className="relative rounded-[24px] bg-gradient-to-b from-[#0A1831]/98 via-[#071224]/98 to-[#050C1A]/99 px-3 sm:px-8 pt-8 sm:pt-10 pb-8 sm:pb-9 overflow-hidden">
          {/* Inner Subtle Gold Hairline Frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 rounded-[18px] border border-[#D4AF37]/25"
          />

          {/* Ambient Golden Corner Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 right-1/4 w-48 h-24 bg-[#D4AF37]/15 rounded-full blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 left-1/4 w-48 h-24 bg-[#2BC0B4]/10 rounded-full blur-2xl"
          />

          {/* 4 Countdown Columns (الأيام | الساعات | الدقائق | الثواني) */}
          <div
            className="relative z-10 grid grid-cols-4 divide-x divide-x-reverse divide-[#D4AF37]/20 text-center"
            data-testid="graduation-countdown-grid"
          >
            {timeUnits.map((unit, index) => {
              const IconComp = unit.Icon;
              return (
                <div
                  key={index}
                  className="flex flex-col items-center justify-center px-1.5 sm:px-4 py-1"
                >
                  {/* Large Metallic Champagne Gold Number */}
                  <span
                    data-testid={`countdown-value-${index}`}
                    className="text-3xl sm:text-5xl md:text-6xl font-black font-serif tracking-tight leading-none luxury-gold-text drop-shadow-[0_4px_14px_rgba(212,175,55,0.32)]"
                  >
                    {String(unit.value).padStart(2, '0')}
                  </span>

                  {/* Golden Icon Underneath Number */}
                  <div className="mt-2.5 sm:mt-3 mb-1.5 text-[#E5C365] opacity-90">
                    <IconComp className="w-4 h-4 sm:w-5 sm:h-5 mx-auto stroke-[1.8]" />
                  </div>

                  {/* Arabic Label */}
                  <span className="text-xs sm:text-base font-extrabold text-white tracking-wide">
                    {unit.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Horizontal Gold Divider Line */}
          <div className="relative z-10 my-4 sm:my-5 h-[1px] w-4/5 mx-auto bg-gradient-to-r from-transparent via-[#D4AF37]/45 to-transparent" />

          {/* Venue Line Inside Frame */}
          <div className="relative z-10 flex items-center justify-center gap-1.5 text-xs sm:text-base font-bold text-[#F4F8FC]">
            <MapPin className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#E5C365] shrink-0" />
            <span>
              {venueName.includes('بغداد') ? venueName : `${venueName} — بغداد`}
              <span className="text-[#E5C365]/90 text-[11px] sm:text-xs font-semibold">
                {photographerName}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Floating Time Pill Overlapping Frame Bottom Border */}
      <div className="relative z-20 flex justify-center -mt-4">
        <div className="inline-flex items-center gap-2 px-5 sm:px-7 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-[#0B1933] to-[#050C1A] border-[1.5px] border-[#D4AF37]/80 shadow-[0_8px_22px_rgba(0,0,0,0.85),0_0_16px_rgba(212,175,55,0.3)] text-xs sm:text-sm font-extrabold text-white">
          <Clock className="w-4 h-4 text-[#E5C365]" />
          <span>التوقيت 09:00 صباحاً</span>
          <span className="text-[10px] text-[#E5C365] font-bold">• 12/12/2026</span>
        </div>
      </div>
    </div>
  );
};
