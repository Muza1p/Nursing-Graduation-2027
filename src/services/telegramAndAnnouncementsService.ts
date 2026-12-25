import {platformCache as localStorage} from '../platform/cache';
import {platformFetch} from '../services/api';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import {
  Announcement,
  AnnouncementAudienceType,
  AnnouncementPublishStatus,
  TelegramSubscriptionRecord,
  TelegramLinkCodeRecord,
  NotificationDeliveryLog,
  ScrubStudent,
  Graduate,
  FinancialReportStudentItem,
  FinancialReportTelegramLog,
} from '../types';
import { recordSystemAuditLog } from './studentManagement';

const ANNOUNCEMENTS_STORAGE_KEY = 'nursing2027_announcements_v3';
const TELEGRAM_SUBS_STORAGE_KEY = 'nursing2027_telegram_subs_v1';
const TELEGRAM_CODES_STORAGE_KEY = 'nursing2027_telegram_codes_v1';
const NOTIFICATION_LOGS_STORAGE_KEY = 'nursing2027_notification_logs_v1';
const AUTO_NOTIF_SETTINGS_STORAGE_KEY = 'nursing2027_auto_telegram_settings_v1';
const FINANCIAL_REPORT_LOGS_STORAGE_KEY = 'nursing2027_fin_report_tg_logs_v1';

export interface AutomaticTelegramNotificationSettings {
  enabled: boolean;
  onNewAnnouncement: boolean;
  onImportantSiteUpdate: boolean;
  onNewNewsOrAlert: boolean;
  onPartyInfoUpdate: boolean;
  onScrubPartyApproaching: boolean;
  onSupervisorAnnouncement: boolean;
}

export const DEFAULT_AUTO_TELEGRAM_SETTINGS: AutomaticTelegramNotificationSettings = {
  enabled: true,
  onNewAnnouncement: true,
  onImportantSiteUpdate: true,
  onNewNewsOrAlert: true,
  onPartyInfoUpdate: true,
  onScrubPartyApproaching: true,
  onSupervisorAnnouncement: true,
};

// ============================================================================
// DEFAULT SEED ANNOUNCEMENTS (3 Audience Types: General, Students, Supervisors)
// ============================================================================

export const DEFAULT_THREE_TIER_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-2027-general-1',
    title: 'انطلاق التحضيرات الرسمية لحفل تخرج دفعة التمريض 2027 🎓🩺',
    content:
      'نرحب بجميع زملائنا وضيوفنا في البوابة الرقمية لتنظيم شؤون تخرج دفعة التمريض 2027. يمكنكم متابعة العد التنازلي، معرض الذكريات، واستوديو ترندات التخرج AI، بالإضافة إلى آخر المستجدات التنظيمية أولاً بأول.',
    date: '2026-10-28',
    publishDate: '2026-10-28',
    publishTime: '10:00',
    author: 'اللجنة التنظيمية العليا — دفعة 2027',
    publisherName: 'اللجنة التنظيمية العليا — دفعة 2027',
    isImportant: true,
    audienceType: 'general',
    status: 'published',
    readBy: [],
    telegramDispatched: false,
    telegramSentCount: 0,
    telegramFailedCount: 0,
    createdAt: '2026-10-28T10:00:00.000Z',
  },
  {
    id: 'ann-2027-students-1',
    title: 'تعميم خاص بالطلاب: تدقيق بيانات الوشاح والملف المالي والاشتراك ببوت Telegram',
    content:
      'يرجى من جميع طلاب المرحلة الثانية (الشعب A, B, C, D) الدخول إلى لوحة الخريج لتدقيق النص المكتوب على الوشاح، مراجعة حالة الدفعات الخاصة بحفلة السكراب (35,000 د.ع)، والضغط على زر Start في بوت Telegram الرسمي لاستلام الإشعارات الفورية تلقائياً.',
    date: '2026-10-30',
    publishDate: '2026-10-30',
    publishTime: '14:30',
    author: 'اللجنة المالية والتنظيمية',
    publisherName: 'اللجنة المالية والتنظيمية',
    isImportant: true,
    audienceType: 'students',
    status: 'published',
    readBy: [],
    telegramDispatched: false,
    telegramSentCount: 0,
    telegramFailedCount: 0,
    createdAt: '2026-10-30T14:30:00.000Z',
  },
  {
    id: 'ann-2027-supervisors-1',
    title: 'توجيه إداري للمشرفين والمنظمين: آلية تدقيق الدفعات والمراجعة المالية',
    content:
      'إعلان داخلي خاص بالمشرفين والمنظمين فقط: يرجى مراجعة مركز البيانات المالية والإدارية يومياً لمتابعة الدفعات المضافة حديثاً، والتحقق من أرقام الوصولات قبل اعتمادها، وعدم تعديل أي سجل مالي إلا مع ذكر السبب في سجل التدقيق.',
    date: '2026-11-01',
    publishDate: '2026-11-01',
    publishTime: '09:00',
    author: 'إدارة النظام — المشرف العام',
    publisherName: 'إدارة النظام — المشرف العام',
    isImportant: true,
    audienceType: 'supervisors',
    status: 'published',
    readBy: [],
    telegramDispatched: false,
    telegramSentCount: 0,
    telegramFailedCount: 0,
    createdAt: '2026-11-01T09:00:00.000Z',
  },
];

// ============================================================================
// LOCAL STORAGE HELPERS (Immediate Cache + Fallback)
// ============================================================================

export class TelegramAndAnnouncementsStorage {
  static getAnnouncements(): Announcement[] {
    try {
      const raw = localStorage.getItem(ANNOUNCEMENTS_STORAGE_KEY);
      if (!raw) {
        this.saveAnnouncements(DEFAULT_THREE_TIER_ANNOUNCEMENTS);
        return DEFAULT_THREE_TIER_ANNOUNCEMENTS;
      }
      const parsed = JSON.parse(raw) as Announcement[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        this.saveAnnouncements(DEFAULT_THREE_TIER_ANNOUNCEMENTS);
        return DEFAULT_THREE_TIER_ANNOUNCEMENTS;
      }
      return parsed.map((a) => normalizeAnnouncement(a));
    } catch {
      return DEFAULT_THREE_TIER_ANNOUNCEMENTS;
    }
  }

  static saveAnnouncements(list: Announcement[]): void {
    try {
      localStorage.setItem(
        ANNOUNCEMENTS_STORAGE_KEY,
        JSON.stringify(list.map((a) => normalizeAnnouncement(a)))
      );
    } catch {
      // ignore storage quota errors
    }
  }

