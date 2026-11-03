import { GoogleGenAI } from '@google/genai';

// ============================================================================
// 1. AI PROVIDER CONFIGURATION MODULE (Enforces 100% Free-Only Mode)
// ============================================================================

export type AIProviderId = 'groq' | 'gemini' | 'cohere' | 'huggingface';

export type AIAssistantId =
  | 'admin_general'       // Assistant A — General Administrative Assistant
  | 'smart_financial'     // Assistant B — Smart Financial Assistant
  | 'student_import'      // Assistant C — Student Import Assistant
  | 'announcement_writer' // Assistant D — Announcement Writer
  | 'reporting_assistant' // Assistant E — Reporting Assistant
  | 'supervisor_assistant'; // Assistant F — Supervisor Assistant

export interface AIProviderConfiguration {
  AI_ENABLED: boolean;
  AI_PRIMARY_PROVIDER: AIProviderId;
  AI_FALLBACK_PROVIDER: AIProviderId | 'none';
  AI_FREE_ONLY: boolean;
  AI_DAILY_REQUEST_LIMIT: number;
  AI_MAX_OUTPUT_TOKENS: number;
  AI_MAX_INPUT_CHARS: number;
  AI_REQUEST_TIMEOUT_MS: number;
}

export function getAIProviderConfig(): AIProviderConfiguration {
  const enabledRaw = String(process.env.AI_ENABLED ?? 'true').toLowerCase();
  const primaryRaw = String(process.env.AI_PRIMARY_PROVIDER ?? 'groq').toLowerCase();
  const fallbackRaw = String(process.env.AI_FALLBACK_PROVIDER ?? 'gemini').toLowerCase();
  const dailyLimit = Number(process.env.AI_DAILY_REQUEST_LIMIT) || 250;
  const maxTokens = Math.min(Math.max(Number(process.env.AI_MAX_OUTPUT_TOKENS) || 1024, 128), 2048);

  const validProviders: AIProviderId[] = ['groq', 'gemini', 'cohere', 'huggingface'];
  const primary: AIProviderId = validProviders.includes(primaryRaw as AIProviderId)
    ? (primaryRaw as AIProviderId)
    : 'groq';

  const fallback: AIProviderId | 'none' =
    fallbackRaw === 'none'
      ? 'none'
      : validProviders.includes(fallbackRaw as AIProviderId)
      ? (fallbackRaw as AIProviderId)
      : 'gemini';

  return {
    AI_ENABLED: enabledRaw !== 'false' && enabledRaw !== '0',
    AI_PRIMARY_PROVIDER: primary,
    AI_FALLBACK_PROVIDER: fallback,
    AI_FREE_ONLY: true, // Strictly enforced: never switch to paid billing
    AI_DAILY_REQUEST_LIMIT: dailyLimit,
    AI_MAX_OUTPUT_TOKENS: maxTokens,
    AI_MAX_INPUT_CHARS: 4000,
    AI_REQUEST_TIMEOUT_MS: 15000,
  };
}

// ============================================================================
// 2. USAGE, RATE-LIMITING & COOLDOWN STATE (In-Memory Server Protection)
// ============================================================================

interface ProviderRuntimeState {
  id: AIProviderId;
  nameArabic: string;
  enabledAdapter: boolean;
  configuredKey: boolean;
  freeTierModel: string;
  cooldownUntilMs: number;
  lastError: string | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  requestsToday: number;
  errorsToday: number;
  remainingQuotaHint: string | null;
}

const providerStates: Record<AIProviderId, ProviderRuntimeState> = {
  groq: {
    id: 'groq',
    nameArabic: 'Groq API (الخطة المجانية الأساسية)',
    enabledAdapter: true,
    configuredKey: false,
    freeTierModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    cooldownUntilMs: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    requestsToday: 0,
    errorsToday: 0,
    remainingQuotaHint: null,
  },
  gemini: {
    id: 'gemini',
    nameArabic: 'Google Gemini Developer API (الخطة المجانية الثانوية)',
    enabledAdapter: true,
    configuredKey: false,
    freeTierModel: 'gemini-3.8-flash',
    cooldownUntilMs: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    requestsToday: 0,
    errorsToday: 0,
    remainingQuotaHint: null,
  },
  cohere: {
    id: 'cohere',
    nameArabic: 'Cohere API (محول مستقبلي — معطل افتراضياً)',
    enabledAdapter: false,
    configuredKey: false,
    freeTierModel: 'command-r',
    cooldownUntilMs: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    requestsToday: 0,
    errorsToday: 0,
    remainingQuotaHint: 'معطل افتراضياً',
  },
  huggingface: {
    id: 'huggingface',
    nameArabic: 'Hugging Face Inference (محول مستقبلي — معطل افتراضياً)',
    enabledAdapter: false,
    configuredKey: false,
    freeTierModel: 'Mistral-7B-Instruct',
    cooldownUntilMs: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    requestsToday: 0,
    errorsToday: 0,
    remainingQuotaHint: 'معطل افتراضياً',
  },
};

let currentDayKey = new Date().toISOString().slice(0, 10);
let globalDailyRequestsUsed = 0;

// Per-user rate limit tracking: uid -> { minuteWindowStart, minuteCount, dayCount }
const userUsageMap = new Map<
  string,
  { minuteWindowStart: number; minuteCount: number; dayKey: string; dayCount: number }
>();

// Duplicate request protection: key -> timestamp
const recentDuplicateGuards = new Map<string, { timestamp: number; responsePayload: any }>();

function resetDailyCountersIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== currentDayKey) {
    currentDayKey = today;
    globalDailyRequestsUsed = 0;
    (Object.keys(providerStates) as AIProviderId[]).forEach((k) => {
      providerStates[k].requestsToday = 0;
      providerStates[k].errorsToday = 0;
    });
  }
}

export function isGroqKeyConfigured(): boolean {
  const k = (process.env.GROQ_API_KEY || '').trim();
  return Boolean(k && k !== 'YOUR_FREE_GROQ_API_KEY' && k.length > 10);
}

export function isGeminiKeyConfigured(): boolean {
  const k = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(k && k !== 'MY_GEMINI_API_KEY' && k.length > 10);
}

function refreshProviderConfigurationFlags() {
  resetDailyCountersIfNeeded();
  providerStates.groq.configuredKey = isGroqKeyConfigured();
  providerStates.groq.freeTierModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  providerStates.gemini.configuredKey = isGeminiKeyConfigured();
  providerStates.cohere.configuredKey = Boolean(
    process.env.COHERE_API_KEY && process.env.COHERE_API_KEY.trim().length > 10
  );
  providerStates.huggingface.configuredKey = Boolean(
    process.env.HUGGINGFACE_API_KEY && process.env.HUGGINGFACE_API_KEY.trim().length > 10
  );
}

// ============================================================================
// 3. ROLE-BASED ACCESS CONTROL (RBAC) ON BACKEND
// ============================================================================

export type BackendVerifiedRole = 'admin' | 'supervisor' | 'student' | 'guest';

export function normalizeBackendRole(rawRole?: string, isSuperAdmin?: boolean, isModerator?: boolean): BackendVerifiedRole {
  if (isSuperAdmin) return 'admin';
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'super_admin' || r === 'admin') return 'admin';
  if (
    isModerator ||
    r === 'moderator' ||
    r === 'supervisor' ||
    r === 'finance_manager' ||
    r === 'event_manager' ||
    r === 'gallery_moderator' ||
    r === 'notification_manager'
  ) {
    return 'supervisor';
  }
  if (r === 'student' || r === 'graduate') return 'student';
  return 'guest';
}

