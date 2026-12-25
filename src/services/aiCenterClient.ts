import {platformFetch} from '../services/api';
import {
  ScrubStudent,
  StudentPayment,
  Announcement,
  AuditLogEntry,
  ModeratorRequest,
  FinancialLinkRequest,
  TelegramSubscriptionRecord,
  SupervisorPermissions,
} from '../types';
import { getOfficialGradPaidAmountForStudent } from './studentManagement';

export type AIProviderId = 'groq' | 'gemini' | 'cohere' | 'huggingface';

export type AIAssistantId =
  | 'admin_general'
  | 'smart_financial'
  | 'student_import'
  | 'announcement_writer'
  | 'reporting_assistant'
  | 'supervisor_assistant';

export interface AnonymizedSystemAggregates {
  totalStudents: number;
  completedStudentsCount: number;
  partialStudentsCount: number;
  unpaidStudentsCount: number;
  exemptStudentsCount: number;
  scrubPartyTotalRequiredIQD: number;
  scrubPartyTotalCollectedIQD: number;
  scrubPartyTotalRemainingIQD: number;
  officialGradTotalRequiredIQD: number;
  officialGradTotalCollectedIQD: number;
  officialGradTotalRemainingIQD: number;
  grandTotalCollectedIQD: number;
  grandTotalRemainingIQD: number;
  collectedTodayIQD: number;
  collectedThisWeekIQD: number;
  collectedThisMonthIQD: number;
  paymentsTodayCount: number;
  paymentsThisWeekCount: number;
  paymentsThisMonthCount: number;
  newStudentsTodayCount: number;
  newStudentsThisWeekCount: number;
  accountingConsistencyValid: boolean;
  accountingDiscrepancyIQD: number;
  totalAnnouncementsCount: number;
  generalAnnouncementsCount: number;
  studentAnnouncementsCount: number;
  supervisorAnnouncementsCount: number;
  recentAnnouncementTitles: Array<{
    title: string;
    audience: string;
    date: string;
  }>;
  activeSupervisorsCount: number;
  pendingTasksCount: number;
  openSupervisorTasks: string[];
  recentOperationsCountToday: number;
  recentOperationTypesToday: string[];
  supervisorAssignedCapabilities?: string[];
  telegramActiveSubscribersCount?: number;
}

export interface AICenterServerStatusResponse {
  ok: boolean;
  config: {
    aiEnabled: boolean;
    primaryProvider: AIProviderId;
    fallbackProvider: AIProviderId | 'none';
    freeOnly: boolean;
    dailyRequestLimit: number;
    maxOutputTokens: number;
    providers: Record<
      AIProviderId,
      {
        configured: boolean;
        model: string;
        enabledAdapter: boolean;
        freeTierNote: string;
      }
    >;
  };
  usage: {
    dateKey: string;
    globalDailyRequestsUsed: number;
    globalDailyLimit: number;
    remainingDailyQuota: number;
    providerCooldowns: Record<string, number>;
  };
  connectivity?: Record<
    string,
    {
      reachable: boolean;
      statusMessage: string;
    }
  >;
}

export interface AIChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  assistantId: AIAssistantId;
  providerUsed?: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
  deterministicVerifiedSummary?: string;
}

export interface AIParsedStudentPreviewRow {
  lineNumber: number;
  rawLine: string;
  studentName: string;
  paidAmountIQD: number;
  totalFeeIQD: number;
  remainingAmountIQD: number;
  paymentStatus: 'مكتمل' | 'جزئي' | 'لم يدفع';
  notes: string;
  isDuplicateWarning: boolean;
  duplicateReason?: string;
  confidence: 'high' | 'medium' | 'low';
}