  static getTelegramSubscriptions(): TelegramSubscriptionRecord[] {
    try {
      const raw = localStorage.getItem(TELEGRAM_SUBS_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as TelegramSubscriptionRecord[];
    } catch {
      return [];
    }
  }

  static saveTelegramSubscriptions(list: TelegramSubscriptionRecord[]): void {
    try {
      localStorage.setItem(TELEGRAM_SUBS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  static getTelegramLinkCodes(): TelegramLinkCodeRecord[] {
    try {
      const raw = localStorage.getItem(TELEGRAM_CODES_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as TelegramLinkCodeRecord[];
    } catch {
      return [];
    }
  }

  static saveTelegramLinkCodes(list: TelegramLinkCodeRecord[]): void {
    try {
      localStorage.setItem(TELEGRAM_CODES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  static getNotificationLogs(): NotificationDeliveryLog[] {
    try {
      const raw = localStorage.getItem(NOTIFICATION_LOGS_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as NotificationDeliveryLog[];
    } catch {
      return [];
    }
  }

  static saveNotificationLogs(list: NotificationDeliveryLog[]): void {
    try {
      localStorage.setItem(
        NOTIFICATION_LOGS_STORAGE_KEY,
        JSON.stringify(list.slice(0, 300))
      );
    } catch {
      // ignore
    }
  }

  static getAutoNotificationSettings(): AutomaticTelegramNotificationSettings {
    try {
      const raw = localStorage.getItem(AUTO_NOTIF_SETTINGS_STORAGE_KEY);
      if (!raw) return DEFAULT_AUTO_TELEGRAM_SETTINGS;
      return {
        ...DEFAULT_AUTO_TELEGRAM_SETTINGS,
        ...(JSON.parse(raw) as Partial<AutomaticTelegramNotificationSettings>),
      };
    } catch {
      return DEFAULT_AUTO_TELEGRAM_SETTINGS;
    }
  }

  static saveAutoNotificationSettings(
    settings: AutomaticTelegramNotificationSettings
  ): void {
    try {
      localStorage.setItem(AUTO_NOTIF_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  static getFinancialReportLogs(): FinancialReportTelegramLog[] {
    try {
      const raw = localStorage.getItem(FINANCIAL_REPORT_LOGS_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as FinancialReportTelegramLog[];
    } catch {
      return [];
    }
  }

  static saveFinancialReportLogs(list: FinancialReportTelegramLog[]): void {
    try {
      localStorage.setItem(
        FINANCIAL_REPORT_LOGS_STORAGE_KEY,
        JSON.stringify(list.slice(0, 200))
      );
    } catch {
      // ignore
    }
  }
}

export function buildTelegramAnnouncementMessage(params: {
  title: string;
  content: string;
  audienceType: AnnouncementAudienceType;
  publisherName?: string;
  publishDate?: string;
  publishTime?: string;
  linkUrl?: string;
}): string {
  const {
    title,
    content,
    audienceType,
    publisherName = 'اللجنة التنظيمية العليا — دفعة 2027',
    publishDate = new Date().toISOString().split('T')[0],
    publishTime = new Date().toISOString().split('T')[1]?.substring(0, 5) || '12:00',
    linkUrl,
  } = params;

  const audienceBadgeArabic =
    audienceType === 'general'
      ? '🌐 إعلان عام — تخرج دفعة التمريض 2027'
      : audienceType === 'students'
      ? '🎓 إعلان خاص بالطلاب — دفعة التمريض 2027'
      : audienceType === 'specific_supervisors'
      ? '🛡️ إعلان موجه لمشرفين محددين — دفعة التمريض 2027'
      : '🛡️ إعلان داخلي خاص بالمشرفين والمنظمين';

  const linkSection = linkUrl?.trim() ? `\n\n🔗 الرابط المرفق: ${linkUrl.trim()}` : '';

  return `${audienceBadgeArabic}\n📌 <b>${title.trim()}</b>\n\n${content.trim()}${linkSection}\n\n✍️ الناشر: ${publisherName}\n📅 التاريخ: ${publishDate} (${publishTime})`;
}

export function normalizeAnnouncement(a: Partial<Announcement> & { id: string }): Announcement {
  const nowIso = new Date().toISOString();
  const dateStr = a.publishDate || a.date || nowIso.split('T')[0];
  return {
    id: a.id,
    title: a.title || 'إعلان بدون عنوان',
    content: a.content || '',
    date: dateStr,
    publishDate: dateStr,
    publishTime: a.publishTime || '12:00',
    author: a.publisherName || a.author || 'اللجنة التنظيمية',
    publisherName: a.publisherName || a.author || 'اللجنة التنظيمية',
    publisherUid: a.publisherUid,
    isImportant: Boolean(a.isImportant),
    audienceType: a.audienceType || 'general',
    targetSupervisorChatIds: Array.isArray(a.targetSupervisorChatIds)
      ? a.targetSupervisorChatIds
      : undefined,
    status: a.status || 'published',
    imageUrl: a.imageUrl || undefined,
    linkUrl: a.linkUrl || undefined,
    readBy: Array.isArray(a.readBy) ? a.readBy : [],
    telegramDispatched: Boolean(a.telegramDispatched),
    telegramSentCount: Number(a.telegramSentCount) || 0,
    telegramFailedCount: Number(a.telegramFailedCount) || 0,
    createdAt: a.createdAt || nowIso,
    updatedAt: a.updatedAt || nowIso,
  };
}

/**
 * Filter announcements strictly according to user role & audience permissions (Module 4).
 * - Public visitors (not logged in): see only `published` announcements with `audienceType === 'general'`.
 * - Students (`student` / `graduate`): see `published` announcements with `audienceType === 'general'` or `'students'`. NEVER see `'supervisors'`.
 * - Supervisors (`moderator` / `supervisor`): see `published` announcements for `'general'`, `'students'`, and `'supervisors'`.
 * - Super Admin (`admin` / `super_admin`): sees all announcements (including drafts and archived in management view).
 */
export function filterAnnouncementsForViewer(params: {
  announcements: Announcement[];
  viewerRole?: 'guest' | 'student' | 'moderator' | 'admin';
  includeDraftsAndArchived?: boolean;
}): Announcement[] {
  const {
    announcements,
    viewerRole = 'guest',
    includeDraftsAndArchived = false,
  } = params;

  return announcements
    .filter((ann) => {
      const status = ann.status || 'published';
      if (!includeDraftsAndArchived && status !== 'published') {
        return false;
      }

      const audience = ann.audienceType || 'general';
      if (viewerRole === 'admin' || viewerRole === 'moderator') {
        return true;
      }
      if (viewerRole === 'student') {
        return audience === 'general' || audience === 'students';
      }
      // Guest / public visitor
      return audience === 'general';
    })
    .sort((a, b) => {
      const timeA = a.createdAt || `${a.date}T${a.publishTime || '00:00'}`;
      const timeB = b.createdAt || `${b.date}T${b.publishTime || '00:00'}`;
      return timeB.localeCompare(timeA);
    });
}

// ============================================================================
// ANNOUNCEMENTS CRUD + FIRESTORE SYNC + MARK AS READ
// ============================================================================

export async function createOrUpdateAnnouncement(params: {
  id?: string;
  title: string;
  content: string;
  audienceType: AnnouncementAudienceType;
  targetSupervisorChatIds?: string[];
  status: AnnouncementPublishStatus;
  isImportant: boolean;
  imageUrl?: string;
  linkUrl?: string;
  publisherName: string;
  publisherUid?: string;
  sendTelegramNow?: boolean;
  existingAnnouncements: Announcement[];
  telegramSubscriptions: TelegramSubscriptionRecord[];
}): Promise<{
  announcement: Announcement;
  updatedList: Announcement[];
  telegramResult?: { sentCount: number; failedCount: number; message: string };
}> {
  const {
    id,
    title,
    content,
    audienceType,
    targetSupervisorChatIds,
    status,
    isImportant,
    imageUrl,
    linkUrl,
    publisherName,
    publisherUid,
    sendTelegramNow = false,
    existingAnnouncements,
    telegramSubscriptions,
  } = params;

  const nowIso = new Date().toISOString();
  const todayDate = nowIso.split('T')[0];
  const currentTime = nowIso.split('T')[1]?.substring(0, 5) || '12:00';

  const existing = id ? existingAnnouncements.find((a) => a.id === id) : undefined;
  const annId = id || `ann-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  let announcement: Announcement = normalizeAnnouncement({
    ...existing,
    id: annId,
    title: title.trim(),
    content: content.trim(),
    date: existing?.date || todayDate,
    publishDate: status === 'published' ? todayDate : existing?.publishDate || todayDate,
    publishTime: status === 'published' ? currentTime : existing?.publishTime || currentTime,
    author: publisherName,
    publisherName,
    publisherUid: publisherUid || auth.currentUser?.uid,
    isImportant,
    audienceType,
    targetSupervisorChatIds:
      audienceType === 'specific_supervisors' ? targetSupervisorChatIds || [] : undefined,
    status,
    imageUrl: imageUrl?.trim() || undefined,
    linkUrl: linkUrl?.trim() || undefined,
    readBy: existing?.readBy || [],
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  let telegramResult: { sentCount: number; failedCount: number; message: string } | undefined;

  const autoSettings = TelegramAndAnnouncementsStorage.getAutoNotificationSettings();
  const shouldAutoDispatch =
    !existing &&
    status === 'published' &&
    autoSettings.enabled &&
    (((audienceType === 'supervisors' || audienceType === 'specific_supervisors') &&
      autoSettings.onSupervisorAnnouncement) ||
      (audienceType !== 'supervisors' &&
        audienceType !== 'specific_supervisors' &&
        autoSettings.onNewAnnouncement));

  if (status === 'published' && (sendTelegramNow || shouldAutoDispatch)) {
    const syncedSubs = await syncAutoTelegramSubscribersFromServer({
      existingSubscriptions: telegramSubscriptions,
    });

    const targetAudienceMap: Record<
      AnnouncementAudienceType,
      'all' | 'students' | 'supervisors' | 'specific_supervisors'
    > = {
      general: 'all',
      students: 'students',
      supervisors: 'supervisors',
      specific_supervisors: 'specific_supervisors',
    };

    const formattedTelegramMessage = buildTelegramAnnouncementMessage({
      title: announcement.title,
      content: announcement.content || '',
      audienceType,
      publisherName: announcement.publisherName,
      publishDate: announcement.publishDate,
      publishTime: announcement.publishTime,
      linkUrl: announcement.linkUrl,
    });

    const dispatchRes = await dispatchTelegramNotification({
      title: announcement.title,
      messageText: formattedTelegramMessage,
      targetAudience: targetAudienceMap[audienceType],
      targetSupervisorChatIds: announcement.targetSupervisorChatIds,
      relatedAnnouncementId: announcement.id,
      imageUrl: announcement.imageUrl,
      linkUrl: announcement.linkUrl,
      sentBy: publisherName,
      sentByUid: publisherUid,
      subscriptions: syncedSubs,
      idempotencyKey: `ann-pub-${announcement.id}-${announcement.updatedAt}`,
      isAutomaticEvent: !sendTelegramNow && shouldAutoDispatch,
    });

    announcement = {
      ...announcement,
      telegramDispatched: true,
      telegramSentCount: (announcement.telegramSentCount || 0) + dispatchRes.sentCount,
      telegramFailedCount: dispatchRes.failedCount,
    };

    telegramResult = {
      sentCount: dispatchRes.sentCount,
      failedCount: dispatchRes.failedCount,
      message: dispatchRes.message,
    };
  }

  const updatedList = existing
    ? existingAnnouncements.map((a) => (a.id === annId ? announcement : a))
    : [announcement, ...existingAnnouncements];

  TelegramAndAnnouncementsStorage.saveAnnouncements(updatedList);
  syncPublishedAnnouncementsToBotServer(updatedList).catch(() => {});

  if (auth.currentUser) {
    try {
      const cleanDoc = Object.fromEntries(
        Object.entries(announcement).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'announcements', announcement.id), cleanDoc, { merge: true });
    } catch (e) {
      console.warn('Firestore save announcement notice:', e);
    }
  }

  await recordSystemAuditLog({
    action: existing ? 'تعديل إعلان في نظام الإعلانات الثلاثي' : 'نشر/إنشاء إعلان جديد',
    performedBy: publisherName,
    actorUid: publisherUid,
    previousValue: existing ? existing.title : undefined,
    newValue: announcement.title,
    details: `${existing ? 'تم تحديث' : 'تم إنشاء'} إعلان "${announcement.title}" — النوع: (${
      audienceType === 'general'
        ? 'إعلان عام'
        : audienceType === 'students'
        ? 'إعلان الطلاب'
        : audienceType === 'specific_supervisors'
        ? 'مشرفون محددون'
        : 'إعلان المشرفين'
    }) — الحالة: (${
      status === 'published' ? 'منشور' : status === 'draft' ? 'مسودة' : 'مؤرشف'
    }).`,
    operationCategory: existing ? 'announcement_edited' : 'announcement_published',
    entityType: 'announcement',
  });

  return { announcement, updatedList, telegramResult };
}

export async function syncPublishedAnnouncementsToBotServer(
  announcements: Announcement[]
): Promise<void> {
  try {
    const published = announcements.filter((a) => (a.status || 'published') === 'published');
    await platformFetch('/api/telegram/sync-announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ announcements: published }),
    });
  } catch {
    // ignore background sync errors
  }
}

export async function deleteAnnouncementRecord(params: {
  announcementId: string;
  actorName: string;
  actorUid?: string;
  existingAnnouncements: Announcement[];
}): Promise<Announcement[]> {
  const { announcementId, actorName, actorUid, existingAnnouncements } = params;
  const target = existingAnnouncements.find((a) => a.id === announcementId);
  const updatedList = existingAnnouncements.filter((a) => a.id !== announcementId);
  TelegramAndAnnouncementsStorage.saveAnnouncements(updatedList);
  syncPublishedAnnouncementsToBotServer(updatedList).catch(() => {});

  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, 'announcements', announcementId));
    } catch (e) {
      console.warn('Firestore delete announcement notice:', e);
    }
  }

  if (target) {
    await recordSystemAuditLog({
      action: 'حذف إعلان من النظام',
      performedBy: actorName,
      actorUid,
      details: `تم حذف الإعلان "${target.title}" (النوع: ${target.audienceType}).`,
      operationCategory: 'announcement_deleted',
      entityType: 'announcement',
    });
  }

  return updatedList;
}

export async function markAnnouncementAsReadByUser(params: {
  announcementId: string;
  userId: string;
  existingAnnouncements: Announcement[];
}): Promise<Announcement[]> {
  const { announcementId, userId, existingAnnouncements } = params;
  if (!userId) return existingAnnouncements;

  const updatedList = existingAnnouncements.map((ann) => {
    if (ann.id !== announcementId) return ann;
    const readSet = new Set(ann.readBy || []);
    if (readSet.has(userId)) return ann;
    readSet.add(userId);
    const updatedAnn: Announcement = {
      ...ann,
      readBy: Array.from(readSet),
      updatedAt: new Date().toISOString(),
    };

    if (auth.currentUser) {
      const cleanDoc = Object.fromEntries(
        Object.entries(updatedAnn).filter(([_, v]) => v !== undefined)
      );
      setDoc(doc(db, 'announcements', updatedAnn.id), cleanDoc, { merge: true }).catch(
        () => {}
      );
    }

    return updatedAnn;
  });

  TelegramAndAnnouncementsStorage.saveAnnouncements(updatedList);
  return updatedList;
}

// ============================================================================
// MODULE 3: TELEGRAM BOT INTEGRATION, AUTO /START SUBSCRIPTION & ACCOUNT LINKING
// ============================================================================

/**
 * Fetches automatic `/start` and deep-link verified subscribers from `/api/telegram/subscribers`
 * and merges them into the platform's `telegram_subscriptions` list.
 * - Any anonymous user pressing `/start` without linking their account is registered as `'public'` (`isVerifiedRole: false`),
 *   and does NOT receive student-only or supervisor-only announcements until verified.
 * - Any user who links their account via the one-click deep link (`?start=LINK_<token>`) gets their verified role
 *   (`'student' | 'supervisor' | 'admin'`, `isVerifiedRole: true`) synced automatically.
 */
export async function syncAutoTelegramSubscribersFromServer(params: {
  existingSubscriptions: TelegramSubscriptionRecord[];
}): Promise<TelegramSubscriptionRecord[]> {
  const { existingSubscriptions } = params;
  try {
    const res = await platformFetch('/api/telegram/subscribers');
    if (!res.ok) return existingSubscriptions;
    const data = await res.json();
    if (!data?.ok || !Array.isArray(data.subscribers)) {
      return existingSubscriptions;
    }

    const byChatId = new Map<string, TelegramSubscriptionRecord>();
    existingSubscriptions.forEach((s) => {
      if (s.chatId) byChatId.set(String(s.chatId).trim(), s);
    });

    let changed = false;
    for (const srvSub of data.subscribers) {
      const cid = String(srvSub.chatId || '').trim();
      if (!cid) continue;

      const existing = byChatId.get(cid);
      const srvRole: 'public' | 'student' | 'supervisor' | 'admin' =
        srvSub.role === 'admin'
          ? 'admin'
          : srvSub.role === 'supervisor'
          ? 'supervisor'
          : srvSub.role === 'student' && srvSub.isVerifiedRole
          ? 'student'
          : 'public';
      const srvVerified = Boolean(srvSub.isVerifiedRole || srvSub.roleVerifiedByAdmin);

      if (!existing) {
        const newRecord: TelegramSubscriptionRecord = {
          id: `tg-sub-${cid}`,
          chatId: cid,
          userId: srvSub.userId || `tg-public-${cid}`,
          studentId: srvSub.studentId || undefined,
          studentNumber: srvSub.studentNumber ? Number(srvSub.studentNumber) : undefined,
          telegramUsername: srvSub.telegramUsername || undefined,
          telegramFirstName: srvSub.telegramFirstName || undefined,
          fullName:
            srvSub.fullName ||
            srvSub.telegramFirstName ||
            `مشترك Telegram #${cid.slice(-4)}`,
          role: srvRole,
          category: srvRole,
          isVerifiedRole: srvVerified,
          roleVerifiedByAdmin: Boolean(srvSub.roleVerifiedByAdmin),
          autoSubscribedViaStart: srvSub.autoSubscribedViaStart ?? !srvVerified,
          welcomeSentAt: srvSub.welcomeSentAt || undefined,
          status:
            srvSub.status === 'unsubscribed'
              ? 'unsubscribed'
              : srvSub.status === 'blocked_by_user'
              ? 'blocked_by_user'
              : 'active',
          notificationsEnabled: srvSub.status === 'active',
          linkedAt: srvSub.linkedAt || srvSub.subscribedAt || new Date().toISOString(),
          updatedAt: srvSub.updatedAt || new Date().toISOString(),
        };
        byChatId.set(cid, newRecord);
        changed = true;

        if (auth.currentUser) {
          const cleanSub = Object.fromEntries(
            Object.entries(newRecord).filter(([_, v]) => v !== undefined)
          );
          setDoc(doc(db, 'telegram_subscriptions', newRecord.id), cleanSub, {
            merge: true,
          }).catch(() => {});
        }
      } else {
        const roleNewlyVerifiedOnServer = srvVerified && !existing.isVerifiedRole;
        const statusChanged =
          existing.status !== srvSub.status &&
          (srvSub.updatedAt || '') >= (existing.updatedAt || '');

        if (roleNewlyVerifiedOnServer || statusChanged) {
          const updatedRecord: TelegramSubscriptionRecord = {
            ...existing,
            userId: roleNewlyVerifiedOnServer ? srvSub.userId || existing.userId : existing.userId,
            studentId: roleNewlyVerifiedOnServer
              ? srvSub.studentId || existing.studentId
              : existing.studentId,
            studentNumber: roleNewlyVerifiedOnServer
              ? srvSub.studentNumber || existing.studentNumber
              : existing.studentNumber,
            fullName: roleNewlyVerifiedOnServer
              ? srvSub.fullName || existing.fullName
              : existing.fullName,
            role: roleNewlyVerifiedOnServer ? srvRole : existing.role,
            category: roleNewlyVerifiedOnServer ? srvRole : existing.category,
            isVerifiedRole: Boolean(existing.isVerifiedRole || srvVerified),
            roleVerifiedByAdmin: Boolean(
              existing.roleVerifiedByAdmin || srvSub.roleVerifiedByAdmin
            ),
            autoSubscribedViaStart: roleNewlyVerifiedOnServer
              ? false
              : existing.autoSubscribedViaStart,
            telegramUsername: srvSub.telegramUsername || existing.telegramUsername,
            telegramFirstName: srvSub.telegramFirstName || existing.telegramFirstName,
            status: srvSub.status || existing.status,
            notificationsEnabled: (srvSub.status || existing.status) === 'active',
            updatedAt: srvSub.updatedAt || new Date().toISOString(),
          };
          byChatId.set(cid, updatedRecord);
          changed = true;

          if (auth.currentUser) {
            const cleanSub = Object.fromEntries(
              Object.entries(updatedRecord).filter(([_, v]) => v !== undefined)
            );
            setDoc(doc(db, 'telegram_subscriptions', updatedRecord.id), cleanSub, {
              merge: true,
            }).catch(() => {});
          }
        }
      }
    }

    const mergedList = Array.from(byChatId.values());
    if (changed) {
      TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(mergedList);
    }
    return mergedList;
  } catch {
    return existingSubscriptions;
  }
}

/**
 * Allows Admin to explicitly verify or update a Telegram subscriber's role (`'public' | 'student' | 'supervisor'`).
 * Guarantees that Student-only and Supervisor-only announcements are NEVER sent to unverified public users.
 */
export async function verifyTelegramSubscriberSupervisorRole(params: {
  subscriptionId: string;
  isVerifiedSupervisor: boolean;
  targetRoleOverride?: 'public' | 'student' | 'supervisor';
  existingSubscriptions: TelegramSubscriptionRecord[];
  actorName: string;
}): Promise<TelegramSubscriptionRecord[]> {
  const {
    subscriptionId,
    isVerifiedSupervisor,
    targetRoleOverride,
    existingSubscriptions,
    actorName,
  } = params;
  const nowIso = new Date().toISOString();
  let targetRecord: TelegramSubscriptionRecord | undefined;

  const newRole: 'public' | 'student' | 'supervisor' =
    targetRoleOverride || (isVerifiedSupervisor ? 'supervisor' : 'student');

  const updatedSubscriptions = existingSubscriptions.map((sub) => {
    if (sub.id === subscriptionId || sub.chatId === subscriptionId) {
      const updated: TelegramSubscriptionRecord = {
        ...sub,
        role: newRole,
        category: newRole,
        isVerifiedRole: newRole !== 'public',
        roleVerifiedByAdmin: newRole === 'supervisor',
        autoSubscribedViaStart: newRole === 'public',
        updatedAt: nowIso,
      };
      targetRecord = updated;
      return updated;
    }
    return sub;
  });

  TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

  if (auth.currentUser && targetRecord) {
    try {
      const cleanSub = Object.fromEntries(
        Object.entries(targetRecord).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'telegram_subscriptions', targetRecord.id), cleanSub, {
        merge: true,
      });
    } catch (e) {
      console.warn('Firestore verifyTelegramSubscriberSupervisorRole notice:', e);
    }
  }

  if (targetRecord) {
    const roleLabel =
      newRole === 'supervisor'
        ? 'مشرف موثق'
        : newRole === 'student'
        ? 'طالب موثق'
        : 'مشترك عام';
    await recordSystemAuditLog({
      action: `تحديث دور مشترك بوت Telegram إلى (${roleLabel})`,
      performedBy: actorName,
      details: `تم تحديث الفئة المعتمدة للمشترك "${targetRecord.fullName}" (Chat ID: ${targetRecord.chatId}) إلى (${roleLabel}).`,
      entityType: 'telegram_subscription',
    });
  }

  return updatedSubscriptions;
}

/**
 * Generates a single-use, expiring deep-link token on the server (`/api/telegram/create-link-token`)
 * and stores it in Firestore (`telegram_link_codes`) so a logged-in user can click «ربط حسابي بتيليجرام»
 * and open `https://t.me/<BOT>?start=LINK_<TOKEN>` without typing any manual code.
 */
export async function generateTelegramLinkCode(params: {
  userId: string;
  userName: string;
  userRole: 'student' | 'supervisor' | 'admin';
  studentId?: string;
  studentNumber?: number;
  existingCodes: TelegramLinkCodeRecord[];
}): Promise<{
  codeRecord: TelegramLinkCodeRecord;
  updatedCodes: TelegramLinkCodeRecord[];
}> {
  const {
    userId,
    userName,
    userRole,
    studentId,
    studentNumber,
    existingCodes,
  } = params;

  const now = new Date();
  let expires = new Date(now.getTime() + 30 * 60 * 1000);
  let code = `LINK_${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`;
  let deepLinkUrl: string | undefined;

  try {
    const res = await platformFetch('/api/telegram/create-link-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        fullName: userName,
        role: userRole,
        studentId,
        studentNumber,
      }),
    });
    const data = await res.json();
    if (res.ok && data?.ok && data.token) {
      code = String(data.token);
      deepLinkUrl = data.deepLinkUrl;
      if (data.expiresAt) {
        expires = new Date(data.expiresAt);
      }
    }
  } catch {
    // Fallback if offline
  }

  const codeRecord: TelegramLinkCodeRecord = {
    code,
    userId,
    studentId,
    studentNumber,
    userName,
    fullName: userName,
    userRole,
    role: userRole,
    category: userRole,
    deepLinkUrl,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    isUsed: false,
    used: false,
  };

  const filtered = existingCodes.filter(
    (c) => !(c.userId === userId && !c.isUsed)
  );
  const updatedCodes = [codeRecord, ...filtered];
  TelegramAndAnnouncementsStorage.saveTelegramLinkCodes(updatedCodes);

  if (auth.currentUser) {
    try {
      const cleanDoc = Object.fromEntries(
        Object.entries(codeRecord).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'telegram_link_codes', code), cleanDoc);
    } catch (e) {
      console.warn('Firestore save telegram_link_code notice:', e);
    }
  }

  return { codeRecord, updatedCodes };
}

/**
 * Links a Telegram chatId to a verified user/student record (either via Deep Link or Admin assignment).
 */
export async function linkTelegramChatToAccount(params: {
  chatId: string;
  telegramUsername?: string;
  telegramFirstName?: string;
  userId: string;
  userName: string;
  userRole: 'student' | 'supervisor' | 'admin';
  studentId?: string;
  studentNumber?: number;
  linkCodeUsed?: string;
  existingSubscriptions: TelegramSubscriptionRecord[];
  existingCodes: TelegramLinkCodeRecord[];
  existingStudents: ScrubStudent[];
  actorName: string;
}): Promise<{
  subscription: TelegramSubscriptionRecord;
  updatedSubscriptions: TelegramSubscriptionRecord[];
  updatedCodes: TelegramLinkCodeRecord[];
  updatedStudents: ScrubStudent[];
}> {
  const {
    chatId,
    telegramUsername,
    telegramFirstName,
    userId,
    userName,
    userRole,
    studentId,
    studentNumber,
    linkCodeUsed,
    existingSubscriptions,
    existingCodes,
    existingStudents,
    actorName,
  } = params;

  const cleanChatId = String(chatId).trim();
  const nowIso = new Date().toISOString();
  const subId = `tg-sub-${cleanChatId}`;

  const subscription: TelegramSubscriptionRecord = {
    id: subId,
    chatId: cleanChatId,
    telegramUsername: telegramUsername?.replace(/^@/, '').trim() || undefined,
    telegramFirstName: telegramFirstName?.trim() || undefined,
    userId,
    studentId,
    studentNumber,
    fullName: userName,
    role: userRole,
    category: userRole,
    isVerifiedRole: true,
    roleVerifiedByAdmin: userRole === 'supervisor' || userRole === 'admin',
    autoSubscribedViaStart: false,
    status: 'active',
    notificationsEnabled: true,
    linkedAt: nowIso,
    updatedAt: nowIso,
  };

  const filteredSubs = existingSubscriptions.filter(
    (s) =>
      s.id !== subId &&
      s.chatId !== cleanChatId &&
      !(studentId && s.studentId === studentId) &&
      !(userId && s.userId === userId)
  );
  const updatedSubscriptions = [subscription, ...filteredSubs];
  TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

  const updatedCodes = existingCodes.map((c) =>
    linkCodeUsed && c.code.toUpperCase() === linkCodeUsed.toUpperCase()
      ? { ...c, isUsed: true, used: true, usedByChatId: cleanChatId, usedAt: nowIso }
      : c
  );
  TelegramAndAnnouncementsStorage.saveTelegramLinkCodes(updatedCodes);

  const updatedStudents = existingStudents.map((stu) => {
    if (
      (studentId && stu.id === studentId) ||
      (userId && stu.linkedUserId === userId)
    ) {
      const updatedStu: ScrubStudent = {
        ...stu,
        telegramChatId: cleanChatId,
        telegramUsername: subscription.telegramUsername || stu.telegramUsername,
        telegramSubStatus: 'active',
        telegramNotificationsEnabled: true,
        updatedAt: nowIso,
      };
      if (auth.currentUser) {
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStu).filter(([_, v]) => v !== undefined)
        );
        setDoc(doc(db, 'scrub_students', updatedStu.id), cleanStu, {
          merge: true,
        }).catch(() => {});
      }
      return updatedStu;
    }
    return stu;
  });

  if (auth.currentUser) {
    try {
      const cleanSub = Object.fromEntries(
        Object.entries(subscription).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'telegram_subscriptions', subId), cleanSub, {
        merge: true,
      });
      if (linkCodeUsed) {
        await setDoc(
          doc(db, 'telegram_link_codes', linkCodeUsed),
          { isUsed: true, used: true, usedByChatId: cleanChatId, usedAt: nowIso },
          { merge: true }
        );
      }
    } catch (e) {
      console.warn('Firestore linkTelegramChatToAccount notice:', e);
    }
  }

  await recordSystemAuditLog({
    action: 'ربط حساب بوت Telegram مع مستخدم/طالب موثق',
    performedBy: actorName,
    details: `تم ربط معرف المحادثة (${cleanChatId}) بالحساب "${userName}" (الفئة: ${userRole}).`,
    studentId,
    studentName: userName,
    operationCategory: 'telegram_linked',
    entityType: 'telegram_subscription',
  });

  return {
    subscription,
    updatedSubscriptions,
    updatedCodes,
    updatedStudents,
  };
}

/**
 * Unlinks or changes subscription status (`unsubscribed` or `blocked_by_user`).
 */
export async function updateTelegramSubscriptionStatus(params: {
  subscriptionId: string;
  newStatus: 'active' | 'unsubscribed' | 'blocked_by_user';
  existingSubscriptions: TelegramSubscriptionRecord[];
  existingStudents: ScrubStudent[];
  actorName: string;
}): Promise<{
  updatedSubscriptions: TelegramSubscriptionRecord[];
  updatedStudents: ScrubStudent[];
}> {
  const {
    subscriptionId,
    newStatus,
    existingSubscriptions,
    existingStudents,
    actorName,
  } = params;
  const nowIso = new Date().toISOString();

  let targetSub: TelegramSubscriptionRecord | undefined;
  const updatedSubscriptions: TelegramSubscriptionRecord[] = existingSubscriptions.map(
    (sub): TelegramSubscriptionRecord => {
      if (sub.id === subscriptionId || sub.chatId === subscriptionId) {
        const modified: TelegramSubscriptionRecord = {
          ...sub,
          status: newStatus,
          notificationsEnabled: newStatus === 'active',
          updatedAt: nowIso,
        };
        targetSub = modified;
        return modified;
      }
      return sub;
    }
  );

  TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

  const updatedStudents = existingStudents.map((stu) => {
    if (
      targetSub &&
      (stu.id === targetSub.studentId || stu.telegramChatId === targetSub.chatId)
    ) {
      const updatedStu: ScrubStudent = {
        ...stu,
        telegramSubStatus: newStatus,
        telegramNotificationsEnabled: newStatus === 'active',
        updatedAt: nowIso,
      };
      if (auth.currentUser) {
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStu).filter(([_, v]) => v !== undefined)
        );
        setDoc(doc(db, 'scrub_students', updatedStu.id), cleanStu, {
          merge: true,
        }).catch(() => {});
      }
      return updatedStu;
    }
    return stu;
  });

  if (auth.currentUser && targetSub) {
    try {
      const cleanSub = Object.fromEntries(
        Object.entries(targetSub).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'telegram_subscriptions', targetSub.id), cleanSub, {
        merge: true,
      });
    } catch (e) {
      console.warn('Firestore updateTelegramSubscriptionStatus notice:', e);
    }
  }

  if (targetSub) {
    await recordSystemAuditLog({
      action:
        newStatus === 'active'
          ? 'إعادة تفعيل اشتراك إشعارات Telegram'
          : 'إيقاف/إلغاء اشتراك إشعارات Telegram',
      performedBy: actorName,
      details: `تم تحديث حالة اشتراك Telegram للمستخدم "${targetSub.fullName}" (${targetSub.chatId}) إلى (${newStatus}).`,
      studentId: targetSub.studentId,
      studentName: targetSub.fullName,
      entityType: 'telegram_subscription',
    });
  }

  return { updatedSubscriptions, updatedStudents };
}