export function verifyAssistantPermission(params: {
  role: BackendVerifiedRole;
  assistantId: AIAssistantId;
  canViewFinances?: boolean;
}): { allowed: boolean; reasonArabic?: string } {
  const { role, assistantId, canViewFinances = false } = params;

  if (role === 'student' || role === 'guest') {
    return {
      allowed: false,
      reasonArabic:
        'عذراً، مركز الذكاء الاصطناعي الإداري مخصص للمشرفين وإدارة الدفعة فقط ولا يتاح للطلاب أو الزوار حفاظاً على خصوصية البيانات.',
    };
  }

  if (role === 'admin') {
    return { allowed: true };
  }

  // Supervisor permissions
  if (role === 'supervisor') {
    if (assistantId === 'supervisor_assistant' || assistantId === 'admin_general') {
      return { allowed: true };
    }
    if (
      (assistantId === 'smart_financial' || assistantId === 'reporting_assistant') &&
      canViewFinances
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reasonArabic:
        'صلاحيتك الحالية كمشرف تتيح لك استخدام «مساعد المشرفين» و«المساعد الإداري العام» فقط. الأدوات المالية واستيراد الطلاب وصياغة الإعلانات الرسمية مخصصة للأدمن أو المشرف المخوّل مالياً.',
    };
  }

  return { allowed: false, reasonArabic: 'غير مصرح لك بالوصول إلى هذه الأداة.' };
}

// ============================================================================
// 4. PRIVACY & PII SANITIZER (Zero Personal Data Sent to External AI)
// ============================================================================

export function sanitizeTextForExternalAI(input: string): string {
  if (!input) return '';
  let text = String(input);

  // Strip Iraqi & international phone numbers
  text = text.replace(/(?:\+?964|00964|0)?7[5789]\d{8}/g, '[رقم هاتف محجوب]');
  // Strip email addresses
  text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[بريد محجوب]');
  // Strip long tokens / Firebase UIDs (24+ alphanumeric chars)
  text = text.replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[معرف محجوب]');

  return text.slice(0, 4000).trim();
}

export interface AnonymizedSystemAggregates {
  totalStudents: number;
  completedCount: number;
  partialCount: number;
  unpaidCount: number;
  needsReviewCount: number;
  scrubTotalFeePerStudentIQD: number;
  scrubTotalCollectedIQD: number;
  scrubTotalRemainingIQD: number;
  scrubCollectedTodayIQD: number;
  scrubCollectedWeekIQD: number;
  scrubCollectedMonthIQD: number;
  officialGradTotalFeePerStudentIQD: number;
  officialGradTotalCollectedIQD: number;
  officialGradTotalRemainingIQD: number;
  officialGradCompletedCount: number;
  officialGradPartialCount: number;
  officialGradUnpaidCount: number;
  accountingInconsistenciesCount: number;
  accountingInconsistencyNotes: string[];
  totalSupervisorsCount: number;
  pendingModeratorRequestsCount: number;
  pendingFinancialLinkRequestsCount: number;
  pendingReceiptSubmissionsCount: number;
  activeTelegramSubscribersCount: number;
  publishedAnnouncementsCount: number;
  latestAnnouncementTitles: string[]; // Titles & audience type only, no personal data
  todayOperationsCount: number;
  weekOperationsCount: number;
  newStudentsAddedTodayCount: number;
  newStudentsAddedWeekCount: number;
  supervisorResponsibilitiesSummary?: string[];
  supervisorAnnouncementsTitles?: string[];
}

export function formatAnonymizedContextForAI(
  agg: Partial<AnonymizedSystemAggregates>,
  role: BackendVerifiedRole
): string {
  const lines: string[] = [
    '=== إحصائيات منصة تخرج التمريض 2027 المجمّعة والمجهولة الهوية (بدون أي بيانات شخصية) ===',
    `• إجمالي عدد الطلاب النشطين في الدفعة: ${Number(agg.totalStudents) || 0} طالب وطالبة`,
    `• عدد الطلاب المكتملين بالدفع (حفلة السكراب): ${Number(agg.completedCount) || 0}`,
    `• عدد الطلاب دافعي القسط الجزئي / العربون (حفلة السكراب): ${Number(agg.partialCount) || 0}`,
    `• عدد الطلاب غير الدافعين (حفلة السكراب): ${Number(agg.unpaidCount) || 0}`,
    `• سجلات تحتاج مراجعة: ${Number(agg.needsReviewCount) || 0}`,
  ];

  // Include financial totals only if role is admin or authorized
  if (role === 'admin' || agg.scrubTotalCollectedIQD !== undefined) {
    lines.push(
      `--- الملخص المالي الموثق (حفلة السكراب — السعر المعتمد للطالب: ${(
        Number(agg.scrubTotalFeePerStudentIQD) || 35000
      ).toLocaleString('en-US')} د.ع) ---`,
      `• إجمالي المبالغ المستلمة الموثقة (حفلة السكراب): ${(
        Number(agg.scrubTotalCollectedIQD) || 0
      ).toLocaleString('en-US')} د.ع`,
      `• إجمالي المبالغ المتبقية (حفلة السكراب): ${(
        Number(agg.scrubTotalRemainingIQD) || 0
      ).toLocaleString('en-US')} د.ع`,
      `• مقبوضات اليوم: ${(Number(agg.scrubCollectedTodayIQD) || 0).toLocaleString('en-US')} د.ع`,
      `• مقبوضات آخر 7 أيام: ${(Number(agg.scrubCollectedWeekIQD) || 0).toLocaleString('en-US')} د.ع`,
      `• مقبوضات آخر 30 يوماً: ${(Number(agg.scrubCollectedMonthIQD) || 0).toLocaleString('en-US')} د.ع`,
      `--- الملخص المالي المستقل (حفلة التخرج الرسمية — السعر للطالب: ${(
        Number(agg.officialGradTotalFeePerStudentIQD) || 50000
      ).toLocaleString('en-US')} د.ع) ---`,
      `• إجمالي المقبوضات المستلمة (الحفلة الرسمية): ${(
        Number(agg.officialGradTotalCollectedIQD) || 0
      ).toLocaleString('en-US')} د.ع`,
      `• إجمالي المتبقي (الحفلة الرسمية): ${(
        Number(agg.officialGradTotalRemainingIQD) || 0
      ).toLocaleString('en-US')} د.ع`,
      `• فحص التطابق المحاسبي الآلي: ${
        Number(agg.accountingInconsistenciesCount) > 0
          ? `يوجد (${agg.accountingInconsistenciesCount}) تنبيه محاسبي يحتاج تدقيق`
          : 'جميع الأرصدة متطابقة 100% مع مجموع الدفعات الموثقة بدون أي تناقض'
      }`
    );
  }

  lines.push(
    `--- مؤشرات الإدارة والتنظيم والمشرفين ---`,
    `• عدد المشرفين المعتمدين: ${Number(agg.totalSupervisorsCount) || 0}`,
    `• المشتركون المفعلون في بوت Telegram: ${Number(agg.activeTelegramSubscribersCount) || 0}`,
    `• عدد الإعلانات المنشورة: ${Number(agg.publishedAnnouncementsCount) || 0}`,
    `• طلبات الإشراف المفتوحة: ${Number(agg.pendingModeratorRequestsCount) || 0}`,
    `• طلبات ربط السجل المالي المعلقة: ${Number(agg.pendingFinancialLinkRequestsCount) || 0}`,
    `• وصولات الدفع المعلقة للمراجعة: ${Number(agg.pendingReceiptSubmissionsCount) || 0}`,
    `• العمليات الإدارية المسجلة اليوم: ${Number(agg.todayOperationsCount) || 0} (وآخر 7 أيام: ${
      Number(agg.weekOperationsCount) || 0
    })`,
    `• الطلاب المضافون اليوم: ${Number(agg.newStudentsAddedTodayCount) || 0} (وآخر 7 أيام: ${
      Number(agg.newStudentsAddedWeekCount) || 0
    })`
  );

  if (Array.isArray(agg.latestAnnouncementTitles) && agg.latestAnnouncementTitles.length > 0) {
    lines.push(
      `• عناوين آخر الإعلانات المنشورة: ${agg.latestAnnouncementTitles.slice(0, 5).join(' | ')}`
    );
  }

  if (
    Array.isArray(agg.supervisorAnnouncementsTitles) &&
    agg.supervisorAnnouncementsTitles.length > 0
  ) {
    lines.push(
      `• عناوين إعلانات المشرفين الداخلية: ${agg.supervisorAnnouncementsTitles
        .slice(0, 5)
        .join(' | ')}`
    );
  }

  if (
    Array.isArray(agg.supervisorResponsibilitiesSummary) &&
    agg.supervisorResponsibilitiesSummary.length > 0
  ) {
    lines.push(
      `• صلاحيات ومهام المشرف الحالي: ${agg.supervisorResponsibilitiesSummary.join('، ')}`
    );
  }

  return lines.join('\n');
}