const PERMISSION_LABELS_AR: Record<keyof SupervisorPermissions, string> = {
  add_payment: 'إضافة دفعة',
  edit_payment: 'تعديل دفعة',
  view_payments_list: 'مشاهدة قائمة الدفعات والتفاصيل المالية',
  view_financial_receipts: 'مشاهدة الوصولات المالية',
  analyze_receipts: 'تحليل الوصولات الذكي',
  record_manual_payment: 'تسجيل دفعة مالية يدوية',
  edit_financial_amounts: 'تعديل المبالغ المالية',
  approve_reject_payments: 'الموافقة على الدفعات أو رفضها',
  manage_students: 'إضافة وتعديل بيانات الطلاب',
  manage_financial_settings: 'إدارة الإعدادات المالية',
};

/**
 * Builds a 100% anonymized aggregate snapshot from live app state.
 * Strictly strips all student full names, phone numbers, email addresses, and UIDs.
 */
export function computeAnonymizedSystemAggregates(params: {
  scrubStudents: ScrubStudent[];
  studentPayments: StudentPayment[];
  announcements: Announcement[];
  auditLogs: AuditLogEntry[];
  supervisors: Array<{ userId: string; status?: string }>;
  moderatorRequests: ModeratorRequest[];
  financialLinkRequests: FinancialLinkRequest[];
  pendingRegistrationRequests: Array<{ status?: string }>;
  telegramSubscriptions: TelegramSubscriptionRecord[];
  myPermissions?: SupervisorPermissions;
  defaultScrubFeeIQD?: number;
}): AnonymizedSystemAggregates {
  const {
    scrubStudents,
    studentPayments,
    announcements,
    auditLogs,
    supervisors,
    moderatorRequests,
    financialLinkRequests,
    pendingRegistrationRequests,
    telegramSubscriptions,
    myPermissions,
    defaultScrubFeeIQD = 35000,
  } = params;

  const activeStudents = scrubStudents.filter((s) => s.status === 'active');
  const totalStudents = activeStudents.length;
  let completedStudentsCount = 0;
  let partialStudentsCount = 0;
  let unpaidStudentsCount = 0;
  let exemptStudentsCount = 0;

  let scrubPartyTotalRequiredIQD = 0;
  let scrubPartyTotalCollectedIQD = 0;
  let scrubPartyTotalRemainingIQD = 0;

  let officialGradTotalRequiredIQD = 0;
  let officialGradTotalCollectedIQD = 0;
  let officialGradTotalRemainingIQD = 0;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000;
  const startOfMonth = startOfToday - 30 * 24 * 60 * 60 * 1000;

  let newStudentsTodayCount = 0;
  let newStudentsThisWeekCount = 0;

  for (const s of activeStudents) {
    const paidScrub = Math.max(0, Number(s.verifiedPaidIQD) || 0);
    const reqScrub =
      typeof s.totalFeeIQD === 'number' && s.totalFeeIQD > 0
        ? s.totalFeeIQD
        : defaultScrubFeeIQD;
    const settlementAdj = Math.max(0, Number(s.settlementAdjustmentIQD) || 0);
    const remScrub = Math.max(0, reqScrub - paidScrub - settlementAdj);

    if (settlementAdj >= reqScrub && paidScrub === 0) {
      exemptStudentsCount++;
    } else if (s.paymentStatus === 'completed' || remScrub === 0) {
      completedStudentsCount++;
    } else if (
      s.paymentStatus === 'partial' ||
      s.paymentStatus === 'deposit' ||
      paidScrub > 0
    ) {
      partialStudentsCount++;
    } else {
      unpaidStudentsCount++;
    }

    scrubPartyTotalRequiredIQD += Math.max(0, reqScrub - settlementAdj);
    scrubPartyTotalCollectedIQD += paidScrub;
    scrubPartyTotalRemainingIQD += remScrub;

    const reqOfficial = Math.max(
      0,
      Number(s.officialGradTotalFeeIQD ?? s.officialTotalFeeIQD) || 0
    );
    const paidOfficial = getOfficialGradPaidAmountForStudent(s, studentPayments);
    const remOfficial = Math.max(0, reqOfficial - paidOfficial);

    officialGradTotalRequiredIQD += reqOfficial;
    officialGradTotalCollectedIQD += paidOfficial;
    officialGradTotalRemainingIQD += remOfficial;

    if (s.createdAt) {
      const createdTs = new Date(s.createdAt).getTime();
      if (!isNaN(createdTs)) {
        if (createdTs >= startOfToday) newStudentsTodayCount++;
        if (createdTs >= startOfWeek) newStudentsThisWeekCount++;
      }
    }
  }

  let collectedTodayIQD = 0;
  let collectedThisWeekIQD = 0;
  let collectedThisMonthIQD = 0;
  let paymentsTodayCount = 0;
  let paymentsThisWeekCount = 0;
  let paymentsThisMonthCount = 0;

  const activeTransactions = studentPayments.filter(
    (p) => p.verificationStatus !== 'voided' && p.isVerified
  );

  for (const tx of activeTransactions) {
    const amt = Math.max(0, Number(tx.amountIQD) || 0);
    const ts = new Date(tx.date || tx.createdAt || '').getTime();
    if (!isNaN(ts)) {
      if (ts >= startOfToday) {
        collectedTodayIQD += amt;
        paymentsTodayCount++;
      }
      if (ts >= startOfWeek) {
        collectedThisWeekIQD += amt;
        paymentsThisWeekCount++;
      }
      if (ts >= startOfMonth) {
        collectedThisMonthIQD += amt;
        paymentsThisMonthCount++;
      }
    }
  }

  if (paymentsTodayCount === 0) {
    for (const s of activeStudents) {
      if (s.lastPaymentDate) {
        const lts = new Date(s.lastPaymentDate).getTime();
        if (!isNaN(lts) && lts >= startOfToday && s.verifiedPaidIQD > 0) {
          collectedTodayIQD += s.verifiedPaidIQD;
          paymentsTodayCount++;
        }
      }
    }
  }

  const grandTotalCollectedIQD =
    scrubPartyTotalCollectedIQD + officialGradTotalCollectedIQD;
  const grandTotalRemainingIQD =
    scrubPartyTotalRemainingIQD + officialGradTotalRemainingIQD;

  const expectedScrubRemaining = Math.max(
    0,
    scrubPartyTotalRequiredIQD - scrubPartyTotalCollectedIQD
  );
  const accountingDiscrepancyIQD = Math.abs(
    expectedScrubRemaining - scrubPartyTotalRemainingIQD
  );
  const accountingConsistencyValid = accountingDiscrepancyIQD === 0;

  const publishedAnnouncements = announcements.filter(
    (a) => !a.status || a.status === 'published'
  );
  const totalAnnouncementsCount = publishedAnnouncements.length;
  const generalAnnouncementsCount = publishedAnnouncements.filter(
    (a) => !a.audienceType || a.audienceType === 'general'
  ).length;
  const studentAnnouncementsCount = publishedAnnouncements.filter(
    (a) => a.audienceType === 'students'
  ).length;
  const supervisorAnnouncementsCount = publishedAnnouncements.filter(
    (a) => a.audienceType === 'supervisors'
  ).length;

  const recentAnnouncementTitles = publishedAnnouncements
    .slice(0, 5)
    .map((a) => ({
      title: a.title,
      audience:
        a.audienceType === 'supervisors'
          ? 'خاص بالمشرفين'
          : a.audienceType === 'students'
          ? 'خاص بالطلاب'
          : 'إعلان عام',
      date: (a.publishedAt || a.createdAt || a.date || '').slice(0, 10),
    }));

  const openSupervisorTasks: string[] = [];
  const pendingLinkCount = financialLinkRequests.filter(
    (r) => r.status === 'pending'
  ).length;
  const pendingTxCount = studentPayments.filter(
    (p) => p.verificationStatus === 'pending'
  ).length;
  const pendingRegCount = pendingRegistrationRequests.filter(
    (r) => !r.status || r.status === 'pending'
  ).length;
  const pendingModCount = moderatorRequests.filter(
    (r) => r.status === 'pending'
  ).length;

  if (pendingLinkCount > 0) {
    openSupervisorTasks.push(
      `مراجعة (${pendingLinkCount}) طلب ربط سجل مالي بحساب طالب`
    );
  }
  if (pendingTxCount > 0) {
    openSupervisorTasks.push(
      `تدقيق واعتماد (${pendingTxCount}) دفعة مالية معلقة`
    );
  }
  if (pendingRegCount > 0) {
    openSupervisorTasks.push(
      `مراجعة (${pendingRegCount}) طلب تسجيل حساب طالب جديد`
    );
  }
  if (pendingModCount > 0) {
    openSupervisorTasks.push(`مراجعة (${pendingModCount}) طلب انضمام للإشراف`);
  }
  if (partialStudentsCount > 0) {
    openSupervisorTasks.push(
      `متابعة تسديد المتبقي لعدد (${partialStudentsCount}) طالب دفعهم جزئي`
    );
  }
  if (unpaidStudentsCount > 0) {
    openSupervisorTasks.push(
      `متابعة استلام الدفعة الأولى لعدد (${unpaidStudentsCount}) طالب غير مسدد`
    );
  }

  const pendingTasksCount =
    pendingLinkCount + pendingTxCount + pendingRegCount + pendingModCount;

  const logsToday = auditLogs.filter((l) => {
    const ts = new Date(l.isoTimestamp || l.timestamp).getTime();
    return !isNaN(ts) && ts >= startOfToday;
  });

  const actionTypeCounts: Record<string, number> = {};
  for (const log of logsToday) {
    const key = log.action || 'عملية إدارية';
    actionTypeCounts[key] = (actionTypeCounts[key] || 0) + 1;
  }
  const recentOperationTypesToday = Object.entries(actionTypeCounts).map(
    ([act, cnt]) => `${act} (${cnt})`
  );

  const supervisorAssignedCapabilities: string[] = [];
  if (myPermissions) {
    (
      Object.keys(PERMISSION_LABELS_AR) as Array<keyof SupervisorPermissions>
    ).forEach((k) => {
      if (myPermissions[k]) {
        supervisorAssignedCapabilities.push(PERMISSION_LABELS_AR[k]);
      }
    });
  }

  return {
    totalStudents,
    completedStudentsCount,
    partialStudentsCount,
    unpaidStudentsCount,
    exemptStudentsCount,
    scrubPartyTotalRequiredIQD,
    scrubPartyTotalCollectedIQD,
    scrubPartyTotalRemainingIQD,
    officialGradTotalRequiredIQD,
    officialGradTotalCollectedIQD,
    officialGradTotalRemainingIQD,
    grandTotalCollectedIQD,
    grandTotalRemainingIQD,
    collectedTodayIQD,
    collectedThisWeekIQD,
    collectedThisMonthIQD,
    paymentsTodayCount,
    paymentsThisWeekCount,
    paymentsThisMonthCount,
    newStudentsTodayCount,
    newStudentsThisWeekCount,
    accountingConsistencyValid,
    accountingDiscrepancyIQD,
    totalAnnouncementsCount,
    generalAnnouncementsCount,
    studentAnnouncementsCount,
    supervisorAnnouncementsCount,
    recentAnnouncementTitles,
    activeSupervisorsCount: supervisors.length,
    pendingTasksCount,
    openSupervisorTasks,
    recentOperationsCountToday: logsToday.length,
    recentOperationTypesToday,
    supervisorAssignedCapabilities,
    telegramActiveSubscribersCount: telegramSubscriptions.filter(
      (s) => s.status === 'active'
    ).length,
  };
}