/**
 * Helper to return the Arabic label for an AnnouncementAudienceType
 */
export function getAnnouncementAudienceLabelArabic(
  audience?: AnnouncementAudienceType
): string {
  if (audience === 'supervisors') return 'المشرفون فقط';
  if (audience === 'students') return 'الطلاب فقط';
  return 'الجميع (إعلان عام)';
}

/**
 * Helper to check if a Telegram subscriber has a verified Student role
 * (linked via website deep-link, linked to a studentId, or explicitly verified by Admin — NOT an anonymous public /start subscriber).
 */
export function isVerifiedStudentSubscriber(sub: TelegramSubscriptionRecord): boolean {
  const r = sub.role || sub.category || 'public';
  if (r !== 'student') return false;
  if (sub.isVerifiedRole === true) return true;
  if (sub.studentId) return true;
  if (
    sub.userId &&
    !sub.userId.startsWith('tg-auto-') &&
    !sub.userId.startsWith('tg-public-')
  ) {
    return true;
  }
  return sub.autoSubscribedViaStart === false;
}

/**
 * Helper to check if a Telegram subscriber has a verified Supervisor/Admin role.
 */
export function isVerifiedSupervisorOrAdminSubscriber(
  sub: TelegramSubscriptionRecord
): boolean {
  const r = sub.role || sub.category || 'public';
  if (r === 'admin') return true;
  if (r === 'supervisor') {
    return (
      sub.roleVerifiedByAdmin === true ||
      sub.isVerifiedRole === true ||
      Boolean(
        sub.userId &&
          !sub.userId.startsWith('tg-auto-') &&
          !sub.userId.startsWith('tg-public-')
      )
    );
  }
  return false;
}