// ============================================================================
// 5. DETERMINISTIC STUDENT LIST PARSER (For Assistant C Preview Only)
// ============================================================================

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizeDigits(str: string): string {
  return String(str || '').replace(/[٠-٩۰-۹]/g, (d) => ARABIC_DIGIT_MAP[d] || d);
}

export function normalizeArabicForMatch(name: string): string {
  return String(name || '')
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export interface AssistantCParsedPreviewItem {
  lineNumber: number;
  rawLine: string;
  studentName: string;
  paidAmountIQD: number;
  totalFeeIQD: number;
  remainingAmountIQD: number;
  paymentStatusArabic: 'مكتمل' | 'مدفوع جزئياً' | 'غير مدفوع' | 'يحتاج مراجعة';
  notes: string;
  duplicateWarning: string | null;
  isValid: boolean;
  parseErrorReason?: string;
}

export function deterministicParseStudentListForPreview(
  rawText: string,
  existingNormalizedNames: string[] = [],
  defaultTotalFeeIQD = 35000
): {
  validItems: AssistantCParsedPreviewItem[];
  invalidLines: AssistantCParsedPreviewItem[];
  summaryArabic: string;
} {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const validItems: AssistantCParsedPreviewItem[] = [];
  const invalidLines: AssistantCParsedPreviewItem[] = [];
  const seenInBatch = new Set<string>();
  const existingSet = new Set(existingNormalizedNames.map((n) => normalizeArabicForMatch(n)));

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    const normalizedLine = normalizeDigits(rawLine)
      .replace(/^\d+[\.\-\)\s]+/, '') // remove leading numbering like "1- " or "1. "
      .trim();

    // Split by dash, colon, or pipe
    const parts = normalizedLine
      .split(/\s*[-–—:|]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    let studentName = '';
    let paidAmountIQD = 0;
    const notesParts: string[] = [];

    if (parts.length >= 2) {
      studentName = parts[0];
      for (let i = 1; i < parts.length; i++) {
        const segment = parts[i];
        const thousandMatch = segment.match(/(\d+(?:\.\d+)?)\s*(?:الف|ألف|آلاف)/);
        const directNumMatch = segment.replace(/,/g, '').match(/(\d{4,6}|\b0\b)/);

        if (thousandMatch) {
          paidAmountIQD = Math.round(parseFloat(thousandMatch[1]) * 1000);
          const leftover = segment.replace(thousandMatch[0], '').replace(/واصل|مدفوع|د\.ع|دينار/g, '').trim();
          if (leftover) notesParts.push(leftover);
        } else if (directNumMatch) {
          paidAmountIQD = parseInt(directNumMatch[1], 10);
          const leftover = segment
            .replace(/,/g, '')
            .replace(directNumMatch[1], '')
            .replace(/واصل|مدفوع|د\.ع|دينار/g, '')
            .trim();
          if (leftover) notesParts.push(leftover);
        } else {
          notesParts.push(segment);
        }
      }
    } else {
      // Single segment without separator: look for trailing amount
      const thousandMatch = normalizedLine.match(/^(.*?)\s+(\d+(?:\.\d+)?)\s*(?:الف|ألف|آلاف)(.*)$/);
      const numMatch = normalizedLine.replace(/,/g, '').match(/^(.*?)\s+(\d{4,6}|\b0\b)(.*)$/);
      if (thousandMatch) {
        studentName = thousandMatch[1].replace(/واصل|مدفوع/g, '').trim();
        paidAmountIQD = Math.round(parseFloat(thousandMatch[2]) * 1000);
        if (thousandMatch[3]?.trim()) notesParts.push(thousandMatch[3].trim());
      } else if (numMatch) {
        studentName = numMatch[1].replace(/واصل|مدفوع/g, '').trim();
        paidAmountIQD = parseInt(numMatch[2], 10);
        if (numMatch[3]?.trim()) notesParts.push(numMatch[3].trim());
      } else {
        studentName = normalizedLine;
      }
    }

    studentName = studentName.replace(/\s+/g, ' ').trim();
    const arabicWords = studentName.split(' ').filter(Boolean);

    if (studentName.length < 3 || arabicWords.length < 2 || /\d/.test(studentName)) {
      invalidLines.push({
        lineNumber,
        rawLine,
        studentName: studentName || 'غير صالح',
        paidAmountIQD: 0,
        totalFeeIQD: defaultTotalFeeIQD,
        remainingAmountIQD: defaultTotalFeeIQD,
        paymentStatusArabic: 'يحتاج مراجعة',
        notes: '',
        duplicateWarning: null,
        isValid: false,
        parseErrorReason:
          'السطر لا يحتوي على اسم طالب ثنائي أو ثلاثي واضح (يجب كتابة الاسم ثم المبلغ مثل: محمد باقر حسن - 35000).',
      });
      return;
    }

    const normName = normalizeArabicForMatch(studentName);
    let duplicateWarning: string | null = null;
    if (seenInBatch.has(normName)) {
      duplicateWarning = 'تحذير: هذا الاسم مكرر مرتين داخل نفس القائمة المنسوخة.';
    } else if (existingSet.has(normName)) {
      duplicateWarning = 'تنبيه: يوجد طالب مطابق لهذا الاسم مسجل مسبقاً في قاعدة البيانات.';
    }
    seenInBatch.add(normName);

    const remainingAmountIQD = Math.max(0, defaultTotalFeeIQD - paidAmountIQD);
    let paymentStatusArabic: 'مكتمل' | 'مدفوع جزئياً' | 'غير مدفوع' | 'يحتاج مراجعة' =
      'غير مدفوع';
    if (paidAmountIQD > defaultTotalFeeIQD) {
      paymentStatusArabic = 'يحتاج مراجعة';
    } else if (paidAmountIQD >= defaultTotalFeeIQD) {
      paymentStatusArabic = 'مكتمل';
    } else if (paidAmountIQD > 0) {
      paymentStatusArabic = 'مدفوع جزئياً';
    }

    validItems.push({
      lineNumber,
      rawLine,
      studentName,
      paidAmountIQD,
      totalFeeIQD: defaultTotalFeeIQD,
      remainingAmountIQD,
      paymentStatusArabic,
      notes: notesParts.join(' — '),
      duplicateWarning,
      isValid: true,
    });
  });

  const summaryArabic = `تم تحليل (${lines.length}) سطراً بنجاح: (${validItems.length}) سجل صالح للمعاينة، و(${invalidLines.length}) سطر غير صالح، مع اكتشاف (${
    validItems.filter((i) => i.duplicateWarning).length
  }) تنبيه تكرار/تطابق. هذه معاينة فقط ولم يتم إدخال أي سجل في قاعدة البيانات بعد.`;

  return { validItems, invalidLines, summaryArabic };
}