export async function fetchAICenterServerStatus(
  verifyLive: boolean = false
): Promise<AICenterServerStatusResponse> {
  const query = verifyLive ? '?ping=true' : '';
  const res = await platformFetch(`/api/ai-center/status${query}`);
  if (!res.ok) {
    throw new Error('تعذر جلب حالة مزودات الذكاء الاصطناعي من الخادم.');
  }
  const raw = await res.json();
  const cfg = raw.config || {};
  const prov = raw.providers || {};

  return {
    ok: true,
    config: {
      aiEnabled: Boolean(cfg.AI_ENABLED ?? true),
      primaryProvider: (cfg.AI_PRIMARY_PROVIDER || 'groq') as AIProviderId,
      fallbackProvider: (cfg.AI_FALLBACK_PROVIDER || 'gemini') as
        | AIProviderId
        | 'none',
      freeOnly: Boolean(cfg.AI_FREE_ONLY ?? true),
      dailyRequestLimit: Number(cfg.AI_DAILY_REQUEST_LIMIT) || 250,
      maxOutputTokens: Number(cfg.AI_MAX_OUTPUT_TOKENS) || 1024,
      providers: {
        groq: {
          configured: Boolean(prov.groq?.configuredKey),
          model: prov.groq?.freeTierModel || 'llama-3.3-70b-versatile',
          enabledAdapter: Boolean(prov.groq?.enabledAdapter ?? true),
          freeTierNote: prov.groq?.nameArabic || 'Groq Free Tier',
        },
        gemini: {
          configured: Boolean(prov.gemini?.configuredKey),
          model: prov.gemini?.freeTierModel || 'gemini-3.8-flash',
          enabledAdapter: Boolean(prov.gemini?.enabledAdapter ?? true),
          freeTierNote: prov.gemini?.nameArabic || 'Gemini Free Quota',
        },
        cohere: {
          configured: Boolean(prov.cohere?.configuredKey),
          model: prov.cohere?.freeTierModel || 'command-r',
          enabledAdapter: false,
          freeTierNote: 'معطل افتراضياً',
        },
        huggingface: {
          configured: Boolean(prov.huggingface?.configuredKey),
          model: prov.huggingface?.freeTierModel || 'Mistral-7B-Instruct',
          enabledAdapter: false,
          freeTierNote: 'معطل افتراضياً',
        },
      },
    },
    usage: {
      dateKey: raw.usage?.dayKey || new Date().toISOString().slice(0, 10),
      globalDailyRequestsUsed: Number(raw.usage?.globalDailyRequestsUsed) || 0,
      globalDailyLimit: Number(raw.usage?.globalDailyLimit) || 250,
      remainingDailyQuota: Number(raw.usage?.globalRemainingToday) ?? 250,
      providerCooldowns: {
        groq: Number(prov.groq?.cooldownSecondsRemaining) || 0,
        gemini: Number(prov.gemini?.cooldownSecondsRemaining) || 0,
      },
    },
    connectivity: verifyLive
      ? {
          groq: {
            reachable: Boolean(prov.groq?.liveConnectionVerified),
            statusMessage: prov.groq?.configuredKey
              ? prov.groq?.liveConnectionVerified
                ? 'متصل وموثق (Groq Free Tier)'
                : prov.groq?.lastError || 'غير متصل'
              : 'يعمل عبر المحرك الحتمي (GROQ_API_KEY غير مضاف بعد)',
          },
          gemini: {
            reachable: Boolean(prov.gemini?.liveConnectionVerified),
            statusMessage: prov.gemini?.configuredKey
              ? prov.gemini?.liveConnectionVerified
                ? 'متصل وموثق (Gemini Free Quota)'
                : prov.gemini?.lastError || 'غير متصل'
              : 'مفتاح Gemini الاختياري غير مضاف',
          },
        }
      : undefined,
  };
}

