import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Announcement } from '../types';
import { formatArabicDate } from '../services/storage';
import {
  filterAnnouncementsForViewer,
  getAnnouncementAudienceLabelArabic,
} from '../services/telegramAndAnnouncementsService';
import {
  Bell,
  Calendar,
  Sparkles,
  ArrowLeft,
  X,
  Film,
  Play,
  CheckCircle2,
  Eye,
  Users,
  ShieldCheck,
  Globe,
} from 'lucide-react';

export const AnnouncementsSection: React.FC<{ limit?: number }> = ({ limit }) => {
  const {
    announcements,
    currentUser,
    firebaseUser,
    isAdmin,
    isSuperAdmin,
    isModerator,
    markAnnouncementAsRead,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeModalAnn, setActiveModalAnn] = useState<Announcement | null>(null);
  const [markingReadId, setMarkingReadId] = useState<string | null>(null);

  const currentUid = firebaseUser?.uid || currentUser?.id || '';
  const isLoggedIn = Boolean(currentUid || currentUser);

  // Enforce MODULE 4 3-tier audience visibility rules
  const viewerVisibleAnnouncements = useMemo(() => {
    const viewerRole =
      isAdmin || isSuperAdmin
        ? 'admin'
        : isModerator
        ? 'moderator'
        : isLoggedIn
        ? 'student'
        : 'guest';
    const visible = filterAnnouncementsForViewer({
      announcements,
      viewerRole,
      includeDraftsAndArchived: false,
    });
    return [...visible].sort((a, b) => {
      const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
      if (orderDiff !== 0) return orderDiff;
      const dateA = a.publishDate || a.date || a.publishedAt || '';
      const dateB = b.publishDate || b.date || b.publishedAt || '';
      return dateB.localeCompare(dateA);
    });
  }, [announcements, isLoggedIn, isAdmin, isSuperAdmin, isModerator]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'all') return viewerVisibleAnnouncements;
    if (
      selectedCategory === 'general_audience' ||
      selectedCategory === 'students_audience' ||
      selectedCategory === 'supervisors_audience'
    ) {
      const targetAud =
        selectedCategory === 'general_audience'
          ? 'general'
          : selectedCategory === 'students_audience'
          ? 'students'
          : 'supervisors';
      return viewerVisibleAnnouncements.filter(
        (a) => (a.audienceType || 'general') === targetAud
      );
    }
    return viewerVisibleAnnouncements.filter((a) => a.category === selectedCategory);
  }, [viewerVisibleAnnouncements, selectedCategory]);

  const displayList = limit ? filtered.slice(0, limit) : filtered;

  const categories = useMemo(() => {
    const base = [
      { id: 'all', label: 'جميع الإعلانات المتاحة' },
      { id: 'general_audience', label: 'إعلانات عامة للجميع' },
    ];
    if (isLoggedIn) {
      base.push({ id: 'students_audience', label: 'إعلانات الطلاب المسجلين' });
    }
    if (isAdmin || isSuperAdmin || isModerator) {
      base.push({ id: 'supervisors_audience', label: 'إعلانات المشرفين والإدارة' });
    }
    base.push(
      { id: 'scrub_night', label: 'حفلة السكراب (12/12/2026)' },
      { id: 'official_grad', label: 'حفل تخرج 2027' },
      { id: 'urgent', label: 'تنبيهات هامة وعاجلة' }
    );
    return base;
  }, [isLoggedIn, isAdmin, isSuperAdmin, isModerator]);

  const handleMarkRead = async (annId: string) => {
    if (!currentUid) return;
    setMarkingReadId(annId);
    try {
      await markAnnouncementAsRead(annId);
    } finally {
      setMarkingReadId(null);
    }
  };

  return (
    <section className="py-8 sm:py-14 text-right">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-8 gap-3 sm:gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs text-[#D7B875] font-bold mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D7B875]" />
              <span>منصة تنظيم شؤون الدفعة — تخرج دفعة التمريض 2027</span>
            </div>
            <h2 className="text-xl sm:text-3xl font-black text-[#F4F8FC]">
              إعلانات وتنبيهات الدفعة وآخر المستجدات
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              نظام إعلانات ذكي ثلاثي المستويات: إعلانات عامة للجميع، إعلانات خاصة بالطلاب المسجلين، وإعلانات داخلية للمشرفين.
            </p>
          </div>

          {/* Filter Buttons */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all text-center truncate cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#35D6C2] text-[#0A0D12] font-extrabold shadow-md shadow-[#35D6C2]/20'
                    : 'bg-[#101B2C] text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {displayList.length === 0 ? (
          <div className="text-center py-12 rounded-2xl bg-[#101B2C]/60 border border-white/10">
            <Bell className="w-10 h-10 text-slate-400 mx-auto mb-3 opacity-50" />
            <h4 className="text-base font-bold text-[#F4F8FC] mb-1">لا توجد إعلانات مطابقة حالياً</h4>
            <p className="text-xs text-slate-400">سيتم نشر التحديثات فور إضافتها من قِبل فريق تنظيم الدفعة.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {displayList.map((ann) => {
              const hasVideo =
                ann.imageUrl &&
                (ann.imageUrl.includes('video') || ann.imageUrl.endsWith('.mp4'));
              const isUrgent = ann.category === 'urgent';
              const audience = ann.audienceType || 'general';
              const bodyText = ann.content || ann.description || '';
              const pubDate = ann.publishDate || ann.date || ann.publishedAt || '';
              const isReadByMe = Boolean(
                currentUid && Array.isArray(ann.readBy) && ann.readBy.includes(currentUid)
              );

              return (
                <div
                  key={ann.id}
                  className={`rounded-2xl bg-[#101B2C] border transition-all p-5 flex flex-col justify-between group shadow-xl ${
                    isUrgent
                      ? 'border-[#E85D65]/45 hover:border-[#E85D65]'
                      : audience === 'supervisors'
                      ? 'border-amber-500/40 hover:border-amber-500/70'
                      : audience === 'students'
                      ? 'border-indigo-400/40 hover:border-indigo-400/70'
                      : 'border-white/10 hover:border-[#35D6C2]/50'
                  }`}
                >
                  <div>
                    {/* Media Thumbnail preview if available */}
                    {ann.imageUrl && (
                      <div className="mb-4 rounded-xl overflow-hidden aspect-video bg-[#0A0D12] relative border border-white/5">
                        {hasVideo ? (
                          <div className="w-full h-full flex items-center justify-center bg-[#342A78]/60">
                            <Film className="w-10 h-10 text-[#D7B875] group-hover:scale-110 transition-transform" />
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white">
                                <Play className="w-5 h-5 ml-1 fill-white" />
                              </span>
                            </div>
                          </div>
                        ) : (
                          <img
                            src={ann.imageUrl}
                            alt={ann.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                      <span className="flex items-center gap-1 text-slate-400">
                        <Calendar className="w-3.5 h-3.5 text-[#35D6C2]" />
                        <span>{formatArabicDate(pubDate)}</span>
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* 3-Tier Audience Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold flex items-center gap-1 ${
                            audience === 'supervisors'
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : audience === 'students'
                              ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          {audience === 'supervisors' ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : audience === 'students' ? (
                            <Users className="w-3 h-3" />
                          ) : (
                            <Globe className="w-3 h-3" />
                          )}
                          <span>{getAnnouncementAudienceLabelArabic(audience)}</span>
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                            isUrgent
                              ? 'bg-[#E85D65]/15 border-[#E85D65]/40 text-[#E85D65]'
                              : ann.category === 'scrub_night'
                              ? 'bg-[#342A78]/60 border-indigo-400/40 text-indigo-200'
                              : 'bg-[#35D6C2]/15 border-[#35D6C2]/30 text-[#35D6C2]'
                          }`}
                        >
                          {ann.category === 'scrub_night'
                            ? 'حفلة السكراب'
                            : ann.category === 'official_grad'
                            ? 'حفل تخرج 2027'
                            : ann.category === 'urgent'
                            ? 'تنبيه عاجل'
                            : 'إعلان'}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-base font-extrabold text-[#F4F8FC] mb-2 group-hover:text-[#E5C365] transition-colors leading-snug">
                      {ann.title}
                    </h3>

                    <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed mb-3">
                      {bodyText}
                    </p>

                    {ann.linkUrl && (
                      <div className="mb-3">
                        <a
                          href={ann.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#E5C365] hover:underline"
                        >
                          <span>🔗 فتح الرابط المرفق</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}

                    {(ann.publisherName || ann.publishedBy) && (
                      <div className="text-[11px] text-slate-400 mb-3">
                        الناشر:{' '}
                        <strong className="text-[#E5C365]">
                          {ann.publisherName || ann.publishedBy}
                        </strong>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[#D4AF37]/20 pt-3 flex items-center justify-between gap-2">
                    <button
                      onClick={() => setActiveModalAnn(ann)}
                      className="flex items-center gap-1.5 text-xs font-extrabold text-[#E5C365] hover:text-white transition-colors py-1 cursor-pointer"
                    >
                      <span>قراءة المنشور والتفاصيل</span>
                      <ArrowLeft className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform" />
                    </button>

                    {isLoggedIn && (
                      <button
                        onClick={() => handleMarkRead(ann.id)}
                        disabled={isReadByMe || markingReadId === ann.id}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all ${
                          isReadByMe
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default'
                            : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{isReadByMe ? 'تمت القراءة' : 'تحديد كمقروء'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal for viewing announcement in detail */}
        {activeModalAnn && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-lg rounded-3xl bg-[#101827] border border-[#21D4C2]/30 p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
              <button
                onClick={() => setActiveModalAnn(null)}
                className="absolute top-4 left-4 p-1.5 rounded-lg text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-wrap items-center gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#21D4C2]/10 border border-[#21D4C2]/30 text-[#21D4C2] text-xs font-bold">
                  <Bell className="w-3.5 h-3.5" />
                  <span>{getAnnouncementAudienceLabelArabic(activeModalAnn.audienceType || 'general')}</span>
                </div>
                {Array.isArray(activeModalAnn.readBy) && activeModalAnn.readBy.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-300">
                    <Eye className="w-3 h-3 text-[#35D6C2]" />
                    <span>قرأه {activeModalAnn.readBy.length} عضو</span>
                  </span>
                )}
              </div>

              {activeModalAnn.imageUrl && (
                <div className="mb-4 rounded-2xl overflow-hidden max-h-60 bg-black flex items-center justify-center">
                  {activeModalAnn.imageUrl.includes('video') ||
                  activeModalAnn.imageUrl.endsWith('.mp4') ? (
                    <video src={activeModalAnn.imageUrl} controls className="max-h-56 w-auto" />
                  ) : (
                    <img
                      src={activeModalAnn.imageUrl}
                      alt={activeModalAnn.title}
                      className="max-h-56 w-auto object-contain"
                    />
                  )}
                </div>
              )}

              <h3 className="text-xl font-black text-white mb-2 leading-snug">
                {activeModalAnn.title}
              </h3>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#929BAA] mb-4 pb-3 border-b border-white/10">
                <Calendar className="w-3.5 h-3.5 text-[#21D4C2]" />
                <span>
                  تاريخ النشر:{' '}
                  {formatArabicDate(
                    activeModalAnn.publishDate ||
                      activeModalAnn.date ||
                      activeModalAnn.publishedAt ||
                      ''
                  )}
                </span>
                {activeModalAnn.publishedBy && (
                  <span className="text-[#D6B779]">• الناشر: {activeModalAnn.publishedBy}</span>
                )}
              </div>

              <div className="text-sm text-[#F5F7FA]/90 leading-relaxed whitespace-pre-line mb-6 bg-[#090B10]/50 p-4 rounded-xl border border-white/5">
                {activeModalAnn.content || activeModalAnn.description}
              </div>

              <div className="flex items-center justify-between gap-2">
                {isLoggedIn ? (
                  <button
                    onClick={() => handleMarkRead(activeModalAnn.id)}
                    disabled={
                      Boolean(
                        currentUid &&
                          Array.isArray(activeModalAnn.readBy) &&
                          activeModalAnn.readBy.includes(currentUid)
                      ) || markingReadId === activeModalAnn.id
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {currentUid &&
                      Array.isArray(activeModalAnn.readBy) &&
                      activeModalAnn.readBy.includes(currentUid)
                        ? 'تم تحديد الإعلان كمقروء'
                        : 'تحديد الإعلان كمقروء'}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                <button
                  onClick={() => setActiveModalAnn(null)}
                  className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