// ============================================================================
// 6. PROVIDER ADAPTERS (Groq Primary Free, Gemini Secondary Free)
// ============================================================================

async function callGroqFreeProvider(params: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  timeoutMs: number;
  jsonMode?: boolean;
}): Promise<{
  ok: boolean;
  text: string;
  modelUsed: string;
  statusCode?: number;
  errorReason?: string;
  quotaRemaining?: string;
}> {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!isGroqKeyConfigured()) {
    return {
      ok: false,
      text: '',
      modelUsed: providerStates.groq.freeTierModel,
      statusCode: 503,
      errorReason:
        'مفتاح GROQ_API_KEY المجاني غير مضاف في متغيرات البيئة على الخادم بعد.',
    };
  }

  const now = Date.now();
  if (providerStates.groq.cooldownUntilMs > now) {
    const secs = Math.ceil((providerStates.groq.cooldownUntilMs - now) / 1000);
    return {
      ok: false,
      text: '',
      modelUsed: providerStates.groq.freeTierModel,
      statusCode: 429,
      errorReason: `مزود Groq المجاني في فترة تهدئة مؤقتة بسبب الحد المجاني (${secs} ثانية متبقية).`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const bodyPayload: Record<string, any> = {
      model: providerStates.groq.freeTierModel,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
      max_tokens: params.maxTokens,
      temperature: 0.35,
    };

    if (params.jsonMode) {
      bodyPayload.response_format = { type: 'json_object' };
    }

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    const remainingReq = res.headers.get('x-ratelimit-remaining-requests');
    const remainingTok = res.headers.get('x-ratelimit-remaining-tokens');
    if (remainingReq || remainingTok) {
      providerStates.groq.remainingQuotaHint = `الطلبات المتبقية: ${remainingReq || '-'} | التوكنات: ${remainingTok || '-'}`;
    }

    const data: any = await res.json().catch(() => ({}));

    if (res.status === 429) {
      providerStates.groq.cooldownUntilMs = Date.now() + 60 * 1000;
      providerStates.groq.errorsToday += 1;
      providerStates.groq.lastError = 'تم الوصول للحد المجاني المؤقت (429 Rate Limit)';
      providerStates.groq.lastErrorAt = new Date().toISOString();
      return {
        ok: false,
        text: '',
        modelUsed: providerStates.groq.freeTierModel,
        statusCode: 429,
        errorReason:
          'وصل مزود Groq إلى الحد المجاني المؤقت (429). لن يتم تفعيل أي فوترة مدفوعة؛ يمكنك الانتظار دقيقة أو التبديل يدوياً للمزود المجاني البديل.',
      };
    }

    if (!res.ok) {
      providerStates.groq.errorsToday += 1;
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      providerStates.groq.lastError = errMsg;
      providerStates.groq.lastErrorAt = new Date().toISOString();
      return {
        ok: false,
        text: '',
        modelUsed: providerStates.groq.freeTierModel,
        statusCode: res.status,
        errorReason: `خطأ من مزود Groq: ${errMsg}`,
      };
    }

    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    providerStates.groq.requestsToday += 1;
    providerStates.groq.lastSuccessAt = new Date().toISOString();
    providerStates.groq.lastError = null;

    return {
      ok: true,
      text,
      modelUsed: providerStates.groq.freeTierModel,
      quotaRemaining: providerStates.groq.remainingQuotaHint || undefined,
    };
  } catch (err: any) {
    clearTimeout(timer);
    providerStates.groq.errorsToday += 1;
    const reason =
      err?.name === 'AbortError'
        ? 'انتهت مهلة الاتصال بمزود Groq (15 ثانية).'
        : err?.message || 'تعذر الاتصال بمزود Groq.';
    providerStates.groq.lastError = reason;
    providerStates.groq.lastErrorAt = new Date().toISOString();
    return {
      ok: false,
      text: '',
      modelUsed: providerStates.groq.freeTierModel,
      statusCode: 504,
      errorReason: reason,
    };
  }
}

async function callGeminiFreeProvider(params: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  timeoutMs: number;
  jsonMode?: boolean;
}): Promise<{
  ok: boolean;
  text: string;
  modelUsed: string;
  statusCode?: number;
  errorReason?: string;
}> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!isGeminiKeyConfigured()) {
    return {
      ok: false,
      text: '',
      modelUsed: 'gemini-3.8-flash',
      statusCode: 503,
      errorReason:
        'مفتاح GEMINI_API_KEY المجاني غير مهيأ على الخادم حالياً.',
    };
  }

  const now = Date.now();
  if (providerStates.gemini.cooldownUntilMs > now) {
    const secs = Math.ceil((providerStates.gemini.cooldownUntilMs - now) / 1000);
    return {
      ok: false,
      text: '',
      modelUsed: 'gemini-3.8-flash',
      statusCode: 429,
      errorReason: `مزود Gemini المجاني في فترة تهدئة مؤقتة (${secs} ثانية متبقية).`,
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const configObj: Record<string, any> = {
      systemInstruction: `${params.systemPrompt}\nاجعل الإجابة مختصرة وواضحة بما لا يتجاوز ${params.maxTokens} رمزاً.`,
    };
    if (params.jsonMode) {
      configObj.responseMimeType = 'application/json';
    }

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('TIMEOUT_GEMINI')), params.timeoutMs)
    );

    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: params.userPrompt,
        config: configObj,
      }),
      timeoutPromise,
    ]);

    const text = String(response.text || '').trim();
    providerStates.gemini.requestsToday += 1;
    providerStates.gemini.lastSuccessAt = new Date().toISOString();
    providerStates.gemini.lastError = null;
    providerStates.gemini.remainingQuotaHint = 'الخطة المجانية نشطة';

    return {
      ok: true,
      text,
      modelUsed: 'gemini-3.8-flash',
    };
  } catch (err: any) {
    const rawMsg = String(err?.message || err || '');
    providerStates.gemini.errorsToday += 1;
    providerStates.gemini.lastError = rawMsg.slice(0, 160);
    providerStates.gemini.lastErrorAt = new Date().toISOString();

    if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      providerStates.gemini.cooldownUntilMs = Date.now() + 60 * 1000;
      return {
        ok: false,
        text: '',
        modelUsed: 'gemini-3.8-flash',
        statusCode: 429,
        errorReason:
          'تم استنفاد الحصة المجانية المؤقتة لمزود Gemini (429). لن يتم تفعيل أي اشتراك مدفوع؛ يمكنك استخدام المزود المجاني الأساسي Groq أو الانتظار دقيقة.',
      };
    }

    return {
      ok: false,
      text: '',
      modelUsed: 'gemini-3.8-flash',
      statusCode: 502,
      errorReason: `تعذر الاستجابة من مزود Gemini المجاني: ${rawMsg.slice(0, 140)}`,
    };
  }
}

// ============================================================================
// 7. SYSTEM PROMPTS FOR THE 6 SPECIALIZED ASSISTANTS (Iraqi Arabic)
// ============================================================================