export async function sendAICenterChatRequest(params: {
  userId: string;
  userRole: string;
  assistantId: AIAssistantId;
  message: string;
  preferredProvider?: AIProviderId | 'auto';
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  anonymizedContext: AnonymizedSystemAggregates;
}): Promise<{
  ok: boolean;
  replyText: string;
  providerUsed: string;
  modelUsed: string;
  fallbackUsed: boolean;
  deterministicVerifiedSummary: string;
  usage: {
    globalDailyRequestsUsed: number;
    globalDailyLimit: number;
    remainingDailyQuota: number;
  };
  errorArabic?: string;
}> {
  const isSuperAdmin =
    params.userRole === 'super_admin' || params.userRole === 'admin';
  const isModerator = params.userRole === 'supervisor';

  const res = await platformFetch('/api/ai-center/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
      userRole: params.userRole,
      isSuperAdmin,
      isModerator,
      canViewFinances: isSuperAdmin,
      assistantId: params.assistantId,
      preferredProvider:
        params.preferredProvider === 'auto'
          ? undefined
          : params.preferredProvider,
      prompt: params.message,
      anonymizedAggregates: params.anonymizedContext,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(
      data.replyText ||
        data.errorArabic ||
        'حدث خطأ أثناء الاتصال بمركز الذكاء الاصطناعي.'
    );
  }
  return {
    ok: true,
    replyText: data.replyText || '',
    providerUsed: data.providerLabelArabic || data.providerUsed || 'Groq / حتمي',
    modelUsed: data.modelUsed || 'deterministic-verified-v1',
    fallbackUsed: Boolean(data.fallbackTriggered),
    deterministicVerifiedSummary: data.replyText || '',
    usage: {
      globalDailyRequestsUsed:
        Number(data.quotaStatus?.globalDailyRequestsUsed) || 0,
      globalDailyLimit: Number(data.quotaStatus?.globalDailyLimit) || 250,
      remainingDailyQuota: Number(data.quotaStatus?.userRemainingToday) || 250,
    },
  };
}