/**
 * Checks Telegram Bot backend status (/api/telegram/status)
 */
export async function fetchTelegramBotServerStatus(): Promise<{
  configured: boolean;
  botUsername?: string;
  botFirstName?: string;
  webhookUrl?: string;
  pendingUpdateCount?: number;
  hasSecretToken?: boolean;
  autoSubscribersCount?: number;
  messageArabic: string;
}> {
  try {
    const res = await platformFetch('/api/telegram/status');
    if (!res.ok) {
      return {
        configured: false,
        messageArabic: 'تعذر الاتصال بخدمة فحص حالة بوت Telegram على الخادم.',
      };
    }
    return await res.json();
  } catch {
    return {
      configured: false,
      messageArabic: 'الخادم المحلي غير متصل حالياً أو لم يتم إعداد TELEGRAM_BOT_TOKEN بعد.',
    };
  }
}

/**
 * Dispatches targeted Telegram notifications via `/api/telegram/send`
 * and logs delivery status in `notification_logs`.
 * Enforces strict 3-Tier Role Verification:
 * - `all` (الجميع): all active subscribers (public, students, supervisors, admins).
 * - `students` (الطلاب فقط): ONLY verified student subscribers (`isVerifiedStudentSubscriber`). Anonymous `/start` users are excluded.
 * - `supervisors` (المشرفون فقط): ONLY verified supervisor/admin subscribers (`isVerifiedSupervisorOrAdminSubscriber`).
 */