export function buildSystemPromptForAssistant(
  assistantId: AIAssistantId,
  anonymizedContextText: string
): string {
  const baseRules = `أنت مساعد ذكي رسمي داخل «مركز الذكاء الاصطناعي — تخرج دفعة التمريض 2027».
تحدث باللهجة العراقية المهذبة والواضحة الممزوجة بالعربية الفصحى المبسطة (مثل: أهلاً بيك، تدلل، الموقف المالي الموثق، عدد طلاب الدفعة...).
قواعد صارمة لا يمكن تجاوزها أبداً:
1. اعتمد حصرياً على الأرقام والإحصائيات الموثقة المرفقة في السياق أدناه، ولا تخمّن أو تؤلف أي رقم مالي أو إحصائي من عندك أبداً.
2. حفلة السكراب (35,000 د.ع) منفصلة مالياً بنسبة 100% عن حفلة التخرج الرسمية (50,000 د.ع).
3. لا تطلب ولا تعرض أي أسماء طلاب فردية أو أرقام هواتف أو بيانات حساسة.
4. أنت مساعد تحليلي واستشاري فقط: لا تملك صلاحية تعديل قاعدة البيانات أو نشر إعلان أو إضافة طالب إلا بعد اعتماد وموافقة الأدمن يدوياً.

${anonymizedContextText}`;

  switch (assistantId) {
    case 'admin_general':
      return `${baseRules}
دورك الحالي: «المساعد الإداري العام (Assistant A)».
أجب بدقة واختصار عن أسئلة الأدمن والمشرفين مثل: كم عدد الطلاب؟ كم طالب مكمل دفع؟ شنو آخر الإعلانات؟ شنو العمليات الجديدة اليوم؟ شنو المهام المفتوحة للمشرفين؟`;

    case 'smart_financial':
      return `${baseRules}
دورك الحالي: «المساعد المالي الذكي (Assistant B)».
حلّل الأرقام المالية المجمعة والموثقة فقط (إجمالي المقبوضات، المتبقي، مقبوضات اليوم والأسبوع والشهر، المقارنة بين حفلة السكراب والحفلة الرسمية، وتنبيهات التطابق المحاسبي). لا تحسب أي رقم بالتخمين بل اشرح الأرقام الموثقة المرفقة في السياق بوضوح.`;

    case 'student_import':
      return `${baseRules}
دورك الحالي: «مساعد استيراد وتحليل قوائم الطلاب (Assistant C)».
ساعد الأدمن في مراجعة معاينة قوائم الطلاب المستخرجة، وتوضيح المبالغ المدفوعة والمتبقية على أساس سعر حفلة السكراب (35,000 د.ع)، وتنبيهات الأسماء المكررة قبل الاعتماد اليدوي.`;

    case 'announcement_writer':
      return `${baseRules}
دورك الحالي: «مساعد صياغة الإعلانات الرسمية (Assistant D)».
اكتب مسودات إعلانات احترافية وجذابة لطلاب ومشرفي دفعة التمريض 2027 (إعلان عام، إعلان الطلاب، أو إعلان المشرفين) باللهجة العراقية الراقية أو الفصحى الرسمية حسب الطلب، مع تذكير الأدمن بأن المسودة جاهزة للمراجعة والاعتماد قبل النشر والإرسال عبر بوت Telegram.`;

    case 'reporting_assistant':
      return `${baseRules}
دورك الحالي: «مساعد التقارير الإدارية والمالية (Assistant E)».
أنشئ تقارير يومية وأسبوعية وشهرية منظمة ومقارنات مالية وملخصات لنشاط المشرفين والطلاب الجدد بالاعتماد الحصري على الأرقام الموثقة، لكي يتمكن الأدمن من نسخها أو تصديرها.`;

    case 'supervisor_assistant':
      return `${baseRules}
دورك الحالي: «مساعد المشرفين والمنظمين (Assistant F)».
اشرح للمشرف مهام الإشراف الموكلة إليه، الإعلانات الخاصة بالمشرفين، تعليمات تدقيق الوصولات والدفعات، والملخصات المسموح له بالاطلاع عليها، دون كشف أي إعدادات خاصة بالأدمن العام فقط.`;
  }
}

// ============================================================================
// 8. DETERMINISTIC ENGINE EXPLANATION (Used alongside or when External API is unconfigured)
// ============================================================================