export async function parseStudentsWithAICenterPreview(params: {
  userId: string;
  userRole: string;
  rawText: string;
  defaultFeeIQD: number;
  existingNamesForDuplicateCheck: string[];
}): Promise<{
  ok: boolean;
  RequiresExplicitAdminConfirmation: boolean;
  messageArabic: string;
  rows: AIParsedStudentPreviewRow[];
  unrecognizedLines: Array<{
    lineNumber: number;
    rawLine: string;
    reason: string;
  }>;
  summary: {
    totalRowsParsed: number;
    completedCount: number;
    partialCount: number;
    unpaidCount: number;
    duplicateWarningsCount: number;
    totalAmountParsedIQD: number;
    totalRemainingParsedIQD: number;
  };
}> {
  const isSuperAdmin =
    params.userRole === 'super_admin' || params.userRole === 'admin';
  const res = await platformFetch('/api/ai-center/parse-students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userRole: params.userRole,
      isSuperAdmin,
      rawListText: params.rawText,
      existingNormalizedNames: params.existingNamesForDuplicateCheck,
      defaultTotalFeeIQD: params.defaultFeeIQD,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(
      data.message || data.errorArabic || 'تعذر تحليل قائمة الطلاب للمعاينة.'
    );
  }

  const validItems = Array.isArray(data.validItems) ? data.validItems : [];
  const invalidLines = Array.isArray(data.invalidLines) ? data.invalidLines : [];

  const rows: AIParsedStudentPreviewRow[] = validItems.map((item: any) => ({
    lineNumber: item.lineNumber,
    rawLine: item.rawLine,
    studentName: item.studentName,
    paidAmountIQD: item.paidAmountIQD,
    totalFeeIQD: item.totalFeeIQD,
    remainingAmountIQD: item.remainingAmountIQD,
    paymentStatus:
      item.paymentStatusArabic === 'مكتمل'
        ? 'مكتمل'
        : item.paymentStatusArabic === 'مدفوع جزئياً'
        ? 'جزئي'
        : 'لم يدفع',
    notes: item.notes || '',
    isDuplicateWarning: Boolean(item.duplicateWarning),
    duplicateReason: item.duplicateWarning || undefined,
    confidence: 'high',
  }));

  const unrecognizedLines = invalidLines.map((inv: any) => ({
    lineNumber: inv.lineNumber,
    rawLine: inv.rawLine,
    reason: inv.parseErrorReason || 'سطر غير صالح',
  }));

  return {
    ok: true,
    RequiresExplicitAdminConfirmation: true,
    messageArabic:
      data.summaryArabic ||
      'تم تحليل القائمة للمعاينة فقط. يرجى المراجعة والضغط على زر الاعتماد لحفظها.',
    rows,
    unrecognizedLines,
    summary: {
      totalRowsParsed: rows.length,
      completedCount: rows.filter((r) => r.paymentStatus === 'مكتمل').length,
      partialCount: rows.filter((r) => r.paymentStatus === 'جزئي').length,
      unpaidCount: rows.filter((r) => r.paymentStatus === 'لم يدفع').length,
      duplicateWarningsCount: rows.filter((r) => r.isDuplicateWarning).length,
      totalAmountParsedIQD: rows.reduce((s, r) => s + r.paidAmountIQD, 0),
      totalRemainingParsedIQD: rows.reduce(
        (s, r) => s + r.remainingAmountIQD,
        0
      ),
    },
  };
}