export async function dispatchTelegramNotification(params: {
  title: string;
  messageText: string;
  targetAudience:
    | 'all'
    | 'students'
    | 'supervisors'
    | 'specific_supervisors'
    | 'admins'
    | 'individual';
  targetSupervisorChatIds?: string[];
  targetStudentId?: string;
  targetUserId?: string;
  targetChatIdOverride?: string;
  relatedAnnouncementId?: string;
  imageUrl?: string;
  linkUrl?: string;
  sentBy: string;
  sentByUid?: string;
  subscriptions: TelegramSubscriptionRecord[];
  idempotencyKey?: string;
  isAutomaticEvent?: boolean;
}): Promise<{
  success: boolean;
  sentCount: number;
  failedCount: number;
  blockedChatIds: string[];
  logRecord: NotificationDeliveryLog;
  message: string;
}> {
  const {
    title,
    messageText,
    targetAudience,
    targetSupervisorChatIds,
    targetStudentId,
    targetUserId,
    targetChatIdOverride,
    relatedAnnouncementId,
    imageUrl,
    linkUrl,
    sentBy,
    sentByUid,
    subscriptions,
    idempotencyKey = `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    isAutomaticEvent = false,
  } = params;

  const existingLogs = TelegramAndAnnouncementsStorage.getNotificationLogs();
  const duplicateLog = existingLogs.find(
    (l) => l.idempotencyKey === idempotencyKey && l.sentCount > 0
  );
  if (duplicateLog) {
    return {
      success: true,
      sentCount: duplicateLog.sentCount,
      failedCount: duplicateLog.failedCount,
      blockedChatIds: [],
      logRecord: duplicateLog,
      message: 'تم منع إرسال الإشعار المكرر تلقائياً (تم إرساله مسبقاً بنفس المفتاح).',
    };
  }

  const alreadyDeliveredForAnnouncement = new Set<string>();
  if (relatedAnnouncementId) {
    for (const prevLog of existingLogs) {
      if (
        (prevLog.relatedAnnouncementId === relatedAnnouncementId ||
          prevLog.announcementId === relatedAnnouncementId) &&
        Array.isArray(prevLog.successfulChatIds)
      ) {
        prevLog.successfulChatIds.forEach((cid) => alreadyDeliveredForAnnouncement.add(cid));
      }
    }
  }

  const eligibleSubs = subscriptions.filter((sub) => {
    if (
      sub.status !== 'active' ||
      sub.notificationsEnabled === false ||
      !sub.chatId ||
      String(sub.chatId).startsWith('PENDING_')
    ) {
      return false;
    }
    const subRole = sub.role || sub.category || 'public';

    if (targetAudience === 'individual') {
      if (targetChatIdOverride && sub.chatId === targetChatIdOverride) return true;
      if (targetStudentId && sub.studentId === targetStudentId) return true;
      if (targetUserId && sub.userId === targetUserId) return true;
      return false;
    }
    if (targetAudience === 'specific_supervisors') {
      if (!isVerifiedSupervisorOrAdminSubscriber(sub)) return false;
      const targetSet = new Set((targetSupervisorChatIds || []).map((c) => String(c).trim()));
      return targetSet.has(String(sub.chatId).trim()) || targetSet.has(sub.id);
    }
    if (targetAudience === 'students') {
      return isVerifiedStudentSubscriber(sub);
    }
    if (targetAudience === 'supervisors') {
      return isVerifiedSupervisorOrAdminSubscriber(sub);
    }
    if (targetAudience === 'admins') {
      return subRole === 'admin';
    }
    return true;
  });

  const chatIds = Array.from(
    new Set(
      targetChatIdOverride
        ? [targetChatIdOverride, ...eligibleSubs.map((s) => s.chatId)]
        : eligibleSubs.map((s) => s.chatId)
    )
  ).filter((cid) => Boolean(cid) && !alreadyDeliveredForAnnouncement.has(cid));

  const nowIso = new Date().toISOString();
  const logId = `nlog-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  let sentCount = 0;
  let failedCount = 0;
  let successfulChatIds: string[] = [];
  let failedChatIds: string[] = [];
  let blockedChatIds: string[] = [];
  let errorDetails = '';

  if (chatIds.length > 0) {
    try {
      const response = await platformFetch('/api/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatIds,
          text: messageText,
          parseMode: 'HTML',
          imageUrl,
          linkUrl,
          idempotencyKey,
          announcementId: relatedAnnouncementId,
        }),
      });
      const data = await response.json();
      if (response.ok && data) {
        sentCount = Number(data.sentCount) || 0;
        failedCount = Number(data.failedCount) || 0;
        successfulChatIds = Array.isArray(data.successfulChatIds)
          ? data.successfulChatIds
          : [];
        failedChatIds = Array.isArray(data.failedChatIds)
          ? data.failedChatIds
          : [];
        blockedChatIds = Array.isArray(data.blockedChatIds)
          ? data.blockedChatIds
          : [];
        if (data.errorSummary) {
          errorDetails = data.errorSummary;
        }
      } else {
        failedCount = chatIds.length;
        failedChatIds = [...chatIds];
        errorDetails =
          data?.message ||
          'لم يتم إرسال الرسالة عبر Telegram API (تأكد من إضافة TELEGRAM_BOT_TOKEN في إعدادات البيئة).';
      }
    } catch (err: any) {
      failedCount = chatIds.length;
      failedChatIds = [...chatIds];
      errorDetails = err?.message || 'خطأ في الاتصال بخادم إرسال Telegram.';
    }
  } else if (alreadyDeliveredForAnnouncement.size > 0) {
    errorDetails = 'تم إرسال هذا الإعلان مسبقاً لجميع المشتركين المستهدفين (منع التكرار مفعّل).';
  } else {
    errorDetails = 'لا يوجد مشتركون موثقون مفعلون في هذه الفئة لديهم معرف محادثة (chatId) مربوط حالياً.';
  }

  const logRecord: NotificationDeliveryLog = {
    id: logId,
    idempotencyKey,
    title,
    message: messageText,
    messageText,
    targetAudience,
    targetScope: targetAudience,
    targetStudentId,
    targetUserId,
    relatedAnnouncementId,
    announcementId: relatedAnnouncementId,
    imageUrl,
    linkUrl,
    totalTargeted: chatIds.length,
    totalTargets: chatIds.length,
    sentCount,
    failedCount,
    blockedCount: blockedChatIds.length,
    successfulChatIds,
    failedChatIds,
    retryCount: 0,
    isAutomaticEvent,
    status:
      chatIds.length === 0
        ? 'failed'
        : failedCount === 0
        ? 'completed'
        : sentCount > 0
        ? 'partial'
        : 'failed',
    errorDetails: errorDetails || undefined,
    sentBy,
    sentByName: sentBy,
    sentByUid,
    createdAt: nowIso,
  };

  TelegramAndAnnouncementsStorage.saveNotificationLogs([logRecord, ...existingLogs]);

  if (auth.currentUser) {
    try {
      const cleanLog = Object.fromEntries(
        Object.entries(logRecord).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'notification_logs', logId), cleanLog);
    } catch (e) {
      console.warn('Firestore save notification_log notice:', e);
    }
  }

  return {
    success: sentCount > 0,
    sentCount,
    failedCount,
    blockedChatIds,
    logRecord,
    message:
      chatIds.length === 0
        ? errorDetails
        : sentCount > 0
        ? `تم إرسال إشعار Telegram بنجاح إلى (${sentCount}) مشترك${
            failedCount > 0 ? ` — تعذر الإرسال لـ (${failedCount})` : ''
          }.`
        : `تعذر الإرسال عبر Telegram: ${errorDetails}`,
  };
}