export function generateDeterministicVerifiedSummary(params: {
  assistantId: AIAssistantId;
  userPrompt: string;
  aggregates: Partial<AnonymizedSystemAggregates>;
  role: BackendVerifiedRole;
}): string {
  const { assistantId, userPrompt, aggregates: agg, role } = params;
  const q = String(userPrompt || '').trim();

  const totalStudents = Number(agg.totalStudents) || 0;
  const completed = Number(agg.completedCount) || 0;
  const partial = Number(agg.partialCount) || 0;
  const unpaid = Number(agg.unpaidCount) || 0;
  const scrubCollected = Number(agg.scrubTotalCollectedIQD) || 0;
  const scrubRemaining = Number(agg.scrubTotalRemainingIQD) || 0;
  const todayColl = Number(agg.scrubCollectedTodayIQD) || 0;
  const weekColl = Number(agg.scrubCollectedWeekIQD) || 0;
  const monthColl = Number(agg.scrubCollectedMonthIQD) || 0;
  const gradCollected = Number(agg.officialGradTotalCollectedIQD) || 0;
  const gradRemaining = Number(agg.officialGradTotalRemainingIQD) || 0;

  if (assistantId === 'smart_financial') {
    return [
      `📊 **التحليل المالي الموثق من قاعدة البيانات (حسابات حتمية دقيقة 100%):**`,
      ``,
      `1️⃣ **موقف حفلة السكراب (السعر المعتمد: ${(Number(agg.scrubTotalFeePerStudentIQD) || 35000).toLocaleString('en-US')} د.ع):**`,
      `• إجمالي المبالغ المستلمة الموثقة: **${scrubCollected.toLocaleString('en-US')} د.ع**`,
      `• إجمالي المبالغ المتبقية بذمة الطلاب: **${scrubRemaining.toLocaleString('en-US')} د.ع**`,
      `• مقبوضات اليوم: **${todayColl.toLocaleString('en-US')} د.ع** | آخر 7 أيام: **${weekColl.toLocaleString('en-US')} د.ع** | آخر 30 يوماً: **${monthColl.toLocaleString('en-US')} د.ع**`,
      `• توزيع الطلاب (${totalStudents}): مكتمل (**${completed}**) • مدفوع جزئياً (**${partial}**) • غير مدفوع (**${unpaid}**).`,
      ``,
      `2️⃣ **موقف حفلة التخرج الرسمية (منفصلة مالياً 100%):**`,
      `• إجمالي المقبوضات المستلمة: **${gradCollected.toLocaleString('en-US')} د.ع**`,
      `• إجمالي المبالغ المتبقية: **${gradRemaining.toLocaleString('en-US')} د.ع**`,
      ``,
      `3️⃣ **فحص التطابق المحاسبي:**`,
      Number(agg.accountingInconsistenciesCount) > 0
        ? `⚠️ تم رصد (${agg.accountingInconsistenciesCount}) ملاحظة محاسبية تحتاج مراجعة: ${(agg.accountingInconsistencyNotes || []).join('، ')}`
        : `✅ جميع أرصدة الطلاب وحالات الدفع متطابقة 100% مع سندات القبض الموثقة بدون أي تعارض محاسبي.`,
    ].join('\n');
  }

  if (assistantId === 'supervisor_assistant') {
    return [
      `🩺 **ملخص مهام وتوجيهات المشرفين — دفعة التمريض 2027:**`,
      ``,
      `• **صلاحياتك ومهامك المعتمدة:** ${(agg.supervisorResponsibilitiesSummary || ['متابعة إعلانات الدفعة', 'مراجعة الطلبات المعلقة حسب الصلاحية']).join('، ')}.`,
      `• **المهام المفتوحة حالياً للفريق:**`,
      `  - طلبات ربط السجل المالي المعلقة: **${Number(agg.pendingFinancialLinkRequestsCount) || 0}**`,
      `  - وصولات الدفع المعلقة للتدقيق: **${Number(agg.pendingReceiptSubmissionsCount) || 0}**`,
      `  - سجلات طلاب تحتاج مراجعة: **${Number(agg.needsReviewCount) || 0}**`,
      `• **آخر إعلانات المشرفين الداخلية:** ${(agg.supervisorAnnouncementsTitles || []).slice(0, 3).join(' | ') || 'لا توجد إعلانات مشرفين جديدة حالياً'}.`,
      `• **تعليمات العمل:** يرجى التأكد من رقم الوصل والمبلغ الفعلي قبل الموافقة على أي دفعة، وكتابة السبب الإلزامي عند أي تعديل.`,
    ].join('\n');
  }

  if (assistantId === 'reporting_assistant') {
    return [
      `📑 **التقرير الإداري والمالي الموحد — دفعة التمريض 2027:**`,
      ``,
      `• **إجمالي طلاب الدفعة النشطين:** ${totalStudents} طالباً وطالبة`,
      `• **حالة التسديد (حفلة السكراب):** ${completed} مكتمل (${totalStudents > 0 ? Math.round((completed / totalStudents) * 100) : 0}%) | ${partial} جزئي | ${unpaid} غير مدفوع`,
      role === 'admin' || agg.scrubTotalCollectedIQD !== undefined
        ? `• **المقبوضات الموثقة:** السكراب (${scrubCollected.toLocaleString('en-US')} د.ع) | التخرج الرسمي (${gradCollected.toLocaleString('en-US')} د.ع)`
        : `• **المقبوضات المالية:** (محجوبة حسب صلاحية العرض الحالية)`,
      `• **النشاط الإداري:** ${Number(agg.todayOperationsCount) || 0} عملية اليوم | ${Number(agg.weekOperationsCount) || 0} عملية خلال آخر 7 أيام`,
      `• **الطلاب الجدد المضافون:** ${Number(agg.newStudentsAddedTodayCount) || 0} اليوم | ${Number(agg.newStudentsAddedWeekCount) || 0} هذا الأسبوع`,
      `• **قنوات التواصل:** ${Number(agg.activeTelegramSubscribersCount) || 0} مشترك مفعل في بوت Telegram | ${Number(agg.publishedAnnouncementsCount) || 0} إعلان منشور.`,
    ].join('\n');
  }

  // Default: Assistant A (General Administrative Assistant)
  return [
    `أهلاً بيك في **مركز الذكاء الاصطناعي — دفعة التمريض 2027** 🩺🎓`,
    `إليك أحدث الأرقام الموثقة من قاعدة البيانات الحالية رداً على سؤالك (${q || 'ملخص عام'}):`,
    ``,
    `• **إجمالي عدد الطلاب بالدفعة:** **${totalStudents}** طالباً وطالبة.`,
    `• **حالة دفع حفلة السكراب:** **${completed}** طالب مكمل دفع بالكامل، **${partial}** دافع عربون/جزئي، و**${unpaid}** غير دافع حتى الآن.`,
    role === 'admin' || agg.scrubTotalCollectedIQD !== undefined
      ? `• **مجموع المبالغ المستلمة (السكراب):** **${scrubCollected.toLocaleString('en-US')} د.ع** (والمتبقي **${scrubRemaining.toLocaleString('en-US')} د.ع**).`
      : '',
    `• **آخر الإعلانات المنشورة (${Number(agg.publishedAnnouncementsCount) || 0}):** ${(agg.latestAnnouncementTitles || []).slice(0, 3).join(' | ') || 'لا توجد إعلانات حالياً'}.`,
    `• **العمليات المسجلة اليوم:** **${Number(agg.todayOperationsCount) || 0}** عملية جديدة.`,
    `• **المهام المفتوحة للمشرفين:** (${Number(agg.pendingReceiptSubmissionsCount) || 0}) وصل قيد التدقيق، (${Number(agg.pendingFinancialLinkRequestsCount) || 0}) طلب ربط سجل مالي، و(${Number(agg.pendingModeratorRequestsCount) || 0}) طلب انضمام للإشراف.`,
  ]
    .filter(Boolean)
    .join('\n');
}

// ============================================================================
// 9. UNIFIED AI EXECUTION ROUTER (Enforces Rate Limits, Privacy & Free Providers)
// ============================================================================

export function checkAndRecordUserRateLimit(userId: string): {
  allowed: boolean;
  errorArabic?: string;
  userDailyUsed: number;
  globalDailyUsed: number;
  globalDailyLimit: number;
} {
  resetDailyCountersIfNeeded();
  const config = getAIProviderConfig();

  if (!config.AI_ENABLED) {
    return {
      allowed: false,
      errorArabic: 'مركز الذكاء الاصطناعي متوقف مؤقتاً من إعدادات الخادم (AI_ENABLED=false).',
      userDailyUsed: 0,
      globalDailyUsed: globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
    };
  }

  if (globalDailyRequestsUsed >= config.AI_DAILY_REQUEST_LIMIT) {
    return {
      allowed: false,
      errorArabic: `تم الوصول إلى الحد اليومي المجاني العام للطلبات (${config.AI_DAILY_REQUEST_LIMIT} طلب/يوم) لحماية الحصة المجانية. يتجدد العداد تلقائياً غداً بدون أي رسوم.`,
      userDailyUsed: 0,
      globalDailyUsed: globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
    };
  }

  const cleanUid = String(userId || 'anonymous').slice(0, 64);
  const now = Date.now();
  const existing = userUsageMap.get(cleanUid);

  if (!existing || existing.dayKey !== currentDayKey) {
    userUsageMap.set(cleanUid, {
      minuteWindowStart: now,
      minuteCount: 1,
      dayKey: currentDayKey,
      dayCount: 1,
    });
    globalDailyRequestsUsed += 1;
    return {
      allowed: true,
      userDailyUsed: 1,
      globalDailyUsed: globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
    };
  }

  if (now - existing.minuteWindowStart > 60 * 1000) {
    existing.minuteWindowStart = now;
    existing.minuteCount = 0;
  }

  if (existing.minuteCount >= 12) {
    return {
      allowed: false,
      errorArabic:
        'لقد أرسلت عدداً كبيراً من الطلبات خلال دقيقة واحدة (الحد الأقصى 12 طلباً/دقيقة). يرجى الانتظار ثوانٍ قليلة ثم المحاولة مجدداً.',
      userDailyUsed: existing.dayCount,
      globalDailyUsed: globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
    };
  }

  if (existing.dayCount >= 80) {
    return {
      allowed: false,
      errorArabic:
        'وصل حسابك إلى الحد اليومي المسموح للمستخدم الواحد (80 طلباً/يوم) ضمن الخطة المجانية.',
      userDailyUsed: existing.dayCount,
      globalDailyUsed: globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
    };
  }

  existing.minuteCount += 1;
  existing.dayCount += 1;
  globalDailyRequestsUsed += 1;

  return {
    allowed: true,
    userDailyUsed: existing.dayCount,
    globalDailyUsed: globalDailyRequestsUsed,
    globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
  };
}