export async function draftAnnouncementWithAICenter(params: {
  userId: string;
  userRole: string;
  title: string;
  tone: 'formal' | 'friendly' | 'urgent' | 'celebratory';
  length: 'short' | 'medium' | 'detailed';
  audience: 'general' | 'students' | 'supervisors';
  mainMessage: string;
  preferredProvider?: AIProviderId | 'auto';
  anonymizedContext: AnonymizedSystemAggregates;
}): Promise<{
  ok: boolean;
  RequiresExplicitHumanConfirmation: boolean;
  draft: {
    title: string;
    content: string;
    audience: 'general' | 'students' | 'supervisors';
    tone: string;
    length: string;
  };
  providerUsed: string;
  modelUsed: string;
}> {
  const isSuperAdmin =
    params.userRole === 'super_admin' || params.userRole === 'admin';
  const isModerator = params.userRole === 'supervisor';

  const mappedTone =
    params.tone === 'formal'
      ? 'formal_academic'
      : params.tone === 'urgent'
      ? 'urgent_notice'
      : params.tone === 'celebratory'
      ? 'celebratory_grad'
      : 'friendly_iraqi';

  const res = await platformFetch('/api/ai-center/draft-announcement', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
      userRole: params.userRole,
      isSuperAdmin,
      isModerator,
      preferredProvider:
        params.preferredProvider === 'auto'
          ? undefined
          : params.preferredProvider,
      title: params.title,
      tone: mappedTone,
      length: params.length,
      audience: params.audience,
      mainMessage: params.mainMessage,
      anonymizedAggregates: params.anonymizedContext,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(
      data.draftContent || data.errorArabic || 'تعذر توليد مسودة الإعلان.'
    );
  }
  return {
    ok: true,
    RequiresExplicitHumanConfirmation: true,
    draft: {
      title: data.draftTitle || params.title,
      content: data.draftContent || '',
      audience: params.audience,
      tone: params.tone,
      length: params.length,
    },
    providerUsed: data.providerUsed || 'Groq / حتمي',
    modelUsed: data.providerUsed || 'free-tier',
  };
}