/**
 * Retries sending ONLY the failed messages (`failedChatIds`) of a previous NotificationDeliveryLog
 * without duplicating messages that already succeeded (`successfulChatIds`).
 */
export async function retryFailedTelegramNotification(params: {
  logId: string;
  existingLogs: NotificationDeliveryLog[];
  actorName: string;
}): Promise<{
  success: boolean;
  newlySentCount: number;
  stillFailedCount: number;
  updatedLogs: NotificationDeliveryLog[];
  message: string;
}> {
  const { logId, existingLogs, actorName } = params;
  const targetLog = existingLogs.find((l) => l.id === logId);

  if (!targetLog) {
    return {
      success: false,
      newlySentCount: 0,
      stillFailedCount: 0,
      updatedLogs: existingLogs,
      message: 'لم يتم العثور على سجل الإشعار المطلوب.',
    };
  }

  const failedList = Array.isArray(targetLog.failedChatIds)
    ? targetLog.failedChatIds.filter(Boolean)
    : [];

  if (failedList.length === 0) {
    return {
      success: false,
      newlySentCount: 0,
      stillFailedCount: 0,
      updatedLogs: existingLogs,
      message: 'لا توجد رسائل فاشلة مسجلة في هذا الإشعار لإعادة محاولة إرسالها.',
    };
  }

  let newlySentCount = 0;
  let stillFailedCount = 0;
  let newlySucceededIds: string[] = [];
  let remainingFailedIds: string[] = [];
  let errorDetails = '';

  try {
    const response = await platformFetch('/api/telegram/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatIds: failedList,
        text: targetLog.messageText || targetLog.message,
        parseMode: 'HTML',
        imageUrl: targetLog.imageUrl,
        linkUrl: targetLog.linkUrl,
        announcementId: targetLog.relatedAnnouncementId || targetLog.announcementId,
        isRetry: true,
        idempotencyKey: `${targetLog.idempotencyKey}-retry-${(targetLog.retryCount || 0) + 1}`,
      }),
    });
    const data = await response.json();
    if (response.ok && data) {
      newlySentCount = Number(data.sentCount) || 0;
      stillFailedCount = Number(data.failedCount) || 0;
      newlySucceededIds = Array.isArray(data.successfulChatIds)
        ? data.successfulChatIds
        : [];
      remainingFailedIds = Array.isArray(data.failedChatIds)
        ? data.failedChatIds
        : [];
      if (data.errorSummary) {
        errorDetails = data.errorSummary;
      }
    } else {
      stillFailedCount = failedList.length;
      remainingFailedIds = [...failedList];
      errorDetails = data?.message || 'تعذر إعادة الإرسال عبر Telegram API.';
    }
  } catch (err: any) {
    stillFailedCount = failedList.length;
    remainingFailedIds = [...failedList];
    errorDetails = err?.message || 'خطأ في الاتصال بخادم إرسال Telegram.';
  }

  const nowIso = new Date().toISOString();
  const combinedSucceeded = Array.from(
    new Set([...(targetLog.successfulChatIds || []), ...newlySucceededIds])
  );
  const totalSentNow = combinedSucceeded.length || targetLog.sentCount + newlySentCount;

  const updatedLog: NotificationDeliveryLog = {
    ...targetLog,
    sentCount: totalSentNow,
    failedCount: remainingFailedIds.length,
    successfulChatIds: combinedSucceeded,
    failedChatIds: remainingFailedIds,
    retryCount: (targetLog.retryCount || 0) + 1,
    lastRetriedAt: nowIso,
    status:
      remainingFailedIds.length === 0
        ? 'completed'
        : totalSentNow > 0
        ? 'partial'
        : 'failed',
    errorDetails:
      remainingFailedIds.length === 0 ? undefined : errorDetails || targetLog.errorDetails,
  };

  const updatedLogs = existingLogs.map((l) => (l.id === logId ? updatedLog : l));
  TelegramAndAnnouncementsStorage.saveNotificationLogs(updatedLogs);

  if (auth.currentUser) {
    try {
      const cleanLog = Object.fromEntries(
        Object.entries(updatedLog).filter(([_, v]) => v !== undefined)
      );
      await setDoc(doc(db, 'notification_logs', logId), cleanLog, { merge: true });
    } catch {
      // ignore
    }
  }

  await recordSystemAuditLog({
    action: 'إعادة محاولة إرسال الرسائل الفاشلة فقط عبر Telegram',
    performedBy: actorName,
    details: `تمت إعادة محاولة إرسال (${failedList.length}) رسالة فاشلة للإشعار "${targetLog.title}" — نجح منها (${newlySentCount}) وبقي (${remainingFailedIds.length}).`,
    entityType: 'telegram_subscription',
  });

  return {
    success: newlySentCount > 0,
    newlySentCount,
    stillFailedCount: remainingFailedIds.length,
    updatedLogs,
    message:
      newlySentCount > 0
        ? `تم إرسال (${newlySentCount}) رسالة بنجاح من أصل (${failedList.length}) رسالة فاشلة دون تكرار الرسائل الناجحة سابقاً!`
        : `تعذر إرسال الرسائل الفاشلة (${failedList.length}): ${errorDetails}`,
  };
}

/**
 * Triggers an automatic Telegram notification for platform events (site update, party info update, countdown milestone)
 * while enforcing deduplication via `idempotencyKey`.
 */