export async function executeFreeAIRequest(params: {
  userId: string;
  role: BackendVerifiedRole;
  canViewFinances?: boolean;
  assistantId: AIAssistantId;
  preferredProvider?: AIProviderId;
  userPrompt: string;
  anonymizedAggregates?: Partial<AnonymizedSystemAggregates>;
  jsonMode?: boolean;
}): Promise<{
  ok: boolean;
  providerUsed: AIProviderId | 'deterministic_local';
  modelUsed: string;
  replyText: string;
  usedLiveExternalAPI: boolean;
  providerNoticeArabic?: string;
  quotaStatus?: {
    globalDailyUsed: number;
    globalDailyLimit: number;
    userDailyUsed: number;
    remainingQuotaHint?: string | null;
  };
  errorCode?: string;
}> {
  refreshProviderConfigurationFlags();
  const config = getAIProviderConfig();

  // 1. Verify Role Permission
  const perm = verifyAssistantPermission({
    role: params.role,
    assistantId: params.assistantId,
    canViewFinances: params.canViewFinances,
  });

  if (!perm.allowed) {
    return {
      ok: false,
      providerUsed: 'deterministic_local',
      modelUsed: 'rbac_guard',
      replyText: perm.reasonArabic || 'غير مصرح لك باستخدام هذا المساعد.',
      usedLiveExternalAPI: false,
      errorCode: 'FORBIDDEN_ROLE',
    };
  }

  // 2. Sanitize User Prompt (Never send PII to external providers)
  const sanitizedUserPrompt = sanitizeTextForExternalAI(params.userPrompt);
  if (!sanitizedUserPrompt) {
    return {
      ok: false,
      providerUsed: 'deterministic_local',
      modelUsed: 'input_validator',
      replyText: 'يرجى كتابة السؤال أو النص المطلوب أولاً.',
      usedLiveExternalAPI: false,
      errorCode: 'EMPTY_INPUT',
    };
  }

  // 3. Duplicate Request Protection (8 seconds window)
  const dupKey = `${params.userId}:${params.assistantId}:${params.preferredProvider || 'auto'}:${sanitizedUserPrompt.slice(0, 180)}`;
  const cachedDup = recentDuplicateGuards.get(dupKey);
  if (cachedDup && Date.now() - cachedDup.timestamp < 8000) {
    return cachedDup.responsePayload;
  }

  // 4. Check Rate Limits
  const rateCheck = checkAndRecordUserRateLimit(params.userId);
  if (!rateCheck.allowed) {
    return {
      ok: false,
      providerUsed: 'deterministic_local',
      modelUsed: 'rate_limiter',
      replyText: rateCheck.errorArabic || 'تم تجاوز حد الطلبات المسموح.',
      usedLiveExternalAPI: false,
      errorCode: 'RATE_LIMITED',
      quotaStatus: {
        globalDailyUsed: rateCheck.globalDailyUsed,
        globalDailyLimit: rateCheck.globalDailyLimit,
        userDailyUsed: rateCheck.userDailyUsed,
      },
    };
  }

  const anonymizedContext = formatAnonymizedContextForAI(
    params.anonymizedAggregates || {},
    params.role
  );
  const systemPrompt = buildSystemPromptForAssistant(
    params.assistantId,
    anonymizedContext
  );

  // Determine target provider order (manual override or configured primary)
  const targetPrimary: AIProviderId =
    params.preferredProvider &&
    ['groq', 'gemini', 'cohere', 'huggingface'].includes(params.preferredProvider)
      ? params.preferredProvider
      : config.AI_PRIMARY_PROVIDER;

  let externalResult: {
    ok: boolean;
    text: string;
    modelUsed: string;
    statusCode?: number;
    errorReason?: string;
  } | null = null;
  let chosenProvider: AIProviderId = targetPrimary;

  if (targetPrimary === 'groq') {
    externalResult = await callGroqFreeProvider({
      systemPrompt,
      userPrompt: sanitizedUserPrompt,
      maxTokens: config.AI_MAX_OUTPUT_TOKENS,
      timeoutMs: config.AI_REQUEST_TIMEOUT_MS,
      jsonMode: params.jsonMode,
    });
  } else if (targetPrimary === 'gemini') {
    externalResult = await callGeminiFreeProvider({
      systemPrompt,
      userPrompt: sanitizedUserPrompt,
      maxTokens: config.AI_MAX_OUTPUT_TOKENS,
      timeoutMs: config.AI_REQUEST_TIMEOUT_MS,
      jsonMode: params.jsonMode,
    });
  } else {
    externalResult = {
      ok: false,
      text: '',
      modelUsed: providerStates[targetPrimary].freeTierModel,
      statusCode: 503,
      errorReason: `المحول (${providerStates[targetPrimary].nameArabic}) معطل افتراضياً لحين تفعيله يدوياً في الخادم.`,
    };
  }

  if (externalResult.ok && externalResult.text) {
    const successPayload = {
      ok: true,
      providerUsed: chosenProvider,
      modelUsed: externalResult.modelUsed,
      replyText: externalResult.text,
      usedLiveExternalAPI: true,
      quotaStatus: {
        globalDailyUsed: rateCheck.globalDailyUsed,
        globalDailyLimit: rateCheck.globalDailyLimit,
        userDailyUsed: rateCheck.userDailyUsed,
        remainingQuotaHint: providerStates[chosenProvider].remainingQuotaHint,
      },
    };
    recentDuplicateGuards.set(dupKey, {
      timestamp: Date.now(),
      responsePayload: successPayload,
    });
    return successPayload;
  }

  // Primary provider was unavailable or hit free quota:
  // Do NOT silently charge or endlessly retry. Return clear provider notice + verified deterministic response so admin is never stuck.
  const deterministicText = generateDeterministicVerifiedSummary({
    assistantId: params.assistantId,
    userPrompt: sanitizedUserPrompt,
    aggregates: params.anonymizedAggregates || {},
    role: params.role,
  });

  const fallbackHint =
    targetPrimary === 'groq' && isGeminiKeyConfigured()
      ? 'يمكنك التبديل يدوياً من القائمة العلوية إلى المزود المجاني البديل (Google Gemini Free Tier).'
      : targetPrimary === 'gemini' && isGroqKeyConfigured()
      ? 'يمكنك التبديل يدوياً من القائمة العلوية إلى المزود المجاني الأساسي (Groq Free Tier).'
      : 'لتفعيل الردود التوليدية الحية، أضف مفتاح GROQ_API_KEY المجاني في متغيرات البيئة (Environment Variables) على الخادم.';

  const responsePayload = {
    ok: true,
    providerUsed: 'deterministic_local' as const,
    modelUsed: 'deterministic-verified-engine',
    replyText: deterministicText,
    usedLiveExternalAPI: false,
    providerNoticeArabic: `${
      externalResult?.errorReason || 'المزود الخارجي غير متصل حالياً.'
    } ${fallbackHint} (تم عرض الإحصائيات والبيانات الحتمية الموثقة مباشرة من قاعدة البيانات).`,
    quotaStatus: {
      globalDailyUsed: rateCheck.globalDailyUsed,
      globalDailyLimit: rateCheck.globalDailyLimit,
      userDailyUsed: rateCheck.userDailyUsed,
      remainingQuotaHint: providerStates[chosenProvider].remainingQuotaHint,
    },
  };

  recentDuplicateGuards.set(dupKey, {
    timestamp: Date.now(),
    responsePayload,
  });

  return responsePayload;
}

// ============================================================================
// 10. ANNOUNCEMENT DRAFTING ENGINE (Assistant D)
// ============================================================================