export async function analyzeFinancialsWithAICenter(params: {
  userId: string;
  userRole: string;
  question?: string;
  preferredProvider?: AIProviderId | 'auto';
  anonymizedContext: AnonymizedSystemAggregates;
}): Promise<{
  ok: boolean;
  deterministicVerifiedSummary: string;
  replyText: string;
  providerUsed: string;
  modelUsed: string;
}> {
  const isSuperAdmin =
    params.userRole === 'super_admin' || params.userRole === 'admin';

  const res = await platformFetch('/api/ai-center/analyze-financials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
      userRole: params.userRole,
      isSuperAdmin,
      canViewFinances: isSuperAdmin,
      preferredProvider:
        params.preferredProvider === 'auto'
          ? undefined
          : params.preferredProvider,
      customFocusQuestion: params.question,
      anonymizedAggregates: params.anonymizedContext,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(
      data.replyText || data.errorArabic || 'تعذر إجراء التحليل المالي الذكي.'
    );
  }
  return {
    ok: true,
    deterministicVerifiedSummary: data.replyText || '',
    replyText: data.replyText || '',
    providerUsed: data.providerLabelArabic || data.providerUsed || 'Groq / حتمي',
    modelUsed: data.modelUsed || 'deterministic-verified-v1',
  };
}