export async function triggerAutomaticEventTelegramNotification(params: {
  eventType:
    | 'important_site_update'
    | 'new_news_alert'
    | 'party_info_update'
    | 'scrub_party_approaching'
    | 'supervisor_announcement';
  title: string;
  bodyText: string;
  linkUrl?: string;
  imageUrl?: string;
  dedupKey: string;
  actorName: string;
  actorUid?: string;
  subscriptions: TelegramSubscriptionRecord[];
}): Promise<{
  triggered: boolean;
  sentCount: number;
  failedCount: number;
  message: string;
}> {
  const settings = TelegramAndAnnouncementsStorage.getAutoNotificationSettings();
  if (!settings.enabled) {
    return {
      triggered: false,
      sentCount: 0,
      failedCount: 0,
      message: 'الإشعارات التلقائية معطلة حالياً من إعدادات لوحة التحكم.',
    };
  }

  const eventEnabledMap: Record<typeof params.eventType, boolean> = {
    important_site_update: settings.onImportantSiteUpdate,
    new_news_alert: settings.onNewNewsOrAlert,
    party_info_update: settings.onPartyInfoUpdate,
    scrub_party_approaching: settings.onScrubPartyApproaching,
    supervisor_announcement: settings.onSupervisorAnnouncement,
  };

  if (!eventEnabledMap[params.eventType]) {
    return {
      triggered: false,
      sentCount: 0,
      failedCount: 0,
      message: 'هذا النوع من الإشعارات التلقائية غير مفعل حالياً.',
    };
  }

  const syncedSubs = await syncAutoTelegramSubscribersFromServer({
    existingSubscriptions: params.subscriptions,
  });

  const headerBadge =
    params.eventType === 'party_info_update'
      ? '🎉 تحديث رسمي لمعلومات الحفل — دفعة التمريض 2027'
      : params.eventType === 'scrub_party_approaching'
      ? '⏳ تذكير بموعد حفلة السكراب — دفعة التمريض 2027'
      : params.eventType === 'supervisor_announcement'
      ? '🛡️ تنبيه تلقائي خاص بالمشرفين'
      : '🔔 إشعار تلقائي من منصة تخرج التمريض 2027';

  const formattedMessage = `${headerBadge}\n📌 <b>${params.title}</b>\n\n${params.bodyText}\n\n📅 التوقيت: ${new Date().toLocaleString('ar-IQ')}`;

  const res = await dispatchTelegramNotification({
    title: params.title,
    messageText: formattedMessage,
    targetAudience:
      params.eventType === 'supervisor_announcement' ? 'supervisors' : 'all',
    imageUrl: params.imageUrl,
    linkUrl: params.linkUrl,
    sentBy: params.actorName,
    sentByUid: params.actorUid,
    subscriptions: syncedSubs,
    idempotencyKey: `auto-${params.eventType}-${params.dedupKey}`,
    isAutomaticEvent: true,
  });

  return {
    triggered: true,
    sentCount: res.sentCount,
    failedCount: res.failedCount,
    message: res.message,
  };
}

// ============================================================================
// SECTION 3 & 8: TELEGRAM SUPERVISOR MANAGEMENT & FINANCIAL REPORTS DISPATCH
// ============================================================================

export async function createTelegramSupervisorInviteByUsername(params: {
  telegramUsername: string;
  displayName: string;
  canViewFinancialDetails: boolean;
  canEditPayments: boolean;
  existingSubscriptions: TelegramSubscriptionRecord[];
  actorName: string;
}): Promise<{
  success: boolean;
  record?: TelegramSubscriptionRecord;
  updatedSubscriptions: TelegramSubscriptionRecord[];
  inviteLink?: string;
  message: string;
}> {
  const {
    telegramUsername,
    displayName,
    canViewFinancialDetails,
    canEditPayments,
    existingSubscriptions,
    actorName,
  } = params;

  const cleanUsername = telegramUsername.replace(/^@/, '').trim();
  const cleanName = displayName.trim() || `@${cleanUsername}`;
  if (!cleanUsername) {
    return {
      success: false,
      updatedSubscriptions: existingSubscriptions,
      message: 'يرجى إدخال معرف مشرف Telegram (@username) بشكل صحيح.',
    };
  }

  const nowIso = new Date().toISOString();

  // Check if already exists in active subscriptions by @username
  const existingMatch = existingSubscriptions.find(
    (s) =>
      s.telegramUsername &&
      s.telegramUsername.replace(/^@/, '').toLowerCase() === cleanUsername.toLowerCase()
  );

  if (existingMatch && !String(existingMatch.chatId).startsWith('PENDING_')) {
    const promoted: TelegramSubscriptionRecord = {
      ...existingMatch,
      fullName: cleanName,
      role: 'supervisor',
      category: 'supervisor',
      isVerifiedRole: true,
      roleVerifiedByAdmin: true,
      canViewFinancialDetails,
      canEditPayments,
      status: 'active',
      notificationsEnabled: true,
      updatedAt: nowIso,
    };

    const updatedSubscriptions = existingSubscriptions.map((s) =>
      s.id === existingMatch.id ? promoted : s
    );
    TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

    if (auth.currentUser) {
      const cleanDoc = Object.fromEntries(
        Object.entries(promoted).filter(([_, v]) => v !== undefined)
      );
      setDoc(doc(db, 'telegram_subscriptions', promoted.id), cleanDoc, {
        merge: true,
      }).catch(() => {});
    }

    await recordSystemAuditLog({
      action: 'ترقية مشترك حالي في البوت إلى مشرف Telegram موثق',
      performedBy: actorName,
      previousValue: existingMatch.role || 'public',
      newValue: 'supervisor',
      details: `تمت ترقية @${cleanUsername} (${cleanName}) إلى مشرف Telegram مع Chat ID موثق (${promoted.chatId}).`,
      operationCategory: 'supervisor_action',
      entityType: 'supervisor',
    });

    return {
      success: true,
      record: promoted,
      updatedSubscriptions,
      message: `تم ربط وتوثيق المشرف @${cleanUsername} فوراً لوجود Chat ID مفعل (${promoted.chatId}) في البوت!`,
    };
  }

  let inviteToken = `SUP_${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`;
  let inviteLink = `https://t.me/Rawan2005_bot?start=${inviteToken}`;

  try {
    const res = await platformFetch('/api/telegram/supervisor-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegramUsername: cleanUsername,
        fullName: cleanName,
        canViewFinancialDetails,
        canEditPayments,
      }),
    });
    const data = await res.json();
    if (res.ok && data?.ok) {
      if (data.alreadyVerified && data.subscriber?.chatId) {
        const verifiedRec: TelegramSubscriptionRecord = {
          id: `tg-sub-${data.subscriber.chatId}`,
          chatId: String(data.subscriber.chatId),
          telegramUsername: cleanUsername,
          fullName: cleanName,
          userId: data.subscriber.userId || `tg-sup-${data.subscriber.chatId}`,
          role: 'supervisor',
          category: 'supervisor',
          isVerifiedRole: true,
          roleVerifiedByAdmin: true,
          canViewFinancialDetails,
          canEditPayments,
          status: 'active',
          notificationsEnabled: true,
          linkedAt: nowIso,
          updatedAt: nowIso,
        };
        const updated = [
          verifiedRec,
          ...existingSubscriptions.filter((s) => s.chatId !== verifiedRec.chatId),
        ];
        TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updated);
        return {
          success: true,
          record: verifiedRec,
          updatedSubscriptions: updated,
          message: data.message || `تم توثيق المشرف @${cleanUsername} مباشرة!`,
        };
      }
      if (data.token) inviteToken = data.token;
      if (data.deepLinkUrl) inviteLink = data.deepLinkUrl;
    }
  } catch {
    // Fallback offline token
  }

  const pendingId = `tg-sup-pending-${cleanUsername.toLowerCase()}`;
  const pendingRecord: TelegramSubscriptionRecord = {
    id: pendingId,
    chatId: `PENDING_${cleanUsername}`,
    telegramUsername: cleanUsername,
    fullName: cleanName,
    userId: pendingId,
    role: 'supervisor',
    category: 'supervisor',
    isVerifiedRole: false,
    roleVerifiedByAdmin: true,
    canViewFinancialDetails,
    canEditPayments,
    supervisorInviteToken: inviteToken,
    supervisorInviteLink: inviteLink,
    status: 'pending_start',
    notificationsEnabled: false,
    linkedAt: nowIso,
    updatedAt: nowIso,
  };

  const filtered = existingSubscriptions.filter(
    (s) =>
      s.id !== pendingId &&
      !(
        s.telegramUsername &&
        s.telegramUsername.toLowerCase() === cleanUsername.toLowerCase() &&
        s.status === 'pending_start'
      )
  );
  const updatedSubscriptions = [pendingRecord, ...filtered];
  TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

  if (auth.currentUser) {
    const cleanDoc = Object.fromEntries(
      Object.entries(pendingRecord).filter(([_, v]) => v !== undefined)
    );
    setDoc(doc(db, 'telegram_subscriptions', pendingId), cleanDoc, {
      merge: true,
    }).catch(() => {});
  }

  await recordSystemAuditLog({
    action: 'إضافة دعوة مشرف Telegram بانتظار التفعيل (/start)',
    performedBy: actorName,
    previousValue: 'غير مضاف',
    newValue: `@${cleanUsername} (بانتظار الضغط على Start)`,
    details: `تمت إضافة المشرف "${cleanName}" (@${cleanUsername}) بحالة (بانتظار التفعيل) حتى يضغط /start في البوت ليتم ربط Chat ID تلقائياً.`,
    operationCategory: 'supervisor_action',
    entityType: 'supervisor',
  });

  return {
    success: true,
    record: pendingRecord,
    updatedSubscriptions,
    inviteLink,
    message: `تم تسجيل المشرف @${cleanUsername} بحالة «بانتظار التفعيل». بمجرد ضغطه على Start في البوت سيتم ربط Chat ID وتفعيله تلقائياً.`,
  };
}