export async function generateAnnouncementDraft(params: {
  userId: string;
  role: BackendVerifiedRole;
  preferredProvider?: AIProviderId;
  title: string;
  tone: 'friendly_iraqi' | 'formal_academic' | 'celebratory_grad' | 'urgent_notice';
  length: 'short' | 'medium' | 'detailed';
  audience: 'general' | 'students' | 'supervisors';
  mainMessage: string;
  anonymizedAggregates?: Partial<AnonymizedSystemAggregates>;
}): Promise<{
  ok: boolean;
  providerUsed: AIProviderId | 'deterministic_local';
  usedLiveExternalAPI: boolean;
  draftTitle: string;
  draftContent: string;
  audience: 'general' | 'students' | 'supervisors';
  providerNoticeArabic?: string;
}> {
  const perm = verifyAssistantPermission({
    role: params.role,
    assistantId: 'announcement_writer',
  });
  if (!perm.allowed) {
    return {
      ok: false,
      providerUsed: 'deterministic_local',
      usedLiveExternalAPI: false,
      draftTitle: '',
      draftContent: perm.reasonArabic || 'غير مصرح لك بصياغة الإعلانات الرسمية.',
      audience: params.audience,
    };
  }

  const toneArabic =
    params.tone === 'friendly_iraqi'
      ? 'ودّي باللهجة العراقية الراقية المحببة للطلاب'
      : params.tone === 'celebratory_grad'
      ? 'حماسي واحتفالي بمناسبة تخرج دفعة التمريض 2027'
      : params.tone === 'urgent_notice'
      ? 'تنبيه إداري عاجل ومباشر'
      : 'رسمي ومنظم وواضح';

  const lengthArabic =
    params.length === 'short'
      ? 'قصير ومختصر (3-4 أسطر)'
      : params.length === 'detailed'
      ? 'مفصل ومنظم بنقاط واضحة'
      : 'متوسط الطول ومتكامل';

  const audienceArabic =
    params.audience === 'supervisors'
      ? 'المشرفين وأعضاء لجنة التنظيم فقط'
      : params.audience === 'students'
      ? 'طلاب وطالبات دفعة التمريض 2027 المسجلين'
      : 'الجمهور العام وجميع زوار وطلاب دفعة التمريض 2027';

  const prompt = `اكتب مسودة إعلان جاهزة للنشر في منصة «تخرج دفعة التمريض 2027»:
- العنوان المقترح: "${sanitizeTextForExternalAI(params.title)}"
- الجمهور المستهدف: ${audienceArabic}
- النبرة والأسلوب: ${toneArabic}
- الطول المطلوب: ${lengthArabic}
- الفكرة والرسالة الأساسية: "${sanitizeTextForExternalAI(params.mainMessage)}"

اكتب نص الإعلان النهائي مباشرة باللغة العربية بدون مقدمات خارجية لكي يراجعه الأدمن ويعدله قبل النشر.`;

  const aiRes = await executeFreeAIRequest({
    userId: params.userId,
    role: params.role,
    assistantId: 'announcement_writer',
    preferredProvider: params.preferredProvider,
    userPrompt: prompt,
    anonymizedAggregates: params.anonymizedAggregates,
  });

  if (aiRes.usedLiveExternalAPI && aiRes.replyText) {
    return {
      ok: true,
      providerUsed: aiRes.providerUsed,
      usedLiveExternalAPI: true,
      draftTitle: params.title.trim() || 'إعلان تخرج دفعة التمريض 2027 🩺🎓',
      draftContent: aiRes.replyText,
      audience: params.audience,
    };
  }

  // Structured editable Arabic template when external LLM key is not set or in cooldown
  const greeting =
    params.audience === 'supervisors'
      ? 'تحية طيبة لزملائنا المشرفين وأعضاء لجنة تنظيم دفعة التمريض 2027 🩺📋'
      : params.audience === 'students'
      ? 'مساء الخير زملائنا خريجي وخريجات دفعة التمريض 2027 الأعزاء 🩺🎓'
      : 'أهلاً وسهلاً بكم في منصة تخرج دفعة التمريض 2027 — رحلة علم، تعب، وذكريات تجمعنا ✨🎓';

  const closing =
    params.audience === 'supervisors'
      ? 'يرجى من جميع المشرفين الالتزام بالتعليمات أعلاه وتوثيق العمليات في مركز البيانات المالية والإدارية.\n\nإدارة تنظيم دفعة التمريض 2027'
      : 'نتمنى التوفيق لجميع زملائنا، ولأي استفسار يمكنكم مراجعة لجنة تنظيم الدفعة أو متابعة الإشعارات الفورية عبر بوت Telegram الرسمي.\n\nفريق تنظيم دفعة التمريض 2027 🩺🎓';

  const builtDraft = `${greeting}\n\n📌 **${params.title.trim() || 'تنويه هام للدفعة'}**\n\n${
    params.mainMessage.trim() ||
    'نود إعلامكم بآخر المستجدات التنظيمية الخاصة بفعاليات تخرج دفعة 2027.'
  }\n\n${closing}`;

  return {
    ok: true,
    providerUsed: 'deterministic_local',
    usedLiveExternalAPI: false,
    draftTitle: params.title.trim() || 'إعلان تخرج دفعة التمريض 2027 🩺🎓',
    draftContent: builtDraft,
    audience: params.audience,
    providerNoticeArabic: aiRes.providerNoticeArabic,
  };
}

// ============================================================================
// 11. HEALTH & STATUS ENDPOINT PAYLOAD (With Live Ping Option)
// ============================================================================

export async function getAICenterHealthAndStatus(runLivePing = false) {
  refreshProviderConfigurationFlags();
  const config = getAIProviderConfig();

  let groqLiveVerified = Boolean(providerStates.groq.lastSuccessAt);
  let geminiLiveVerified = Boolean(providerStates.gemini.lastSuccessAt);

  if (runLivePing) {
    if (providerStates.groq.configuredKey) {
      const testGroq = await callGroqFreeProvider({
        systemPrompt: 'أجب بكلمة واحدة فقط: متصل',
        userPrompt: 'فحص اتصال',
        maxTokens: 16,
        timeoutMs: 8000,
      });
      groqLiveVerified = testGroq.ok;
    }
    if (providerStates.gemini.configuredKey) {
      const testGemini = await callGeminiFreeProvider({
        systemPrompt: 'أجب بكلمة واحدة فقط: متصل',
        userPrompt: 'فحص اتصال',
        maxTokens: 16,
        timeoutMs: 8000,
      });
      geminiLiveVerified = testGemini.ok;
    }
  }

  const now = Date.now();

  return {
    checkedAt: new Date().toISOString(),
    config,
    usage: {
      dayKey: currentDayKey,
      globalDailyRequestsUsed,
      globalDailyLimit: config.AI_DAILY_REQUEST_LIMIT,
      globalRemainingToday: Math.max(0, config.AI_DAILY_REQUEST_LIMIT - globalDailyRequestsUsed),
    },
    providers: {
      groq: {
        ...providerStates.groq,
        inCooldown: providerStates.groq.cooldownUntilMs > now,
        cooldownSecondsRemaining:
          providerStates.groq.cooldownUntilMs > now
            ? Math.ceil((providerStates.groq.cooldownUntilMs - now) / 1000)
            : 0,
        liveConnectionVerified: groqLiveVerified,
      },
      gemini: {
        ...providerStates.gemini,
        inCooldown: providerStates.gemini.cooldownUntilMs > now,
        cooldownSecondsRemaining:
          providerStates.gemini.cooldownUntilMs > now
            ? Math.ceil((providerStates.gemini.cooldownUntilMs - now) / 1000)
            : 0,
        liveConnectionVerified: geminiLiveVerified,
      },
      cohere: {
        ...providerStates.cohere,
        inCooldown: false,
        cooldownSecondsRemaining: 0,
        liveConnectionVerified: false,
      },
      huggingface: {
        ...providerStates.huggingface,
        inCooldown: false,
        cooldownSecondsRemaining: 0,
        liveConnectionVerified: false,
      },
    },
  };
}
