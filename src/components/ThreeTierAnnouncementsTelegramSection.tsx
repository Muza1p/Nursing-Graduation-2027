import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  Send,
  Globe,
  GraduationCap,
  Shield,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Bot,
  Link2,
  RefreshCw,
  Users,
  BellRing,
  Eye,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchTelegramBotServerStatus,
  TelegramAndAnnouncementsStorage,
  AutomaticTelegramNotificationSettings,
  triggerAutomaticEventTelegramNotification,
  syncPublishedAnnouncementsToBotServer,
  isVerifiedStudentSubscriber,
  isVerifiedSupervisorOrAdminSubscriber,
  buildTelegramAnnouncementMessage,
} from '../services/telegramAndAnnouncementsService';
import {
  Announcement,
  AnnouncementAudienceType,
  AnnouncementPublishStatus,
} from '../types';

export const ThreeTierAnnouncementsTelegramSection: React.FC = () => {
  const {
    announcements,
    telegramSubscriptions,
    notificationLogs,
    scrubStudents,
    currentUser,
    firebaseUser,
    isSuperAdmin,
    isAdmin,
    isModerator,
    canManageContent,
    saveThreeTierAnnouncement,
    removeThreeTierAnnouncement,
    markAnnouncementAsRead,
    createTelegramLinkCodeForUser,
    linkTelegramAccountWithChatId,
    changeTelegramSubscriptionStatus,
    sendTargetedTelegramNotification,
    syncTelegramSubscribersFromBot,
    setTelegramSubscriberVerifiedSupervisor,
    retryFailedTelegramLog,
    inviteTelegramSupervisorByUsername,
    manageTelegramSupervisorAccess,
  } = useApp();

  const [activeView, setActiveView] = useState<
    'announcements' | 'telegram_supervisors' | 'telegram_bot' | 'delivery_dashboard'
  >('announcements');
  const [audienceFilter, setAudienceFilter] = useState<
    'all' | AnnouncementAudienceType
  >('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | AnnouncementPublishStatus
  >('all');

  // Announcement Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audienceType, setAudienceType] =
    useState<AnnouncementAudienceType>('general');
  const [targetSupervisorChatIds, setTargetSupervisorChatIds] = useState<string[]>([]);

  // Telegram Supervisors Management Form State
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteDisplayName, setInviteDisplayName] = useState('');
  const [inviteCanViewFinances, setInviteCanViewFinances] = useState(true);
  const [inviteCanEditPayments, setInviteCanEditPayments] = useState(false);
  const [isCreatingSupInvite, setIsCreatingSupInvite] = useState(false);
  const [lastCreatedInviteLink, setLastCreatedInviteLink] = useState<string | null>(null);
  const [supSearchQuery, setSupSearchQuery] = useState('');
  const [publishStatus, setPublishStatus] =
    useState<AnnouncementPublishStatus>('published');
  const [isImportant, setIsImportant] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [sendTelegramNow, setSendTelegramNow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [isSyncingBotSubs, setIsSyncingBotSubs] = useState(false);
  const [isCreatingDeepLink, setIsCreatingDeepLink] = useState(false);
  const [generatedDeepLinkUrl, setGeneratedDeepLinkUrl] = useState<string | null>(
    null
  );

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Automatic Notification Settings
  const [autoSettings, setAutoSettings] =
    useState<AutomaticTelegramNotificationSettings>(() =>
      TelegramAndAnnouncementsStorage.getAutoNotificationSettings()
    );

  // Telegram Bot Server Status State
  const [botStatus, setBotStatus] = useState<{
    configured: boolean;
    botUsername?: string;
    botFirstName?: string;
    webhookUrl?: string;
    pendingUpdateCount?: number;
    hasSecretToken?: boolean;
    autoSubscribersCount?: number;
    messageArabic: string;
  } | null>(null);
  const [webhookInputUrl, setWebhookInputUrl] = useState(() =>
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/telegram/webhook`
      : ''
  );

  // Manual Link Subscriber Form
  const [newSubChatId, setNewSubChatId] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubRole, setNewSubRole] = useState<'student' | 'supervisor' | 'admin'>(
    'student'
  );
  const [newSubStudentId, setNewSubStudentId] = useState('');

  // Broadcast Form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastLinkUrl, setBroadcastLinkUrl] = useState('');
  const [broadcastImageUrl, setBroadcastImageUrl] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState<
    'all' | 'students' | 'supervisors' | 'admins'
  >('all');

  const checkBotStatusAndSync = async () => {
    const status = await fetchTelegramBotServerStatus();
    setBotStatus(status);
    await syncTelegramSubscribersFromBot();
    await syncPublishedAnnouncementsToBotServer(announcements);
  };

  useEffect(() => {
    checkBotStatusAndSync();
  }, []);

  useEffect(() => {
    syncPublishedAnnouncementsToBotServer(announcements);
  }, [announcements]);

  const handleOneClickTelegramDeepLink = async () => {
    const uid = firebaseUser?.uid || currentUser?.id || '';
    if (!uid || !currentUser) {
      setFeedback({
        type: 'error',
        text: 'يرجى تسجيل الدخول أولاً لربط حسابك وصلاحيتك الحقيقية ببوت تيليجرام.',
      });
      return;
    }

    setIsCreatingDeepLink(true);
    setFeedback(null);
    try {
      const verifiedRole: 'student' | 'supervisor' | 'admin' =
        isSuperAdmin || isAdmin
          ? 'admin'
          : isModerator
          ? 'supervisor'
          : 'student';

      const linkedStudent = scrubStudents.find(
        (s) =>
          s.status === 'active' &&
          s.isLinkedToAccount &&
          (s.linkedUserId === uid || s.id === currentUser.linkedScrubStudentId)
      );

      const codeRec = await createTelegramLinkCodeForUser({
        userId: uid,
        userName: currentUser.fullName,
        userRole: verifiedRole,
        studentId: linkedStudent?.id,
        studentNumber: linkedStudent?.studentNumber,
      });

      const deepUrl =
        codeRec.deepLinkUrl ||
        (botStatus?.botUsername
          ? `https://t.me/${botStatus.botUsername}?start=${codeRec.code}`
          : '');

      if (deepUrl) {
        setGeneratedDeepLinkUrl(deepUrl);
        setFeedback({
          type: 'success',
          text: 'تم إنشاء رابط التوثيق المؤقت أحادي الاستخدام! اضغط على زر «المتابعة إلى تطبيق تيليجرام» ثم اضغط Start.',
        });
      } else {
        setFeedback({
          type: 'info',
          text: `تم توليد رمز الربط المؤقت (${codeRec.code}) المرتبط بحسابك.`,
        });
      }
    } finally {
      setIsCreatingDeepLink(false);
    }
  };

  const handleToggleAutoSetting = (
    key: keyof AutomaticTelegramNotificationSettings
  ) => {
    const updated: AutomaticTelegramNotificationSettings = {
      ...autoSettings,
      [key]: !autoSettings[key],
    };
    setAutoSettings(updated);
    TelegramAndAnnouncementsStorage.saveAutoNotificationSettings(updated);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setFeedback({
        type: 'error',
        text: 'يرجى كتابة عنوان الإعلان ونص الإعلان قبل النشر.',
      });
      return;
    }

    if (
      audienceType === 'specific_supervisors' &&
      targetSupervisorChatIds.length === 0
    ) {
      setFeedback({
        type: 'error',
        text: 'يرجى تحديد مشرف موثق واحد على الأقل عند اختيار فئة «4. مشرفون محددون».',
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await saveThreeTierAnnouncement({
        id: editingId || undefined,
        title,
        content,
        audienceType,
        targetSupervisorChatIds:
          audienceType === 'specific_supervisors'
            ? targetSupervisorChatIds
            : undefined,
        status: publishStatus,
        isImportant,
        imageUrl: imageUrl.trim() || undefined,
        linkUrl: linkUrl.trim() || undefined,
        sendTelegramNow: publishStatus === 'published' && sendTelegramNow,
      });

      setFeedback({
        type: res.success ? 'success' : 'error',
        text: res.telegramResult
          ? `${res.message} — (${res.telegramResult.message})`
          : res.message,
      });

      if (res.success) {
        setEditingId(null);
        setTitle('');
        setContent('');
        setImageUrl('');
        setLinkUrl('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (ann: Announcement) => {
    setEditingId(ann.id);
    setTitle(ann.title);
    setContent(ann.content || ann.description || '');
    setAudienceType(ann.audienceType || 'general');
    setTargetSupervisorChatIds(ann.targetSupervisorChatIds || []);
    setPublishStatus(ann.status || 'published');
    setIsImportant(Boolean(ann.isImportant));
    setImageUrl(ann.imageUrl || '');
    setLinkUrl(ann.linkUrl || '');
    setActiveView('announcements');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetWebhook = async () => {
    try {
      const res = await fetch('/api/telegram/set-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: webhookInputUrl }),
      });
      const data = await res.json();
      setFeedback({
        type: data.ok ? 'success' : 'error',
        text: data.message || 'تم إرسال طلب تفعيل الـ Webhook.',
      });
      checkBotStatusAndSync();
    } catch (e: any) {
      setFeedback({
        type: 'error',
        text: e?.message || 'تعذر تفعيل الـ Webhook.',
      });
    }
  };

  const handleRetryFailedOnly = async (logId: string) => {
    setRetryingLogId(logId);
    setFeedback(null);
    try {
      const res = await retryFailedTelegramLog(logId);
      setFeedback({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } finally {
      setRetryingLogId(null);
    }
  };

  const filteredAnnouncements = announcements.filter((a) => {
    if (audienceFilter !== 'all' && (a.audienceType || 'general') !== audienceFilter)
      return false;
    if (statusFilter !== 'all' && (a.status || 'published') !== statusFilter)
      return false;
    return true;
  });

  // Calculate Target Subscriber Counts per Audience (strictly verified roles)
  const activeSubs = telegramSubscriptions.filter(
    (s) => s.status === 'active' && s.notificationsEnabled !== false && Boolean(s.chatId)
  );
  const studentSubsCount = activeSubs.filter((s) =>
    isVerifiedStudentSubscriber(s)
  ).length;
  const verifiedSupervisorSubsCount = activeSubs.filter((s) =>
    isVerifiedSupervisorOrAdminSubscriber(s)
  ).length;
  const publicSubsCount = activeSubs.filter(
    (s) =>
      !isVerifiedStudentSubscriber(s) &&
      !isVerifiedSupervisorOrAdminSubscriber(s)
  ).length;

  const activeVerifiedSupervisorsList = activeSubs.filter((s) =>
    isVerifiedSupervisorOrAdminSubscriber(s)
  );
  const allSupervisorRecords = telegramSubscriptions.filter(
    (s) =>
      s.role === 'supervisor' ||
      s.role === 'admin' ||
      s.isVerifiedSupervisor === true ||
      s.inviteStatus === 'pending_invite'
  );

  const currentAudienceTargetCount =
    audienceType === 'general'
      ? activeSubs.length
      : audienceType === 'students'
      ? studentSubsCount
      : audienceType === 'specific_supervisors'
      ? targetSupervisorChatIds.length
      : verifiedSupervisorSubsCount;

  const botDirectUrl = botStatus?.botUsername
    ? `https://t.me/${botStatus.botUsername}`
    : 'https://t.me/';

  const sharedLivePreviewHtml = buildTelegramAnnouncementMessage({
    title: title.trim() || 'عنوان الإعلان يظهر هنا...',
    content:
      content.trim() ||
      'نص الإعلان التفصيلي سيظهر بهذا الشكل داخل محادثة المشترك في بوت Telegram...',
    audienceType,
    linkUrl: linkUrl.trim() || undefined,
    publisherName: currentUser?.fullName || 'اللجنة التنظيمية — دفعة 2027',
  });
  const sharedLivePreviewPlainLines = sharedLivePreviewHtml
    .replace(/<\/?b>/g, '')
    .replace(/<\/?code>/g, '');

  return (
    <div className="space-y-6" dir="rtl">
      {/* Top Luxury Header & Mode Switcher */}
      <div className="bg-gradient-to-l from-[#060D1A] via-[#0D1B35] to-[#060D1A] rounded-2xl p-6 text-white border border-[#D4AF37]/40 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E5C365] text-xs font-black">
              <Bot className="w-3.5 h-3.5" />
              <span>تطوير بوت Telegram وربطه الكامل بإعلانات موقع التخرج 2027</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2.5 text-white">
              <Megaphone className="w-6 h-6 text-[#D4AF37]" />
              <span>مركز الإشعارات — Telegram</span>
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm max-w-3xl">
              تحكم كامل من داخل الموقع بإرسال الإعلانات والصور والروابط عبر Telegram Bot API الرسمي، وإدارة مشرفي Telegram وصلاحياتهم.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-[#050A14]/90 p-1.5 rounded-xl border border-[#D4AF37]/30">
            <button
              type="button"
              onClick={() => setActiveView('announcements')}
              className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all ${
                activeView === 'announcements'
                  ? 'bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Megaphone className="w-4 h-4" />
              <span>لوحة الإعلانات والإرسال ({announcements.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('telegram_supervisors')}
              className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all ${
                activeView === 'telegram_supervisors'
                  ? 'bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>إدارة مشرفي Telegram ({allSupervisorRecords.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('delivery_dashboard')}
              className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all ${
                activeView === 'delivery_dashboard'
                  ? 'bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BellRing className="w-4 h-4" />
              <span>سجل الإرسال ({notificationLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('telegram_bot')}
              className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-all ${
                activeView === 'telegram_bot'
                  ? 'bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="w-4 h-4" />
              <span>المشتركون وإعدادات البوت ({activeSubs.length})</span>
            </button>
          </div>
        </div>

        {/* Quick Bot Link & One-Click Account Linking Banner */}
        <div className="mt-4 pt-4 border-t border-[#D4AF37]/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>الترحيب التلقائي والأزرار التفاعلية مفعلة عبر /start</span>
            </span>
            <span className="text-slate-300 font-bold">
              المشتركون المفعلون: <strong className="text-[#E5C365]">{activeSubs.length}</strong> (طلاب موثقون: {studentSubsCount} • مشرفون موثقون: {verifiedSupervisorSubsCount} • مشترك عام: {publicSubsCount})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isCreatingDeepLink}
              onClick={handleOneClickTelegramDeepLink}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] font-black flex items-center gap-1.5 shadow-md hover:brightness-105 transition-all"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>
                {isCreatingDeepLink
                  ? 'جاري تجهيز رابط الربط الآمن...'
                  : 'ربط حسابي بتيليجرام'}
              </span>
            </button>

            {generatedDeepLinkUrl && (
              <a
                href={generatedDeepLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-1.5 animate-pulse"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>المتابعة إلى تيليجرام والضغط على Start</span>
              </a>
            )}

            {botStatus?.botUsername && (
              <a
                href={botDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-lg bg-[#1D8A99] hover:bg-[#2BC0B4] text-white font-black flex items-center gap-1.5 transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح البوت (@{botStatus.botUsername})</span>
              </a>
            )}

            <button
              type="button"
              disabled={isSyncingBotSubs}
              onClick={async () => {
                setIsSyncingBotSubs(true);
                try {
                  const res = await syncTelegramSubscribersFromBot();
                  await syncPublishedAnnouncementsToBotServer(announcements);
                  setFeedback({ type: 'info', text: res.message });
                } finally {
                  setIsSyncingBotSubs(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#E5C365] border border-[#D4AF37]/40 font-black flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingBotSubs ? 'animate-spin' : ''}`}
              />
              <span>مزامنة المشتركين</span>
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : feedback.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/50 text-rose-200'
              : 'bg-sky-950/90 border-sky-500/50 text-sky-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-300 hover:text-white px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* VIEW 1: CREATE ANNOUNCEMENT + LIVE TELEGRAM PREVIEW + ANNOUNCEMENT LIST */}
      {activeView === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create / Edit Announcement Form + Live Preview */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-slate-900 text-base">
                {editingId ? 'تعديل الإعلان المحدد' : 'لوحة إرسال الإعلانات — Telegram'}
              </h3>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                المستهدفون: {currentAudienceTargetCount} مشترك
              </span>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-black text-slate-700 mb-1.5">
                  1. اختيار الفئة المستهدفة
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setAudienceType('general')}
                    className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                      audienceType === 'general'
                        ? 'bg-sky-50 border-sky-600 text-sky-950 shadow-xs'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Globe className="w-4 h-4 mx-auto mb-1 text-sky-600" />
                    <div>1. الجميع</div>
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                      الكل ({activeSubs.length})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAudienceType('students')}
                    className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                      audienceType === 'students'
                        ? 'bg-teal-50 border-teal-600 text-teal-950 shadow-xs'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 mx-auto mb-1 text-teal-600" />
                    <div>2. الطلاب فقط</div>
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                      موثقون ({studentSubsCount})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAudienceType('supervisors')}
                    className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                      audienceType === 'supervisors'
                        ? 'bg-amber-50 border-amber-600 text-amber-950 shadow-xs'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Shield className="w-4 h-4 mx-auto mb-1 text-amber-600" />
                    <div>3. المشرفون فقط</div>
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                      موثقون ({verifiedSupervisorSubsCount})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAudienceType('specific_supervisors')}
                    className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                      audienceType === 'specific_supervisors'
                        ? 'bg-purple-50 border-purple-600 text-purple-950 shadow-xs'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Users className="w-4 h-4 mx-auto mb-1 text-purple-600" />
                    <div>4. مشرفون محددون</div>
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                      محدد ({targetSupervisorChatIds.length})
                    </div>
                  </button>
                </div>

                {audienceType === 'specific_supervisors' && (
                  <div className="mt-2.5 p-3 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-black text-purple-950">
                      <span>اختر المشرفين الموثقين المستهدفين:</span>
                      <button
                        type="button"
                        onClick={() => {
                          const allChatIds = activeVerifiedSupervisorsList
                            .map((s) => s.chatId)
                            .filter(Boolean);
                          setTargetSupervisorChatIds(
                            targetSupervisorChatIds.length === allChatIds.length
                              ? []
                              : allChatIds
                          );
                        }}
                        className="text-purple-700 hover:underline"
                      >
                        تحديد / إلغاء الكل
                      </button>
                    </div>
                    {activeVerifiedSupervisorsList.length === 0 ? (
                      <div className="text-[11px] text-slate-600 font-bold">
                        لا يوجد مشرفون مفعلون بـ Chat ID حالياً. يمكنك دعوة مشرفين من تبويب «إدارة مشرفي Telegram».
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto">
                        {activeVerifiedSupervisorsList.map((sup) => {
                          const checked = targetSupervisorChatIds.includes(sup.chatId);
                          return (
                            <label
                              key={sup.id}
                              className={`flex items-center gap-2 p-1.5 rounded-lg border cursor-pointer text-[11px] font-bold ${
                                checked
                                  ? 'bg-purple-100 border-purple-400 text-purple-950'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setTargetSupervisorChatIds((prev) =>
                                    prev.includes(sup.chatId)
                                      ? prev.filter((id) => id !== sup.chatId)
                                      : [...prev, sup.chatId]
                                  );
                                }}
                                className="rounded text-purple-600"
                              />
                              <span className="truncate">
                                {sup.fullName}
                                {sup.telegramUsername ? ` (@${sup.telegramUsername})` : ''}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {audienceType !== 'general' && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      {audienceType === 'supervisors' || audienceType === 'specific_supervisors'
                        ? 'حماية الصلاحيات مفعلة: لا يصل هذا الإعلان إلا للمشرفين الموثقين في قاعدة البيانات عبر Chat ID الحقيقي.'
                        : 'حماية الصلاحيات مفعلة: يُرسل هذا الإعلان حصراً للطلاب المرتبطين بحساباتهم في الموقع.'}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-black text-slate-700 mb-1">
                  2. عنوان الإعلان
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="أدخل عنوان الإعلان الرسمي..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                />
              </div>

              <div>
                <label className="block font-black text-slate-700 mb-1">
                  3. نص الرسالة
                </label>
                <textarea
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="اكتب تفاصيل الإعلان أو التنبيه ليظهر في الموقع ويُرسل عبر Telegram..."
                  className="w-full p-3 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-black text-slate-700 mb-1 flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>رابط إضافي اختياري</span>
                  </label>
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono text-[11px]"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block font-black text-slate-700 mb-1 flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                    <span>صورة اختيارية للإعلان</span>
                  </label>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono text-[11px]"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                <div>
                  <label className="block font-black text-slate-700 mb-1">
                    حالة النشر في الموقع
                  </label>
                  <select
                    value={publishStatus}
                    onChange={(e) =>
                      setPublishStatus(e.target.value as AnnouncementPublishStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-[#FFFFFF] text-[#172033]"
                  >
                    <option value="published">منشور فوراً (Published)</option>
                    <option value="draft">مسودة غير منشورة (Draft)</option>
                    <option value="archived">مؤرشف (Archived)</option>
                  </select>
                </div>

                <div className="space-y-1.5 pt-3">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isImportant}
                      onChange={(e) => setIsImportant(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    <span>تمييز كإعلان هام وعاجل</span>
                  </label>

                  <label className="inline-flex items-center gap-2 font-bold text-sky-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendTelegramNow}
                      onChange={(e) => setSendTelegramNow(e.target.checked)}
                      className="rounded text-sky-600"
                    />
                    <span>إرسال عبر Telegram فور النشر</span>
                  </label>
                </div>
              </div>

              {/* Live Message Preview Bound to Shared Message Builder */}
              <div className="rounded-2xl bg-[#0E1621] text-[#FFFFFF] p-4 border border-[#D4AF37]/50 space-y-2.5 shadow-inner" dir="rtl">
                <div className="flex items-center justify-between text-[11px] text-[#D4AF37] font-black border-b border-white/15 pb-2">
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-[#D4AF37]" />
                    <span>معاينة مباشرة لرسالة Telegram (مطابقة للإرسال الفعلي)</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#E5C365]">RTL Live Preview</span>
                </div>

                {imageUrl.trim() && (
                  <div className="rounded-xl overflow-hidden max-h-40 bg-black/40 border border-white/15">
                    <img
                      src={imageUrl.trim()}
                      alt="معاينة مرفق الإعلان"
                      className="w-full h-36 object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <div className="space-y-1.5 text-right">
                  <div className="font-black text-[#D4AF37] text-sm">
                    📌 {title.trim() || 'عنوان الإعلان يظهر هنا...'}
                  </div>
                  <div className="text-xs leading-relaxed whitespace-pre-line font-semibold text-[#FFFFFF]">
                    {sharedLivePreviewPlainLines}
                  </div>
                </div>

                {linkUrl.trim() && (
                  <div className="pt-1">
                    <div className="w-full py-1.5 rounded-lg bg-white/10 text-center text-[11px] font-bold text-sky-300 border border-white/15">
                      🔗 فتح الرابط المرفق
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] font-black flex items-center justify-center gap-2 shadow-md hover:brightness-105 transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'جاري النشر والإرسال...'
                      : editingId
                      ? 'حفظ التعديلات وإرسال'
                      : 'نشر وإرسال'}
                  </span>
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setTitle('');
                      setContent('');
                      setImageUrl('');
                      setLinkUrl('');
                    }}
                    className="px-4 py-3 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    إلغاء
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Announcements History List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'general', label: '🌐 الجميع' },
                    { id: 'students', label: '🎓 الطلاب فقط' },
                    { id: 'supervisors', label: '🛡️ المشرفون فقط' },
                    { id: 'specific_supervisors', label: '👥 مشرفون محددون' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAudienceFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                      audienceFilter === tab.id
                        ? 'bg-[#091326] text-[#E5C365] border border-[#D4AF37]/50'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold bg-[#FFFFFF] text-[#172033]"
              >
                <option value="all">كل الحالات (منشور / مسودة / مؤرشف)</option>
                <option value="published">المنشورة فقط</option>
                <option value="draft">المسودات فقط</option>
                <option value="archived">المؤرشفة فقط</option>
              </select>
            </div>

            <div className="space-y-3">
              {filteredAnnouncements.map((ann) => {
                const aud = ann.audienceType || 'general';
                const uid = firebaseUser?.uid || currentUser?.id || '';
                const isRead = Boolean(uid && (ann.readBy || []).includes(uid));

                return (
                  <div
                    key={ann.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                            aud === 'supervisors' || aud === 'specific_supervisors'
                              ? 'bg-amber-100 text-amber-950 border border-amber-300'
                              : aud === 'students'
                              ? 'bg-teal-100 text-teal-900 border border-teal-300'
                              : 'bg-sky-100 text-sky-900 border border-sky-300'
                          }`}
                        >
                          {aud === 'specific_supervisors'
                            ? '👥 مشرفون محددون'
                            : aud === 'supervisors'
                            ? '🛡️ المشرفون فقط'
                            : aud === 'students'
                            ? '🎓 الطلاب فقط'
                            : '🌐 الجميع'}
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ann.status === 'draft'
                              ? 'bg-amber-100 text-amber-800'
                              : ann.status === 'archived'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {ann.status === 'draft'
                            ? 'مسودة'
                            : ann.status === 'archived'
                            ? 'مؤرشف'
                            : 'منشور'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => markAnnouncementAsRead(ann.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                            isRead
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isRead ? 'مقروء' : 'تحديد كمقروء'} (
                            {(ann.readBy || []).length})
                          </span>
                        </button>

                        {(isSuperAdmin || isAdmin || canManageContent) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(ann)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="تعديل الإعلان"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeThreeTierAnnouncement(ann.id)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                              title="حذف الإعلان"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <h4 className="font-black text-slate-900 text-base">
                      {ann.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {ann.content}
                    </p>

                    {ann.imageUrl && (
                      <div className="rounded-xl overflow-hidden max-h-56 border border-slate-200">
                        <img
                          src={ann.imageUrl}
                          alt={ann.title}
                          className="w-full h-48 object-cover"
                        />
                      </div>
                    )}

                    {ann.linkUrl && (
                      <div>
                        <a
                          href={ann.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-black text-sky-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>فتح الرابط المرفق بالإعلان</span>
                        </a>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-bold">
                      <span>
                        الناشر: {ann.publisherName || ann.author} • التاريخ:{' '}
                        {ann.publishDate || ann.date} ({ann.publishTime || '12:00'})
                      </span>
                      {ann.telegramDispatched && (
                        <span className="text-sky-700">
                          إشعار Telegram: أُرسل لـ ({ann.telegramSentCount || 0}) • فشل (
                          {ann.telegramFailedCount || 0})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DELIVERY TRACKING DASHBOARD + RETRY FAILED ONLY + AUTOMATIC NOTIFICATIONS */}
      {activeView === 'delivery_dashboard' && (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="text-xs text-slate-500 font-bold">إجمالي عمليات الإرسال</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {notificationLogs.length}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="text-xs text-slate-500 font-bold">عدد الرسائل الناجحة</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {notificationLogs.reduce((acc, l) => acc + (l.sentCount || 0), 0)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="text-xs text-slate-500 font-bold">عدد الرسائل الفاشلة</div>
              <div className="text-2xl font-black text-rose-600 mt-1">
                {notificationLogs.reduce((acc, l) => acc + (l.failedCount || 0), 0)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="text-xs text-slate-500 font-bold">المشتركون النشطون حالياً</div>
              <div className="text-2xl font-black text-sky-700 mt-1">
                {activeSubs.length}
              </div>
            </div>
          </div>

          {/* Automatic Notifications Control Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-600" />
                  <span>نظام الإشعارات التلقائية الذكي (مع سجل منع التكرار)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  يتحقق النظام من سجل الإرسال (`idempotencyKey`) قبل أي إشعار تلقائي لضمان عدم إرسال إشعارات مكررة لنفس الحدث.
                </p>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const now = new Date();
                  const target = new Date('2026-12-12T09:00:00+03:00');
                  const diffDays = Math.max(
                    0,
                    Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                  );
                  const res = await triggerAutomaticEventTelegramNotification({
                    eventType: 'scrub_party_approaching',
                    title: `متبقي ${diffDays} يوماً على انطلاق حفلة السكراب 🩺🎓`,
                    bodyText: `تذكير رسمي لطلاب دفعة التمريض 2027:\nيتبقى (${diffDays}) يوماً على موعد فعالية حفلة السكراب بتاريخ 12/12/2026 الساعة 09:00 صباحاً في مسرح تفاحة المصور — بغداد.`,
                    dedupKey: `countdown-day-${now.toISOString().split('T')[0]}`,
                    actorName: currentUser?.fullName || 'النظام التلقائي',
                    actorUid: firebaseUser?.uid,
                    subscriptions: telegramSubscriptions,
                  });
                  setFeedback({
                    type: res.sentCount > 0 ? 'success' : 'info',
                    text: res.message,
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#091326] text-[#E5C365] border border-[#D4AF37]/50 text-xs font-black flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>إرسال تذكير العد التنازلي لحفلة السكراب الآن</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {(
                [
                  {
                    key: 'onNewAnnouncement',
                    label: 'عند نشر إعلان جديد (عام أو للطلاب)',
                  },
                  {
                    key: 'onSupervisorAnnouncement',
                    label: 'عند نشر إعلان خاص بالمشرفين الموثقين',
                  },
                  {
                    key: 'onImportantSiteUpdate',
                    label: 'عند تحديث مهم في إعدادات الموقع',
                  },
                  {
                    key: 'onNewNewsOrAlert',
                    label: 'عند إضافة خبر أو تنبيه جديد للدفعة',
                  },
                  {
                    key: 'onPartyInfoUpdate',
                    label: 'عند تحديث معلومات أو موقع الحفلة',
                  },
                  {
                    key: 'onScrubPartyApproaching',
                    label: 'عند اقتراب موعد حفلة السكراب (تذكير دوري)',
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100"
                >
                  <span className="font-bold text-slate-800">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(autoSettings[item.key])}
                    onChange={() => handleToggleAutoSetting(item.key)}
                    className="w-4 h-4 rounded text-amber-600"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Delivery Logs Table with Retry Failed Only */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="font-black text-slate-900 text-base">
              سجل الإرسال التفصيلي (مع زر إعادة محاولة الفاشل فقط)
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 font-black text-slate-700">
                    <th className="p-3">عنوان الإعلان</th>
                    <th className="p-3 text-center">الفئة المستهدفة</th>
                    <th className="p-3 text-center">المستهدفون</th>
                    <th className="p-3 text-center">عدد الرسائل الناجحة</th>
                    <th className="p-3 text-center">عدد الرسائل الفاشلة</th>
                    <th className="p-3 text-center">وقت الإرسال</th>
                    <th className="p-3 text-center">حالة العملية</th>
                    <th className="p-3 text-center">إعادة محاولة الفاشل فقط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {notificationLogs.map((log) => {
                    const failedCount = Number(log.failedCount) || 0;
                    const hasFailedIds =
                      Array.isArray(log.failedChatIds) && log.failedChatIds.length > 0;

                    return (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="p-3">
                          <div className="font-black text-slate-900">{log.title}</div>
                          {log.errorDetails && (
                            <div className="text-[11px] text-rose-600 font-bold mt-0.5">
                              {log.errorDetails}
                            </div>
                          )}
                          {log.retryCount ? (
                            <div className="text-[10px] text-amber-700 font-bold mt-0.5">
                              تمت إعادة المحاولة ({log.retryCount}) مرة
                            </div>
                          ) : null}
                        </td>
                        <td className="p-3 text-center font-bold">
                          {log.targetAudience === 'all'
                            ? '🌐 الجميع'
                            : log.targetAudience === 'students'
                            ? '🎓 الطلاب فقط'
                            : log.targetAudience === 'supervisors'
                            ? '🛡️ المشرفون فقط'
                            : log.targetAudience}
                        </td>
                        <td className="p-3 text-center font-black text-slate-800">
                          {log.totalTargeted ?? log.totalTargets ?? 0}
                        </td>
                        <td className="p-3 text-center font-black text-emerald-700">
                          {log.sentCount}
                        </td>
                        <td className="p-3 text-center font-black text-rose-600">
                          {failedCount}
                        </td>
                        <td className="p-3 text-center font-mono text-[11px] text-slate-600">
                          {log.createdAt.substring(0, 16).replace('T', ' ')}
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                              log.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : log.status === 'partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {log.status === 'completed'
                              ? 'مكتمل بنجاح'
                              : log.status === 'partial'
                              ? 'إرسال جزئي'
                              : 'فشل الإرسال'}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          {failedCount > 0 && hasFailedIds ? (
                            <button
                              type="button"
                              disabled={retryingLogId === log.id}
                              onClick={() => handleRetryFailedOnly(log.id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-xs"
                            >
                              <RotateCcw
                                className={`w-3.5 h-3.5 ${
                                  retryingLogId === log.id ? 'animate-spin' : ''
                                }`}
                              />
                              <span>
                                إعادة محاولة الفاشل فقط ({log.failedChatIds?.length})
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-bold">
                              لا توجد رسائل فاشلة
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {notificationLogs.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="p-8 text-center text-slate-400 font-bold"
                      >
                        لم يتم تسجيل أي عمليات إرسال عبر Telegram حتى الآن.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: TELEGRAM BOT CONFIGURATION & SUBSCRIBER ROLE VERIFICATION */}
      {activeView === 'telegram_bot' && (
        <div className="space-y-6">
          {/* Bot Status & Webhook Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Bot className="w-6 h-6 text-sky-600" />
                <div>
                  <h3 className="font-black text-slate-900 text-base">
                    حالة اتصال بوت Telegram والأوامر الرسمية (/start • /help • /stop • /news)
                  </h3>
                  <p className="text-xs text-slate-500">
                    يعمل التوكن (TELEGRAM_BOT_TOKEN) داخل الخادم حصراً مع التحقق من TELEGRAM_WEBHOOK_SECRET ولا يظهر في الواجهة الأمامية مطلقاً.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={checkBotStatusAndSync}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>فحص اتصال البوت ومزامنة المشتركين</span>
              </button>
            </div>

            {botStatus && (
              <div
                className={`p-4 rounded-xl border text-xs font-bold ${
                  botStatus.configured
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div>{botStatus.messageArabic}</div>
                {botStatus.webhookUrl && (
                  <div className="mt-1 font-mono text-[11px]">
                    Webhook المسجل حالياً: {botStatus.webhookUrl}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-2">
              <input
                type="text"
                value={webhookInputUrl}
                onChange={(e) => setWebhookInputUrl(e.target.value)}
                placeholder="https://your-site.netlify.app/api/telegram/webhook"
                className="flex-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] text-xs font-mono"
                dir="ltr"
              />
              <button
                type="button"
                onClick={handleSetWebhook}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black whitespace-nowrap"
              >
                تفعيل وربط رابط Webhook (HTTPS)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Link New Subscriber Form */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <Link2 className="w-4 h-4 text-teal-600" />
                <span>إضافة أو توثيق مشترك من قبل الإدارة (طالب / مشرف معتمد / أدمن)</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    معرف المحادثة (Chat ID)
                  </label>
                  <input
                    type="text"
                    value={newSubChatId}
                    onChange={(e) => setNewSubChatId(e.target.value)}
                    placeholder="مثال: 987654321"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    دور المشترك المعتمد
                  </label>
                  <select
                    value={newSubRole}
                    onChange={(e) => setNewSubRole(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-[#FFFFFF] text-[#172033]"
                  >
                    <option value="student">طالب موثق (الجميع + الطلاب فقط)</option>
                    <option value="supervisor">مشرف معتمد (يستلم إعلانات المشرفين)</option>
                    <option value="admin">أدمن (جميع الإشعارات)</option>
                  </select>
                </div>

                {newSubRole === 'student' ? (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      اختر الطالب من قائمة الدفعة (اختياري)
                    </label>
                    <select
                      value={newSubStudentId}
                      onChange={(e) => {
                        setNewSubStudentId(e.target.value);
                        const stu = scrubStudents.find(
                          (s) => s.id === e.target.value
                        );
                        if (stu) setNewSubName(stu.fullName);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-[#FFFFFF] text-[#172033]"
                    >
                      <option value="">-- اختر الطالب من القائمة --</option>
                      {scrubStudents
                        .filter((s) => s.status === 'active')
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            #{s.studentNumber} — {s.fullName}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      اسم المشرف / الأدمن الموثق
                    </label>
                    <input
                      type="text"
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      placeholder="الاسم الكامل للمشرف..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  const targetStu = scrubStudents.find(
                    (s) => s.id === newSubStudentId
                  );
                  const res = await linkTelegramAccountWithChatId({
                    chatId: newSubChatId,
                    userId:
                      targetStu?.linkedUserId ||
                      targetStu?.id ||
                      `tg-user-${Date.now()}`,
                    userName:
                      targetStu?.fullName || newSubName || 'مشترك دفعة 2027',
                    userRole: newSubRole,
                    studentId: targetStu?.id,
                    studentNumber: targetStu?.studentNumber,
                  });
                  setFeedback({
                    type: res.success ? 'success' : 'error',
                    text: res.message,
                  });
                  if (res.success) {
                    setNewSubChatId('');
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black"
              >
                حفظ وتوثيق ربط المشترك
              </button>
            </div>

            {/* Direct Targeted Broadcast */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <BellRing className="w-4 h-4 text-sky-600" />
                <span>إرسال إشعار فوري مباشر عبر البوت</span>
              </h3>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="عنوان الإشعار..."
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                />
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value as any)}
                  className="px-3 py-2 rounded-xl border border-slate-300 font-bold bg-[#FFFFFF] text-[#172033]"
                >
                  <option value="all">1. الجميع ({activeSubs.length})</option>
                  <option value="students">2. الطلاب فقط ({studentSubsCount})</option>
                  <option value="supervisors">
                    3. المشرفون فقط ({verifiedSupervisorSubsCount})
                  </option>
                  <option value="admins">الأدمن فقط</option>
                </select>
              </div>

              <textarea
                rows={3}
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder="اكتب نص الرسالة المراد إرسالها عبر البوت..."
                className="w-full p-3 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] text-xs font-bold"
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={broadcastLinkUrl}
                  onChange={(e) => setBroadcastLinkUrl(e.target.value)}
                  placeholder="رابط مرفق اختياري (https://...)"
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono text-[11px]"
                  dir="ltr"
                />
                <input
                  type="text"
                  value={broadcastImageUrl}
                  onChange={(e) => setBroadcastImageUrl(e.target.value)}
                  placeholder="رابط صورة اختيارية (https://...)"
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono text-[11px]"
                  dir="ltr"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (!broadcastText.trim()) return;
                  const res = await sendTargetedTelegramNotification({
                    title: broadcastTitle || 'إشعار من إدارة دفعة التمريض 2027',
                    messageText: `🔔 <b>${
                      broadcastTitle || 'إشعار من إدارة دفعة التمريض 2027'
                    }</b>\n\n${broadcastText}`,
                    targetAudience: broadcastTarget,
                    linkUrl: broadcastLinkUrl.trim() || undefined,
                    imageUrl: broadcastImageUrl.trim() || undefined,
                  });
                  setFeedback({
                    type: res.success ? 'success' : 'info',
                    text: res.message,
                  });
                  if (res.success) {
                    setBroadcastText('');
                    setBroadcastLinkUrl('');
                    setBroadcastImageUrl('');
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>نشر وإرسال</span>
              </button>
            </div>
          </div>

          {/* Subscribers List & Role Verification */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-slate-900 text-sm">
                قائمة المشتركين في بوت Telegram والتحقق من الفئات ({telegramSubscriptions.length})
              </h4>
              <span className="text-[11px] text-slate-500 font-bold">
                مَن يضغط /start بدون ربط حسابه يُسجل كـ «مشترك عام فقط» ولا تصله رسائل الطلاب أو المشرفين إلا بعد ربط حسابه من الموقع أو توثيقه هنا
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 font-black text-slate-700">
                    <th className="p-2.5">الاسم / المعرف</th>
                    <th className="p-2.5 text-center">طريقة الاشتراك</th>
                    <th className="p-2.5 text-center">الفئة والصلاحية</th>
                    <th className="p-2.5 text-center">Chat ID</th>
                    <th className="p-2.5 text-center">الحالة</th>
                    <th className="p-2.5 text-center">إجراءات الإدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {telegramSubscriptions.map((sub) => {
                    const isVerifiedSup = isVerifiedSupervisorOrAdminSubscriber(sub);
                    const isVerifiedStu = isVerifiedStudentSubscriber(sub);

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-black text-slate-900">
                          <div>{sub.fullName}</div>
                          {sub.telegramUsername && (
                            <div className="text-[10px] text-sky-700 font-mono">
                              @{sub.telegramUsername}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-center text-[11px] font-bold text-slate-600">
                          {sub.userId
                            ? 'مربوط بحساب الموقع'
                            : sub.autoSubscribedViaStart
                            ? 'تلقائي عبر /start'
                            : 'مضاف من الإدارة'}
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              isVerifiedSup
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : isVerifiedStu
                                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {sub.role === 'admin'
                              ? 'أدمن النظام'
                              : isVerifiedSup
                              ? '🛡️ مشرف موثق'
                              : isVerifiedStu
                              ? '🎓 طالب موثق'
                              : '🌐 مشترك عام فقط'}
                          </span>
                        </td>
                        <td className="p-2.5 text-center font-mono">{sub.chatId}</td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              sub.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {sub.status === 'active'
                              ? 'نشط'
                              : sub.status === 'blocked_by_user'
                              ? 'محظور 403'
                              : 'متوقف (/stop)'}
                          </span>
                        </td>
                        <td className="p-2.5 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {(isSuperAdmin || isAdmin) && sub.role !== 'admin' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res =
                                    await setTelegramSubscriberVerifiedSupervisor(
                                      sub.id,
                                      !isVerifiedSup
                                    );
                                  setFeedback({
                                    type: res.success ? 'success' : 'error',
                                    text: res.message,
                                  });
                                }}
                                className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black"
                              >
                                {isVerifiedSup
                                  ? 'إلغاء توثيق المشرف'
                                  : 'اعتماد كمشرف موثق'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                changeTelegramSubscriptionStatus(
                                  sub.id,
                                  sub.status === 'active' ? 'unsubscribed' : 'active'
                                )
                              }
                              className="text-[11px] font-bold text-sky-700 hover:underline"
                            >
                              {sub.status === 'active' ? 'إيقاف' : 'تفعيل'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {telegramSubscriptions.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-6 text-center text-slate-400 font-bold"
                      >
                        لا يوجد مشتركون حالياً. بمجرد ضغط أي مستخدم على زر Start في البوت سيظهر هنا تلقائياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: TELEGRAM SUPERVISORS MANAGEMENT (إدارة مشرفي Telegram) */}
      {activeView === 'telegram_supervisors' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-600" />
                  <span>إدارة مشرفي Telegram — دعوات الربط والصلاحيات الموثقة</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  أضف المشرف بواسطة معرف حسابه (@username) لإنشاء دعوة ربط معلقة، وبمجرد فتح المشرف للبوت والضغط على Start يُربط تلقائياً بـ Chat ID الحقيقي ويصبح مشرفاً مفعّلاً.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-black">
                المشرفون المفعلون بـ Chat ID: {activeVerifiedSupervisorsList.length}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
              <div className="md:col-span-3">
                <label className="block font-black text-slate-700 mb-1">
                  معرف المشرف في Telegram (@username)
                </label>
                <input
                  type="text"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  placeholder="@username"
                  dir="ltr"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-mono font-bold"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block font-black text-slate-700 mb-1">
                  الاسم الكامل للمشرف (اختياري)
                </label>
                <input
                  type="text"
                  value={inviteDisplayName}
                  onChange={(e) => setInviteDisplayName(e.target.value)}
                  placeholder="مثال: المشرف محمد باقر..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                />
              </div>

              <div className="md:col-span-4 space-y-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inviteCanViewFinances}
                    onChange={(e) => setInviteCanViewFinances(e.target.checked)}
                    className="rounded text-teal-600"
                  />
                  <span>صلاحية الاطلاع على التفاصيل والتقارير المالية</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inviteCanEditPayments}
                    onChange={(e) => setInviteCanEditPayments(e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <span>صلاحية تعديل وتسجيل المدفوعات</span>
                </label>
              </div>

              <div className="md:col-span-2">
                <button
                  type="button"
                  disabled={isCreatingSupInvite}
                  onClick={async () => {
                    setIsCreatingSupInvite(true);
                    setFeedback(null);
                    try {
                      const res = await inviteTelegramSupervisorByUsername({
                        username: inviteUsername,
                        displayName: inviteDisplayName,
                        canViewFinancialDetails: inviteCanViewFinances,
                        canEditPayments: inviteCanEditPayments,
                      });
                      setFeedback({
                        type: res.success ? 'success' : 'error',
                        text: res.message,
                      });
                      if (res.success) {
                        setInviteUsername('');
                        setInviteDisplayName('');
                        setLastCreatedInviteLink(res.deepLinkUrl || null);
                      }
                    } finally {
                      setIsCreatingSupInvite(false);
                    }
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] font-black shadow-xs hover:brightness-105"
                >
                  {isCreatingSupInvite ? 'جاري الإنشاء...' : 'إضافة دعوة مشرف'}
                </button>
              </div>
            </div>

            {lastCreatedInviteLink && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-emerald-950">
                  <span>تم تجهيز رابط دعوة المشرف بنجاح: </span>
                  <code className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200" dir="ltr">
                    {lastCreatedInviteLink}
                  </code>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastCreatedInviteLink);
                      setFeedback({
                        type: 'info',
                        text: 'تم نسخ رابط دعوة المشرف إلى الحافظة.',
                      });
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-black"
                  >
                    نسخ رابط الدعوة
                  </button>
                  <a
                    href={lastCreatedInviteLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-lg bg-sky-700 text-white font-black flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح في Telegram</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-black text-slate-900 text-sm">
                قائمة مشرفي Telegram وصلاحياتهم وحالة الربط ({allSupervisorRecords.length})
              </h4>
              <input
                type="text"
                value={supSearchQuery}
                onChange={(e) => setSupSearchQuery(e.target.value)}
                placeholder="بحث عن مشرف بالاسم أو @username أو Chat ID..."
                className="w-full sm:w-72 px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] text-xs font-bold"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 font-black text-slate-700">
                    <th className="p-2.5">المشرف / المعرف</th>
                    <th className="p-2.5 text-center">حالة الربط</th>
                    <th className="p-2.5 text-center">Chat ID الموثق</th>
                    <th className="p-2.5 text-center">صلاحية التفاصيل المالية</th>
                    <th className="p-2.5 text-center">صلاحية تعديل المدفوعات</th>
                    <th className="p-2.5 text-center">آخر نشاط</th>
                    <th className="p-2.5 text-center">التحكم بالصلاحيات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allSupervisorRecords
                    .filter((s) => {
                      if (!supSearchQuery.trim()) return true;
                      const q = supSearchQuery.trim().toLowerCase();
                      return (
                        (s.fullName || '').toLowerCase().includes(q) ||
                        (s.telegramUsername || '').toLowerCase().includes(q) ||
                        (s.invitedUsername || '').toLowerCase().includes(q) ||
                        (s.chatId || '').includes(q)
                      );
                    })
                    .map((sup) => {
                      const isPendingInvite =
                        sup.inviteStatus === 'pending_invite' || !sup.chatId;
                      const isActiveVerified =
                        Boolean(sup.chatId) &&
                        sup.status === 'active' &&
                        sup.isVerifiedSupervisor &&
                        sup.inviteStatus !== 'suspended' &&
                        sup.inviteStatus !== 'revoked';

                      return (
                        <tr key={sup.id} className="hover:bg-slate-50">
                          <td className="p-2.5 font-black text-slate-900">
                            <div>{sup.fullName}</div>
                            {(sup.telegramUsername || sup.invitedUsername) && (
                              <div className="text-[11px] text-sky-700 font-mono" dir="ltr">
                                @{sup.telegramUsername || sup.invitedUsername}
                              </div>
                            )}
                          </td>

                          <td className="p-2.5 text-center">
                            {isPendingInvite ? (
                              <div className="space-y-1">
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                                  ⏳ دعوة ربط معلقة
                                </span>
                                {sup.deepLinkUrl && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(sup.deepLinkUrl!);
                                        setFeedback({
                                          type: 'info',
                                          text: 'تم نسخ رابط الدعوة للمشرف.',
                                        });
                                      }}
                                      className="text-[10px] text-sky-700 underline font-bold"
                                    >
                                      نسخ رابط الدعوة
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : isActiveVerified ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black">
                                ✅ مشرف مفعّل وموثق
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                                ⏸️ موقوف / ملغى
                              </span>
                            )}
                          </td>

                          <td className="p-2.5 text-center font-mono text-[11px]">
                            {sup.chatId || 'بانتظار /start'}
                          </td>

                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={sup.canViewFinancialDetails !== false}
                              onChange={async (e) => {
                                const res = await manageTelegramSupervisorAccess({
                                  subscriptionId: sup.id,
                                  action: 'update_permissions',
                                  canViewFinancialDetails: e.target.checked,
                                  canEditPayments: Boolean(sup.canEditPayments),
                                });
                                setFeedback({
                                  type: res.success ? 'success' : 'error',
                                  text: res.message,
                                });
                              }}
                              className="rounded text-teal-600 cursor-pointer"
                            />
                          </td>

                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(sup.canEditPayments)}
                              onChange={async (e) => {
                                const res = await manageTelegramSupervisorAccess({
                                  subscriptionId: sup.id,
                                  action: 'update_permissions',
                                  canViewFinancialDetails:
                                    sup.canViewFinancialDetails !== false,
                                  canEditPayments: e.target.checked,
                                });
                                setFeedback({
                                  type: res.success ? 'success' : 'error',
                                  text: res.message,
                                });
                              }}
                              className="rounded text-amber-600 cursor-pointer"
                            />
                          </td>

                          <td className="p-2.5 text-center text-[11px] text-slate-600 font-mono">
                            {sup.lastActivityAt
                              ? sup.lastActivityAt.replace('T', ' ').substring(0, 16)
                              : sup.updatedAt
                              ? sup.updatedAt.replace('T', ' ').substring(0, 16)
                              : '-'}
                          </td>

                          <td className="p-2.5 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {isActiveVerified ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await manageTelegramSupervisorAccess({
                                      subscriptionId: sup.id,
                                      action: 'suspend',
                                    });
                                    setFeedback({
                                      type: res.success ? 'success' : 'error',
                                      text: res.message,
                                    });
                                  }}
                                  className="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-black"
                                >
                                  إيقاف مؤقت
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await manageTelegramSupervisorAccess({
                                      subscriptionId: sup.id,
                                      action: 'activate',
                                    });
                                    setFeedback({
                                      type: res.success ? 'success' : 'error',
                                      text: res.message,
                                    });
                                  }}
                                  className="px-2 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-black"
                                >
                                  تفعيل المشرف
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await manageTelegramSupervisorAccess({
                                    subscriptionId: sup.id,
                                    action: 'revoke',
                                  });
                                  setFeedback({
                                    type: res.success ? 'success' : 'error',
                                    text: res.message,
                                  });
                                }}
                                className="px-2 py-1 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 text-[10px] font-black"
                              >
                                إزالة الصلاحيات
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