export async function updateTelegramSupervisorPermissionsAndStatus(params: {
  subscriptionId: string;
  updates: {
    canViewFinancialDetails?: boolean;
    canEditPayments?: boolean;
    status?: 'active' | 'suspended' | 'unsubscribed' | 'pending_start';
    revokeSupervisorRole?: boolean;
  };
  existingSubscriptions: TelegramSubscriptionRecord[];
  actorName: string;
}): Promise<{
  updatedSubscriptions: TelegramSubscriptionRecord[];
  message: string;
}> {
  const { subscriptionId, updates, existingSubscriptions, actorName } = params;
  const nowIso = new Date().toISOString();
  let targetBefore: TelegramSubscriptionRecord | undefined;
  let targetAfter: TelegramSubscriptionRecord | undefined;

  const updatedSubscriptions = existingSubscriptions.map((sub) => {
    if (sub.id !== subscriptionId && sub.chatId !== subscriptionId) return sub;
    targetBefore = sub;

    if (updates.revokeSupervisorRole) {
      const demoted: TelegramSubscriptionRecord = {
        ...sub,
        role: 'student',
        category: 'student',
        roleVerifiedByAdmin: false,
        canViewFinancialDetails: false,
        canEditPayments: false,
        updatedAt: nowIso,
      };
      targetAfter = demoted;
      return demoted;
    }

    const nextStatus = updates.status || sub.status;
    const modified: TelegramSubscriptionRecord = {
      ...sub,
      canViewFinancialDetails:
        typeof updates.canViewFinancialDetails === 'boolean'
          ? updates.canViewFinancialDetails
          : sub.canViewFinancialDetails,
      canEditPayments:
        typeof updates.canEditPayments === 'boolean'
          ? updates.canEditPayments
          : sub.canEditPayments,
      status: nextStatus,
      notificationsEnabled: nextStatus === 'active',
      updatedAt: nowIso,
    };
    targetAfter = modified;
    return modified;
  });

  TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(updatedSubscriptions);

  if (auth.currentUser && targetAfter) {
    const cleanDoc = Object.fromEntries(
      Object.entries(targetAfter).filter(([_, v]) => v !== undefined)
    );
    setDoc(doc(db, 'telegram_subscriptions', targetAfter.id), cleanDoc, {
      merge: true,
    }).catch(() => {});
  }

  if (targetBefore && targetAfter) {
    await recordSystemAuditLog({
      action: updates.revokeSupervisorRole
        ? 'إلغاء صلاحية مشرف Telegram'
        : 'تحديث صلاحيات/حالة مشرف Telegram',
      performedBy: actorName,
      previousValue: `حالة: ${targetBefore.status} | مالية: ${Boolean(targetBefore.canViewFinancialDetails)}`,
      newValue: `حالة: ${targetAfter.status} | مالية: ${Boolean(targetAfter.canViewFinancialDetails)}`,
      details: `تم تحديث صلاحيات مشرف Telegram "${targetAfter.fullName}" (${targetAfter.chatId}).`,
      operationCategory: 'supervisor_action',
      entityType: 'supervisor',
    });
  }

  return {
    updatedSubscriptions,
    message: updates.revokeSupervisorRole
      ? 'تم إلغاء صلاحية الإشراف عن المشترك بنجاح.'
      : 'تم تحديث صلاحيات وحالة مشرف Telegram بنجاح.',
  };
}

export function buildFinancialOperationsTelegramReportMessage(params: {
  periodLabel: string;
  reportMode: 'detailed' | 'summary_only';
  items: FinancialReportStudentItem[];
}): string {
  const { periodLabel, reportMode, items } = params;
  const totalAdded = items.reduce((s, i) => s + (Number(i.addedAmountIQD) || 0), 0);
  const escapeHtml = (str: string) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const header = `📊 <b>تقرير آخر العمليات المالية</b>\n🗓 <b>الفترة:</b> ${escapeHtml(
    periodLabel
  )}\n🔢 <b>عدد العمليات:</b> ${items.length}\n💰 <b>إجمالي المبالغ المضافة:</b> ${totalAdded.toLocaleString(
    'en-US'
  )} د.ع`;

  if (reportMode === 'summary_only' || items.length === 0) {
    return `${header}\n\n🔒 <i>ملخص إجمالي للعمليات المالية — منصة تخرج دفعة التمريض 2027</i>`;
  }

  const lines = items.slice(0, 25).map((item, idx) => {
    return (
      `\n━━━━━━━━━━━━━━\n` +
      `<b>${idx + 1}. الطالب:</b> ${escapeHtml(item.studentName)}${
        item.section ? ` (${escapeHtml(item.section)})` : ''
      }\n` +
      `🎉 <b>الحفلة:</b> ${escapeHtml(item.partyNameArabic)}\n` +
      `💵 <b>المدفوع السابق:</b> ${Number(item.previousPaidIQD || 0).toLocaleString('en-US')} د.ع\n` +
      `➕ <b>المبلغ المضاف:</b> <b>${Number(item.addedAmountIQD || 0).toLocaleString('en-US')} د.ع</b>\n` +
      `✅ <b>إجمالي المدفوع:</b> ${Number(item.newTotalPaidIQD || 0).toLocaleString('en-US')} د.ع\n` +
      `⏳ <b>المتبقي:</b> ${Number(item.remainingBalanceIQD || 0).toLocaleString('en-US')} د.ع\n` +
      `📌 <b>الحالة:</b> ${escapeHtml(item.paymentStatusArabic)}\n` +
      `📅 <b>التاريخ:</b> ${escapeHtml(item.paymentDate)} | 👤 ${escapeHtml(item.recordedBy)}`
    );
  });

  const moreNote =
    items.length > 25 ? `\n\n<i>... و (${items.length - 25}) عملية إضافية أخرى.</i>` : '';

  return `${header}${lines.join('')}${moreNote}`;
}

export async function sendFinancialOperationsReportToSupervisors(params: {
  periodLabel: string;
  reportMode: 'detailed' | 'summary_only';
  items: FinancialReportStudentItem[];
  targetSupervisors: TelegramSubscriptionRecord[];
  actorName: string;
  actorUid?: string;
}): Promise<{
  success: boolean;
  sentCount: number;
  failedCount: number;
  logEntry: FinancialReportTelegramLog;
  updatedLogs: FinancialReportTelegramLog[];
  message: string;
}> {
  const {
    periodLabel,
    reportMode,
    items,
    targetSupervisors,
    actorName,
    actorUid,
  } = params;

  const eligibleSupervisors = targetSupervisors.filter((sub) => {
    if (
      sub.status !== 'active' ||
      !sub.chatId ||
      String(sub.chatId).startsWith('PENDING_') ||
      !isVerifiedSupervisorOrAdminSubscriber(sub)
    ) {
      return false;
    }
    if (reportMode === 'detailed' && sub.canViewFinancialDetails === false) {
      return false;
    }
    return true;
  });

  const totalAddedIQD = items.reduce((s, i) => s + (Number(i.addedAmountIQD) || 0), 0);
  const nowIso = new Date().toISOString();

  if (eligibleSupervisors.length === 0) {
    const emptyLog: FinancialReportTelegramLog = {
      id: `fin-rep-${Date.now()}`,
      periodLabel,
      reportMode,
      operationsCount: items.length,
      totalAddedIQD,
      sentCount: 0,
      failedCount: 0,
      recipientNames: [],
      sentBy: actorName,
      createdAt: nowIso,
    };
    return {
      success: false,
      sentCount: 0,
      failedCount: 0,
      logEntry: emptyLog,
      updatedLogs: TelegramAndAnnouncementsStorage.getFinancialReportLogs(),
      message:
        reportMode === 'detailed'
          ? 'لا يوجد مشرفون مفعلون يملكون صلاحية الاطلاع المالي و Chat ID موثق لاستلام التقرير المفصل.'
          : 'لا يوجد مشرفون مفعلون لديهم Chat ID موثق لإرسال التقرير إليهم.',
    };
  }

  let sentCount = 0;
  let failedCount = 0;

  try {
    const response = await platformFetch('/api/telegram/send-financial-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatIds: eligibleSupervisors.map((s) => s.chatId),
        periodLabel,
        reportMode,
        items,
        totalAddedIQD,
        operationsCount: items.length,
      }),
    });
    const data = await response.json();
    if (response.ok && data) {
      sentCount = Number(data.sentCount) || 0;
      failedCount = Number(data.failedCount) || 0;
    } else {
      failedCount = eligibleSupervisors.length;
    }
  } catch {
    failedCount = eligibleSupervisors.length;
  }

  const logEntry: FinancialReportTelegramLog = {
    id: `fin-rep-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    periodLabel,
    reportMode,
    operationsCount: items.length,
    totalAddedIQD,
    sentCount,
    failedCount,
    recipientNames: eligibleSupervisors.map((s) => s.fullName),
    sentBy: actorName,
    createdAt: nowIso,
  };

  const existingLogs = TelegramAndAnnouncementsStorage.getFinancialReportLogs();
  const updatedLogs = [logEntry, ...existingLogs];
  TelegramAndAnnouncementsStorage.saveFinancialReportLogs(updatedLogs);

  await recordSystemAuditLog({
    action:
      reportMode === 'detailed'
        ? 'إرسال تقرير عمليات مالية مفصل إلى المشرفين عبر Telegram'
        : 'إرسال ملخص مالي إجمالي إلى المشرفين عبر Telegram',
    performedBy: actorName,
    actorUid,
    affectedCount: items.length,
    amountIQD: totalAddedIQD,
    details: `تم إرسال تقرير (${periodLabel}) بعدد (${items.length}) عملية مالية إلى (${sentCount}) مشرف عبر Telegram.`,
    operationCategory: 'telegram_notification',
    entityType: 'telegram',
  });

  return {
    success: sentCount > 0,
    sentCount,
    failedCount,
    logEntry,
    updatedLogs,
    message:
      sentCount > 0
        ? `تم إرسال التقرير المالي بنجاح إلى (${sentCount}) مشرف عبر Telegram!`
        : 'تعذر إرسال التقرير عبر Telegram (تأكد من إعداد TELEGRAM_BOT_TOKEN).',
  };
}

