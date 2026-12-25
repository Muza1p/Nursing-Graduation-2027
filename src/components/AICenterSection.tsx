import {loadHistoricalImport} from '../services/rosterClient';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bot,
  Sparkles,
  ShieldCheck,
  Wallet,
  FileSpreadsheet,
  Megaphone,
  BarChart3,
  UserCheck,
  Send,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
  Lock,
  CheckCircle2,
  Download,
  Cpu,
  Play,
  Sliders,
  MessageSquare,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AIAssistantId,
  AIProviderId,
  AICenterServerStatusResponse,
  AIChatMessageItem,
  AIParsedStudentPreviewRow,
  computeAnonymizedSystemAggregates,
  fetchAICenterServerStatus,
  sendAICenterChatRequest,
  parseStudentsWithAICenterPreview,
  draftAnnouncementWithAICenter,
} from '../services/aiCenterClient';
import {
  exportCompleteStudentProfilesExcelXLS,
  exportCompleteStudentProfilesCSV,
  exportFinancialActivityReportExcelXLS,
  parseSmartBulkStudentsText,
  INITIAL_6_BULK_IMPORT_TEXT,
} from '../services/studentManagement';
import { formatIQD } from '../services/storage';
import {
  BulkImportRowDecision,
  AnnouncementAudienceType,
} from '../types';

function downloadBlobFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface AssistantMetadata {
  id: AIAssistantId;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  allowedForSupervisor: boolean;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  quickPromptsAr: string[];
}

const ASSISTANTS_CATALOG: AssistantMetadata[] = [
  {
    id: 'admin_general',
    titleAr: 'المساعد الإداري العام',
    subtitleAr:
      'إجابات فورية عن الطلاب، الدفعات، الإعلانات، ومهام المشرفين باللهجة العراقية',
    badgeAr: 'Assistant A',
    allowedForSupervisor: false,
    icon: Bot,
    accentColor:
      'from-[#35D6C5]/20 to-teal-500/10 border-[#35D6C5]/40 text-[#35D6C5]',
    quickPromptsAr: [
      'كم عدد الطلاب؟',
      'كم طالب مكمل دفع؟',
      'شنو آخر الإعلانات؟',
      'شنو العمليات الجديدة اليوم؟',
      'شنو المهام المفتوحة للمشرفين؟',
    ],
  },
  {
    id: 'smart_financial',
    titleAr: 'المساعد المالي الذكي',
    subtitleAr:
      'تحليل المبالغ المستلمة والمتبقية ومقارنة حفلة السكراب بالتخرج الرسمي بدقة 100%',
    badgeAr: 'Assistant B',
    allowedForSupervisor: false,
    icon: Wallet,
    accentColor:
      'from-emerald-500/20 to-teal-500/10 border-emerald-500/40 text-emerald-300',
    quickPromptsAr: [
      'حلل الوضع المالي الكلي للدفعة بدقة',
      'قارن بين مقبوضات حفلة السكراب وحفلة التخرج الرسمي',
      'شكد المجموع المستلم اليوم وهذا الأسبوع وهذا الشهر؟',
      'هل توجد أي فروقات محاسبية بين المطلوب والمدفوع والمتبقي؟',
      'شكد نسبة الإنجاز المالي وكم طالب دفعهم جزئي أو لم يدفع؟',
    ],
  },
  {
    id: 'student_import',
    titleAr: 'مساعد استيراد قوائم الطلاب',
    subtitleAr:
      'تحليل قوائم الأسماء والمبالغ النصية إلى جدول معاينة منظم قبل الاعتماد اليدوي',
    badgeAr: 'Assistant C',
    allowedForSupervisor: false,
    icon: FileSpreadsheet,
    accentColor:
      'from-amber-500/20 to-orange-500/10 border-amber-500/40 text-amber-300',
    quickPromptsAr: [
      'شلون أرتب قائمة الطلاب قبل لصقها بالاستيراد الذكي؟',
      'شنو الصيغ المدعومة لكتابة اسم الطالب والمبلغ والملاحظات؟',
      'شلون يتعامل النظام ويه الأسماء المكررة أثناء المعاينة؟',
    ],
  },
  {
    id: 'announcement_writer',
    titleAr: 'كاتب الإعلانات الذكي',
    subtitleAr:
      'صياغة مسودات إعلانات احترافية (عامة / للطلاب / للمشرفين) مع المراجعة قبل النشر',
    badgeAr: 'Assistant D',
    allowedForSupervisor: true,
    icon: Megaphone,
    accentColor:
      'from-indigo-500/20 to-purple-500/10 border-indigo-400/40 text-indigo-300',
    quickPromptsAr: [
      'اكتب مسودة إعلان للطلاب لتذكيرهم بموعد تسديد القسط المتبقي لحفلة السكراب',
      'اكتب إعلان للمشرفين بخصوص تدقيق وصولات الدفع وتحديث القوائم اليوم',
      'اكتب إعلان عام ترحيبي بدفعة التمريض 2027 وموعد حفلة السكراب',
    ],
  },
  {
    id: 'reporting_assistant',
    titleAr: 'مساعد التقارير والإحصائيات',
    subtitleAr:
      'توليد تقارير يومية وأسبوعية وشهرية وملخصات نشاط المشرفين مع تصدير Excel',
    badgeAr: 'Assistant E',
    allowedForSupervisor: false,
    icon: BarChart3,
    accentColor:
      'from-cyan-500/20 to-blue-500/10 border-cyan-400/40 text-cyan-300',
    quickPromptsAr: [
      'اعطني التقرير اليومي الشامل للدفعة والمقبوضات',
      'اعطني التقرير الأسبوعي والشهري للمدفوعات والطلاب الجدد',
      'لخص نشاط المشرفين والمهام المعلقة حالياً',
      'اعطني جدول مقارنة مالي بين حفلة السكراب وحفلة التخرج الرسمي',
    ],
  },
  {
    id: 'supervisor_assistant',
    titleAr: 'مساعد المشرفين المعتمدين',
    subtitleAr:
      'شرح مهام المشرف وصلاحياته والإعلانات الإدارية الخاصة بالمشرفين دون كشف بيانات الأدمن',
    badgeAr: 'Assistant F',
    allowedForSupervisor: true,
    icon: UserCheck,
    accentColor:
      'from-[#D7B875]/20 to-amber-500/10 border-[#D7B875]/40 text-[#D7B875]',
    quickPromptsAr: [
      'شنو الصلاحيات والمهام المسندة إلي كمشرف حالياً؟',
      'شنو آخر الإعلانات والتعليمات الخاصة بالمشرفين؟',
      'شنو المهام المفتوحة اليوم اللي تحتاج متابعة من فريق الإشراف؟',
      'شلون أضيف دفعة لطالب أو أحدث ملفه بشكل صحيح؟',
    ],
  },
];

const AI_CHAT_STORAGE_KEY = 'nursing2027_ai_center_conversations_v1';

export const AICenterSection: React.FC = () => {
  const {
    currentUser,
    firebaseUser,
    isAdmin,
    isSuperAdmin,
    isModerator,
    myPermissions,
    scrubStudents,
    studentPayments,
    announcements,
    auditLogs,
    supervisors,
    moderatorRequests,
    financialLinkRequests,
    pendingRegistrationRequests,
    telegramSubscriptions,
    eventConfig,
    executeBulkStudentImport,
    saveThreeTierAnnouncement,
  } = useApp();

  const effectiveUserRole = useMemo(() => {
    if (isSuperAdmin || isAdmin) return 'super_admin';
    if (isModerator) return 'supervisor';
    return 'student';
  }, [isSuperAdmin, isAdmin, isModerator]);

  const effectiveUserId = useMemo(() => {
    return (
      firebaseUser?.uid ||
      currentUser?.id ||
      currentUser?.email ||
      'admin-session-user'
    );
  }, [firebaseUser, currentUser]);

  const availableAssistants = useMemo(() => {
    if (effectiveUserRole === 'super_admin') {
      return ASSISTANTS_CATALOG;
    }
    if (effectiveUserRole === 'supervisor') {
      return ASSISTANTS_CATALOG.filter((a) => a.allowedForSupervisor);
    }
    return [];
  }, [effectiveUserRole]);

  const [selectedAssistantId, setSelectedAssistantId] = useState<AIAssistantId>(
    () =>
      effectiveUserRole === 'super_admin'
        ? 'admin_general'
        : 'supervisor_assistant'
  );

  useEffect(() => {
    if (
      availableAssistants.length > 0 &&
      !availableAssistants.some((a) => a.id === selectedAssistantId)
    ) {
      setSelectedAssistantId(availableAssistants[0].id);
    }
  }, [availableAssistants, selectedAssistantId]);

  const activeAssistant = useMemo(
    () =>
      ASSISTANTS_CATALOG.find((a) => a.id === selectedAssistantId) ||
      ASSISTANTS_CATALOG[0],
    [selectedAssistantId]
  );

  const [serverStatus, setServerStatus] =
    useState<AICenterServerStatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(false);
  const [preferredProvider, setPreferredProvider] = useState<
    AIProviderId | 'auto'
  >('auto');

  const [conversationsByAssistant, setConversationsByAssistant] = useState<
    Record<AIAssistantId, AIChatMessageItem[]>
  >(() => {
    try {
      const saved = localStorage.getItem(AI_CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {
      admin_general: [],
      smart_financial: [],
      student_import: [],
      announcement_writer: [],
      reporting_assistant: [],
      supervisor_assistant: [],
    };
  });

  const [chatInput, setChatInput] = useState<string>('');
  const [isSendingChat, setIsSendingChat] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Assistant C — Student Import Preview Workspace State
  const [importRawText, setImportRawText] = useState<string>(
    INITIAL_6_BULK_IMPORT_TEXT
  );
  const [importDefaultFee, setImportDefaultFee] = useState<number>(
    eventConfig.scrubFeeIQD || 35000
  );
  const [importPreviewRows, setImportPreviewRows] = useState<
    Array<
      AIParsedStudentPreviewRow & {
        decision: BulkImportRowDecision;
        matchedExistingId?: string;
      }
    >
  >([]);
  const [importUnrecognizedLines, setImportUnrecognizedLines] = useState<
    Array<{ lineNumber: number; rawLine: string; reason: string }>
  >([]);
  const [isParsingImport, setIsParsingImport] = useState<boolean>(false);
  const [isExecutingImport, setIsExecutingImport] = useState<boolean>(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Assistant D — Announcement Drafter Workspace State
  const [draftTitleInput, setDraftTitleInput] = useState<string>(
    'تذكير بموعد تسديد القسط المتبقي لحفلة السكراب'
  );
  const [draftTone, setDraftTone] = useState<
    'formal' | 'friendly' | 'urgent' | 'celebratory'
  >('friendly');
  const [draftLength, setDraftLength] = useState<
    'short' | 'medium' | 'detailed'
  >('medium');
  const [draftAudience, setDraftAudience] =
    useState<AnnouncementAudienceType>('students');
  const [draftMainMessage, setDraftMainMessage] = useState<string>(
    'نرجو من جميع زملائنا طلاب دفعة التمريض 2027 إكمال تسديد المبلغ المتبقي لحفلة السكراب قبل نهاية الأسبوع لضمان تثبيت الحجز النهائي.'
  );
  const [generatedDraftTitle, setGeneratedDraftTitle] = useState<string>('');
  const [generatedDraftContent, setGeneratedDraftContent] =
    useState<string>('');
  const [sendTelegramOnPublish, setSendTelegramOnPublish] =
    useState<boolean>(true);
  const [isGeneratingDraft, setIsGeneratingDraft] = useState<boolean>(false);
  const [isPublishingDraft, setIsPublishingDraft] = useState<boolean>(false);
  const [draftFeedback, setDraftFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const anonymizedAggregates = useMemo(() => {
    return computeAnonymizedSystemAggregates({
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
      defaultScrubFeeIQD: eventConfig.scrubFeeIQD || 35000,
    });
  }, [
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
    eventConfig.scrubFeeIQD,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(
        AI_CHAT_STORAGE_KEY,
        JSON.stringify(conversationsByAssistant)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [conversationsByAssistant]);

  const loadServerStatus = async (verifyLive: boolean = false) => {
    setIsLoadingStatus(true);
    try {
      const status = await fetchAICenterServerStatus(verifyLive);
      setServerStatus(status);
    } catch (err: any) {
      setChatError(
        err?.message || 'تعذر التحقق من حالة خادم الذكاء الاصطناعي.'
      );
    } finally {
      setIsLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadServerStatus(false);
  }, []);

  const currentMessages = useMemo(
    () => conversationsByAssistant[selectedAssistantId] || [],
    [conversationsByAssistant, selectedAssistantId]
  );

  const appendMessage = (
    assistantId: AIAssistantId,
    msg: AIChatMessageItem
  ) => {
    setConversationsByAssistant((prev) => ({
      ...prev,
      [assistantId]: [...(prev[assistantId] || []), msg],
    }));
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = (customPrompt ?? chatInput).trim();
    if (!textToSend || isSendingChat) return;

    setChatError(null);
    if (!customPrompt) {
      setChatInput('');
    }

    const userMsg: AIChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString(),
      assistantId: selectedAssistantId,
    };

    appendMessage(selectedAssistantId, userMsg);
    setIsSendingChat(true);

    try {
      const historyForBackend = (
        conversationsByAssistant[selectedAssistantId] || []
      )
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const res = await sendAICenterChatRequest({
        userId: effectiveUserId,
        userRole: effectiveUserRole,
        assistantId: selectedAssistantId,
        message: textToSend,
        preferredProvider,
        conversationHistory: historyForBackend,
        anonymizedContext: anonymizedAggregates,
      });

      const assistantMsg: AIChatMessageItem = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: res.replyText,
        timestamp: new Date().toISOString(),
        assistantId: selectedAssistantId,
        providerUsed: res.providerUsed,
        modelUsed: res.modelUsed,
        fallbackUsed: res.fallbackUsed,
        deterministicVerifiedSummary: res.deterministicVerifiedSummary,
      };

      appendMessage(selectedAssistantId, assistantMsg);

      if (res.usage && serverStatus) {
        setServerStatus({
          ...serverStatus,
          usage: {
            ...serverStatus.usage,
            globalDailyRequestsUsed: res.usage.globalDailyRequestsUsed,
            globalDailyLimit: res.usage.globalDailyLimit,
            remainingDailyQuota: res.usage.remainingDailyQuota,
          },
        });
      }

      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err: any) {
      setChatError(
        err?.message || 'تعذر الحصول على رد من المساعد الذكي حالياً.'
      );
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleClearConversation = () => {
    setConversationsByAssistant((prev) => ({
      ...prev,
      [selectedAssistantId]: [],
    }));
    setChatError(null);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(id);
      setTimeout(() => setCopiedMessageId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  // Assistant C: Parse Student List for Preview Only
  const handlePreviewStudentList = async () => {
    if (!importRawText.trim()) {
      setImportFeedback({
        type: 'error',
        text: 'يرجى لصق قائمة الطلاب في المربع النصي أولاً.',
      });
      return;
    }

    setIsParsingImport(true);
    setImportFeedback(null);

    try {
      const existingNames = scrubStudents.map((s) => s.fullName);
      const res = await parseStudentsWithAICenterPreview({
        userId: effectiveUserId,
        userRole: effectiveUserRole,
        rawText: importRawText,
        defaultFeeIQD: importDefaultFee,
        existingNamesForDuplicateCheck: existingNames,
      });

      const mappedRows = res.rows.map((r) => {
        const matchedExisting = scrubStudents.find(
          (s) =>
            s.fullName.trim() === r.studentName.trim() ||
            (r.isDuplicateWarning &&
              s.fullName.includes(
                r.studentName.split(' ').slice(0, 2).join(' ')
              ))
        );
        return {
          ...r,
          matchedExistingId: matchedExisting?.id,
          decision: (r.isDuplicateWarning
            ? matchedExisting
              ? 'update_existing'
              : 'skip'
            : 'add_new') as BulkImportRowDecision,
        };
      });

      setImportPreviewRows(mappedRows);
      setImportUnrecognizedLines(res.unrecognizedLines);
      setImportFeedback({
        type: 'info',
        text: `${res.messageArabic} — تم استخراج (${res.rows.length}) طالب للمعاينة. راجع الجدول بالأسفل واضغط «تأكيد واعتماد حفظ الطلاب» لإضافتهم فعلياً.`,
      });
    } catch (err: any) {
      setImportFeedback({
        type: 'error',
        text: err?.message || 'تعذر تحليل القائمة للمعاينة.',
      });
    } finally {
      setIsParsingImport(false);
    }
  };

  // Assistant C: Explicit Admin Confirmation to save parsed students
  const handleConfirmStudentImport = async () => {
    const actionableRows = importPreviewRows.filter(
      (r) => r.decision !== 'skip'
    );
    if (actionableRows.length === 0) {
      setImportFeedback({
        type: 'error',
        text: 'لا توجد صفوف محددة للإضافة أو التحديث (جميع الصفوف محددة كـ تخطي).',
      });
      return;
    }

    setIsExecutingImport(true);
    setImportFeedback(null);

    try {
      // Build full BulkStudentParsedRow objects using the deterministic parser + admin's chosen decisions
      const parsedFromEngine = parseSmartBulkStudentsText({
        rawText: importRawText,
        existingStudents: scrubStudents,
        defaultTotalFeeIQD: importDefaultFee,
      });

      const rowsWithAdminDecisions = parsedFromEngine.rows.map((engineRow, idx) => {
        const previewOverride = importPreviewRows[idx];
        if (!previewOverride) return engineRow;
        return {
          ...engineRow,
          extractedName: previewOverride.studentName,
          paidAmountIQD: previewOverride.paidAmountIQD,
          totalFeeIQD: previewOverride.totalFeeIQD,
          remainingAmountIQD: previewOverride.remainingAmountIQD,
          extractedNotes: previewOverride.notes,
          adminDecision: previewOverride.decision,
          selectedTargetStudentId:
            previewOverride.matchedExistingId ||
            engineRow.selectedTargetStudentId,
        };
      });

      const result = await executeBulkStudentImport(rowsWithAdminDecisions);
      setImportFeedback({
        type: result.success ? 'success' : 'error',
        text: result.message,
      });
      if (result.success) {
        setImportPreviewRows([]);
      }
    } catch (err: any) {
      setImportFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء حفظ الطلاب في قاعدة البيانات.',
      });
    } finally {
      setIsExecutingImport(false);
    }
  };

  // Assistant D: Generate Announcement Draft
  const handleGenerateAnnouncementDraft = async () => {
    if (!draftMainMessage.trim()) {
      setDraftFeedback({
        type: 'error',
        text: 'يرجى كتابة الفكرة أو الرسالة الأساسية للإعلان أولاً.',
      });
      return;
    }

    setIsGeneratingDraft(true);
    setDraftFeedback(null);

    try {
      const res = await draftAnnouncementWithAICenter({
        userId: effectiveUserId,
        userRole: effectiveUserRole,
        title: draftTitleInput,
        tone: draftTone,
        length: draftLength,
        audience: draftAudience === 'general' || draftAudience === 'students' ? draftAudience : 'supervisors',
        mainMessage: draftMainMessage,
        preferredProvider,
        anonymizedContext: anonymizedAggregates,
      });

      setGeneratedDraftTitle(res.draft.title);
      setGeneratedDraftContent(res.draft.content);
      setDraftFeedback({
        type: 'info',
        text: `تم توليد مسودة الإعلان بنجاح عبر (${res.providerUsed}). يمكنك الآن تعديل النص بحرية ثم الضغط على زر «اعتماد ونشر الإعلان رسمياً».`,
      });
    } catch (err: any) {
      setDraftFeedback({
        type: 'error',
        text: err?.message || 'تعذر توليد مسودة الإعلان.',
      });
    } finally {
      setIsGeneratingDraft(false);
    }
  };

  // Assistant D: Explicit Human Confirmation to publish announcement
  const handleConfirmPublishAnnouncement = async () => {
    if (!generatedDraftTitle.trim() || !generatedDraftContent.trim()) {
      setDraftFeedback({
        type: 'error',
        text: 'يرجى التأكد من وجود عنوان ونص للإعلان قبل الاعتماد والنشر.',
      });
      return;
    }

    setIsPublishingDraft(true);
    setDraftFeedback(null);

    try {
      const res = await saveThreeTierAnnouncement({
        title: generatedDraftTitle.trim(),
        content: generatedDraftContent.trim(),
        audienceType: draftAudience,
        status: 'published',
        isImportant: draftTone === 'urgent',
        sendTelegramNow: sendTelegramOnPublish,
      });

      setDraftFeedback({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } catch (err: any) {
      setDraftFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء نشر الإعلان.',
      });
    } finally {
      setIsPublishingDraft(false);
    }
  };

  if (
    effectiveUserRole !== 'super_admin' &&
    effectiveUserRole !== 'supervisor'
  ) {
    return (
      <div
        dir="rtl"
        className="rounded-3xl bg-[#101827] border border-red-500/30 p-8 text-center space-y-3"
      >
        <Lock className="w-10 h-10 text-red-400 mx-auto" />
        <h3 className="text-lg font-black text-white">
          غير مصرح لك بالدخول إلى مركز الذكاء الاصطناعي الإداري
        </h3>
        <p className="text-xs text-[#929BAA] max-w-md mx-auto">
          هذا القسم مخصص للأدمن الرئيسي والمشرفين المعتمدين فقط وفق نظام الصلاحيات (RBAC).
        </p>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-6">
      {/* TOP HEADER & PROVIDER ARCHITECTURE STATUS BAR */}
      <div className="rounded-3xl bg-gradient-to-br from-[#101827] via-[#131F33] to-[#0D1522] border border-[#35D6C5]/40 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#35D6C5]/15 border border-[#35D6C5]/40 text-[#35D6C5] text-[11px] font-black">
                <Sparkles className="w-3.5 h-3.5" />
                <span>مركز الذكاء الاصطناعي المتكامل (6 مساعدين متخصصين)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>مجاني 100% (AI_FREE_ONLY=true) — بدون أي فوترة مدفوعة</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                <span>حماية الخصوصية: لا يتم إرسال أسماء أو أرقام الطلاب لأي طرف خارجي</span>
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <Bot className="w-7 h-7 text-[#35D6C5]" />
              <span>مركز الذكاء الاصطناعي — دفعة التمريض 2027</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#929BAA] max-w-4xl leading-relaxed">
              منظومة ذكاء اصطناعي مستقلة عن المزودات تعمل عبر الخادم الآمن (Groq API كمزود أساسي مجاني + Google Gemini كمزود ثانوي مجاني اختياري + محرك حتمي داخلي) لخدمة الإدارة والمحاسبة واستيراد الطلاب وصياغة الإعلانات والتقارير باللهجة العراقية والعربية الفصحى.
            </p>
          </div>

          {/* Manual Provider Switcher & Verify Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="bg-[#0A0D12]/90 border border-white/10 rounded-2xl px-3.5 py-2 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#35D6C5] shrink-0" />
              <div className="text-right">
                <label className="block text-[10px] text-[#929BAA] font-bold">
                  اختيار المزود المجاني يدوياً
                </label>
                <select
                  value={preferredProvider}
                  onChange={(e) =>
                    setPreferredProvider(
                      e.target.value as AIProviderId | 'auto'
                    )
                  }
                  className="bg-transparent text-xs font-black text-white focus:outline-none cursor-pointer"
                >
                  <option value="auto" className="bg-[#101827] text-white">
                    تلقائي ذكي (Groq الأساسي ← Gemini الاحتياطي)
                  </option>
                  <option value="groq" className="bg-[#101827] text-white">
                    Groq API فقط (Llama 3.3 70B — مجاني)
                  </option>
                  <option value="gemini" className="bg-[#101827] text-white">
                    Google Gemini API فقط (الحصة المجانية)
                  </option>
                </select>
              </div>
            </div>

            <button
              onClick={() => loadServerStatus(true)}
              disabled={isLoadingStatus}
              className="px-4 py-2.5 rounded-2xl bg-[#142638] hover:bg-[#1c344d] border border-[#35D6C5]/30 text-xs font-extrabold text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#35D6C5] ${
                  isLoadingStatus ? 'animate-spin' : ''
                }`}
              />
              <span>
                {isLoadingStatus ? 'جاري فحص المزودات...' : 'فحص اتصال المزودات'}
              </span>
            </button>
          </div>
        </div>

        {/* Provider Cards & Daily Free Quota Status */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-3.5 rounded-2xl bg-[#0A0D12]/80 border border-white/10 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-[#35D6C5]" />
                <span className="text-xs font-black text-white">
                  المزود الأساسي: Groq API
                </span>
              </div>
              <p className="text-[11px] text-[#929BAA]">
                {serverStatus?.config?.providers?.groq?.model ||
                  'llama-3.3-70b-versatile'}
              </p>
              {serverStatus?.connectivity?.groq && (
                <p className="text-[10px] text-emerald-300 font-bold">
                  {serverStatus.connectivity.groq.statusMessage}
                </p>
              )}
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                serverStatus?.config?.providers?.groq?.configured
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {serverStatus?.config?.providers?.groq?.configured
                ? 'مُهيأ ونشط'
                : 'وضع الحتمية الذكي'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0A0D12]/80 border border-white/10 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-black text-white">
                  المزود الثانوي: Gemini API
                </span>
              </div>
              <p className="text-[11px] text-[#929BAA]">
                {serverStatus?.config?.providers?.gemini?.model ||
                  'gemini-3-flash-preview'}
              </p>
              {serverStatus?.connectivity?.gemini && (
                <p className="text-[10px] text-indigo-300 font-bold">
                  {serverStatus.connectivity.gemini.statusMessage}
                </p>
              )}
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                serverStatus?.config?.providers?.gemini?.configured
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                  : 'bg-white/10 text-[#929BAA]'
              }`}
            >
              {serverStatus?.config?.providers?.gemini?.configured
                ? 'احتياطي مجاني جاهز'
                : 'غير مضاف (اختياري)'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0A0D12]/80 border border-white/10 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[#929BAA]" />
                <span className="text-xs font-black text-white">
                  Cohere & Hugging Face
                </span>
              </div>
              <p className="text-[11px] text-[#929BAA]">
                محولات مستقبلية معطلة افتراضياً
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[#929BAA] text-[10px] font-bold shrink-0">
              معطل افتراضياً
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0A0D12]/80 border border-[#35D6C5]/30 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white">
                الحصة اليومية المجانية
              </span>
              <span className="text-xs font-black text-[#35D6C5]">
                {serverStatus?.usage?.globalDailyRequestsUsed ?? 0} /{' '}
                {serverStatus?.usage?.globalDailyLimit ?? 250} طلب
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#35D6C5] to-emerald-400 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    ((serverStatus?.usage?.globalDailyRequestsUsed ?? 0) /
                      (serverStatus?.usage?.globalDailyLimit || 250)) *
                      100
                  )}%`,
                }}
              />
            </div>
            <p className="text-[10px] text-[#929BAA]">
              المتبقي اليوم: {serverStatus?.usage?.remainingDailyQuota ?? 250}{' '}
              طلب (حماية تلقائية من الاستنزاف)
            </p>
          </div>
        </div>
      </div>

      {/* SIX SPECIALIZED ASSISTANTS SELECTOR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#35D6C5]" />
            <span>
              اختر المساعد الذكي المتخصص ({availableAssistants.length} متاح
              لصلاحيتك):
            </span>
          </h3>
          <span className="text-xs text-[#929BAA]">
            الصلاحية الحالية:{' '}
            <strong className="text-[#35D6C5]">
              {effectiveUserRole === 'super_admin'
                ? 'أدمن كامل الصلاحيات'
                : 'مشرف معتمد'}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {availableAssistants.map((assistant) => {
            const IconComp = assistant.icon;
            const isSelected = assistant.id === selectedAssistantId;
            return (
              <button
                key={assistant.id}
                onClick={() => {
                  setSelectedAssistantId(assistant.id);
                  setChatError(null);
                }}
                className={`text-right p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? `bg-gradient-to-br ${assistant.accentColor} shadow-lg scale-[1.01]`
                    : 'bg-[#101827]/90 border-white/10 hover:border-white/25 text-[#E8EEF2]'
                }`}
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-black/30 text-current'
                          : 'bg-[#142638] text-[#35D6C5]'
                      }`}
                    >
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider opacity-75 block">
                        {assistant.badgeAr}
                      </span>
                      <h4 className="text-sm font-black text-white">
                        {assistant.titleAr}
                      </h4>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="px-2 py-0.5 rounded-md bg-[#35D6C5] text-[#10151C] text-[10px] font-black">
                      نشط الآن
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#929BAA] leading-relaxed">
                  {assistant.subtitleAr}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* SPECIALIZED INTERACTIVE WORKSPACE FOR ASSISTANT C: STUDENT IMPORT PREVIEW */}
      {selectedAssistantId === 'student_import' &&
        effectiveUserRole === 'super_admin' && (
          <div className="rounded-3xl bg-[#101827] border border-amber-500/40 p-6 space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 text-[11px] font-black">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>
                    Assistant C — أداة تحليل ومعاينة قوائم الطلاب (تأكيد يدوي
                    إلزامي)
                  </span>
                </div>
                <h3 className="text-lg font-black text-white">
                  تحليل قوائم الطلاب النصية إلى جدول معاينة منظم
                </h3>
                <p className="text-xs text-[#929BAA]">
                  الصق قائمة الطلاب (مثال:{' '}
                  <code className="text-amber-300">الاسم الثلاثي - 35000</code>
                  أو{' '}
                  <code className="text-amber-300">
                    حسن سلام زيدان - 30000 - بدون كروة
                  </code>
                  ). يقوم المساعد بتحليلها للمعاينة فقط، ولن يتم إدخال أو تعديل
                  أي سجل في قاعدة البيانات إلا بعد ضغطك على زر الاعتماد اليدوي.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={async() => {try{setImportRawText((await loadHistoricalImport()).initial)}catch{alert('فتح البيانات القديمة متاح للمدير عند الاتصال بالخادم.')}}}
                  className="px-3 py-2 rounded-xl bg-[#142638] hover:bg-[#1b334b] text-xs font-bold text-[#E8EEF2] cursor-pointer"
                >
                  تحميل نموذج الـ 6 طلاب
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-2">
                <label className="block text-xs font-extrabold text-white">
                  النص الخام لقائمة الطلاب والمدفوعات:
                </label>
                <textarea
                  rows={5}
                  value={importRawText}
                  onChange={(e) => setImportRawText(e.target.value)}
                  placeholder="الاسم الثلاثي - المبلغ - الملاحظة"
                  className="w-full rounded-2xl bg-[#0A0D12] border border-white/15 p-4 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-4 bg-[#0A0D12]/70 p-4 rounded-2xl border border-white/10 flex flex-col justify-between">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#929BAA] mb-1">
                      المبلغ الكلي الافتراضي للطالب (د.ع):
                    </label>
                    <input
                      type="number"
                      value={importDefaultFee}
                      onChange={(e) =>
                        setImportDefaultFee(
                          Math.max(0, Number(e.target.value) || 35000)
                        )
                      }
                      className="w-full rounded-xl bg-[#101827] border border-white/15 px-3 py-2 text-sm font-black text-white"
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 leading-relaxed">
                    <strong>حماية البيانات:</strong> المعاينة تتم عبر الخادم دون
                    حفظ تلقائي. يتم فحص الأسماء المكررة ومطابقتها مع الـ (
                    {scrubStudents.length}) طالب المسجلين حالياً.
                  </div>
                </div>

                <button
                  onClick={handlePreviewStudentList}
                  disabled={isParsingImport}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {isParsingImport
                      ? 'جاري تحليل القائمة للمعاينة...'
                      : 'تحليل القائمة للمعاينة فقط (بدون حفظ)'}
                  </span>
                </button>
              </div>
            </div>

            {importFeedback && (
              <div
                className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between ${
                  importFeedback.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : importFeedback.type === 'error'
                    ? 'bg-red-500/15 border-red-500/30 text-red-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                }`}
              >
                <span>{importFeedback.text}</span>
                <button
                  onClick={() => setImportFeedback(null)}
                  className="text-white/60 hover:text-white"
                >
                  ✕
                </button>
              </div>
            )}

            {importPreviewRows.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="overflow-x-auto rounded-2xl border border-white/10">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#142638] text-[#E8EEF2] font-black">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">اسم الطالب</th>
                        <th className="p-3">المدفوع</th>
                        <th className="p-3">المتبقي</th>
                        <th className="p-3">الحالة</th>
                        <th className="p-3">الملاحظات</th>
                        <th className="p-3">فحص التكرار</th>
                        <th className="p-3">الإجراء عند الاعتماد</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 bg-[#0A0D12]/80">
                      {importPreviewRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-white/5">
                          <td className="p-3 font-mono text-[#929BAA]">
                            {row.lineNumber}
                          </td>
                          <td className="p-3 font-black text-white">
                            {row.studentName}
                          </td>
                          <td className="p-3 font-bold text-emerald-400">
                            {formatIQD(row.paidAmountIQD)}
                          </td>
                          <td className="p-3 font-bold text-amber-300">
                            {formatIQD(row.remainingAmountIQD)}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                row.paymentStatus === 'مكتمل'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : row.paymentStatus === 'جزئي'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {row.paymentStatus}
                            </span>
                          </td>
                          <td className="p-3 text-[#929BAA]">
                            {row.notes || '—'}
                          </td>
                          <td className="p-3">
                            {row.isDuplicateWarning ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                <span>
                                  {row.duplicateReason || 'موجود مسبقاً'}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>اسم جديد</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <select
                              value={row.decision}
                              onChange={(e) => {
                                const val =
                                  e.target.value as BulkImportRowDecision;
                                setImportPreviewRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, decision: val }
                                      : item
                                  )
                                );
                              }}
                              className="rounded-lg bg-[#101827] border border-white/15 px-2.5 py-1 text-xs font-bold text-white"
                            >
                              <option value="add_new">إضافة كطالب جديد</option>
                              {row.matchedExistingId && (
                                <option value="update_existing">
                                  تحديث السجل الموجود
                                </option>
                              )}
                              <option value="skip">تخطي (عدم الحفظ)</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#142638]/60 p-4 rounded-2xl border border-emerald-500/30">
                  <div className="text-xs text-[#E8EEF2] space-y-0.5">
                    <p className="font-black text-white">
                      خطوة التأكيد الإلزامية للأدمن:
                    </p>
                    <p className="text-[#929BAA]">
                      لن يقوم الذكاء الاصطناعي بحفظ أي طالب تلقائياً. بالضغط على
                      الزر المقابل سيتم تنفيذ قراراتك المختارة في الجدول أعلاه
                      وتوثيقها في سجل التدقيق.
                    </p>
                  </div>
                  <button
                    onClick={handleConfirmStudentImport}
                    disabled={isExecutingImport}
                    className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs sm:text-sm flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isExecutingImport
                        ? 'جاري الحفظ والاعتماد...'
                        : 'تأكيد واعتماد حفظ الطلاب في قاعدة البيانات الآن'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {importUnrecognizedLines.length > 0 && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
                <p className="text-xs font-black text-red-300">
                  أسطر غير مفهومة تم فصلها ({importUnrecognizedLines.length}):
                </p>
                <ul className="text-xs text-red-200 space-y-1 font-mono">
                  {importUnrecognizedLines.map((err, i) => (
                    <li key={i}>
                      سطر #{err.lineNumber}: {err.rawLine} — ({err.reason})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

      {/* SPECIALIZED INTERACTIVE WORKSPACE FOR ASSISTANT D: ANNOUNCEMENT WRITER */}
      {selectedAssistantId === 'announcement_writer' && (
        <div className="rounded-3xl bg-[#101827] border border-indigo-400/40 p-6 space-y-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 text-[11px] font-black">
                <Megaphone className="w-3.5 h-3.5" />
                <span>
                  Assistant D — مولد مسودات الإعلانات الذكي (مع تأكيد النشر
                  اليدوي)
                </span>
              </div>
              <h3 className="text-lg font-black text-white">
                توليد مسودة إعلان احترافية ومراجعتها قبل النشر وإرسال Telegram
              </h3>
              <p className="text-xs text-[#929BAA]">
                حدد العنوان ونبرة الخطاب والفئة المستهدفة، وسيقوم المساعد بصياغة
                مسودة كاملة قابلة للتعديل اليدوي. لا يتم نشر الإعلان أو إرساله
                عبر تيليجرام إلا بعد ضغطك على زر الاعتماد.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-white mb-1">
                  عنوان الإعلان المقترح:
                </label>
                <input
                  type="text"
                  value={draftTitleInput}
                  onChange={(e) => setDraftTitleInput(e.target.value)}
                  className="w-full rounded-xl bg-[#0A0D12] border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white"
                  placeholder="مثال: موعد تسديد القسط الثاني لحفلة السكراب"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#929BAA] mb-1">
                    الفئة المستهدفة:
                  </label>
                  <select
                    value={draftAudience}
                    onChange={(e) =>
                      setDraftAudience(
                        e.target.value as AnnouncementAudienceType
                      )
                    }
                    className="w-full rounded-xl bg-[#0A0D12] border border-white/15 px-2.5 py-2 text-xs font-bold text-white"
                  >
                    <option value="general">إعلان عام للجميع</option>
                    <option value="students">خاص بالطلاب فقط</option>
                    <option value="supervisors">خاص بالمشرفين فقط</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#929BAA] mb-1">
                    نبرة الخطاب:
                  </label>
                  <select
                    value={draftTone}
                    onChange={(e) => setDraftTone(e.target.value as any)}
                    className="w-full rounded-xl bg-[#0A0D12] border border-white/15 px-2.5 py-2 text-xs font-bold text-white"
                  >
                    <option value="friendly">ودية وتشجيعية</option>
                    <option value="formal">رسمية ومنظمة</option>
                    <option value="urgent">عاجلة ومهمة</option>
                    <option value="celebratory">احتفالية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#929BAA] mb-1">
                    طول الإعلان:
                  </label>
                  <select
                    value={draftLength}
                    onChange={(e) => setDraftLength(e.target.value as any)}
                    className="w-full rounded-xl bg-[#0A0D12] border border-white/15 px-2.5 py-2 text-xs font-bold text-white"
                  >
                    <option value="short">مختصر ومباشر</option>
                    <option value="medium">متوسط ومتوازن</option>
                    <option value="detailed">مفصل وشامل</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-1">
                  الفكرة أو الرسالة الأساسية للإعلان:
                </label>
                <textarea
                  rows={3}
                  value={draftMainMessage}
                  onChange={(e) => setDraftMainMessage(e.target.value)}
                  className="w-full rounded-xl bg-[#0A0D12] border border-white/15 p-3 text-xs sm:text-sm text-white"
                  placeholder="اكتب النقاط الأساسية التي تريد تضمينها في الإعلان..."
                />
              </div>

              <button
                onClick={handleGenerateAnnouncementDraft}
                disabled={isGeneratingDraft}
                className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isGeneratingDraft
                    ? 'جاري صياغة المسودة بالذكاء الاصطناعي...'
                    : 'توليد مسودة الإعلان للمعاينة والتعديل'}
                </span>
              </button>
            </div>

            <div className="bg-[#0A0D12]/80 border border-white/10 rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-indigo-300">
                    معاينة وتعديل المسودة قبل النشر الرسمي:
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-[#929BAA]">
                    قابلة للتعديل اليدوي
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] text-[#929BAA] mb-1">
                    عنوان الإعلان النهائي:
                  </label>
                  <input
                    type="text"
                    value={generatedDraftTitle}
                    onChange={(e) => setGeneratedDraftTitle(e.target.value)}
                    placeholder="سيظهر عنوان المسودة هنا بعد التوليد..."
                    className="w-full rounded-xl bg-[#101827] border border-white/15 px-3 py-2 text-xs sm:text-sm font-bold text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#929BAA] mb-1">
                    نص الإعلان النهائي:
                  </label>
                  <textarea
                    rows={5}
                    value={generatedDraftContent}
                    onChange={(e) => setGeneratedDraftContent(e.target.value)}
                    placeholder="سيظهر نص المسودة هنا لتتمكن من مراجعته وتعديله قبل الاعتماد..."
                    className="w-full rounded-xl bg-[#101827] border border-white/15 p-3 text-xs sm:text-sm text-white leading-relaxed"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[#E8EEF2] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={sendTelegramOnPublish}
                    onChange={(e) => setSendTelegramOnPublish(e.target.checked)}
                    className="rounded border-white/20"
                  />
                  <span>
                    إرسال إشعار فوري عبر بوت Telegram للفئة المستهدفة فور
                    الاعتماد
                  </span>
                </label>
              </div>

              <button
                onClick={handleConfirmPublishAnnouncement}
                disabled={
                  isPublishingDraft ||
                  !generatedDraftTitle.trim() ||
                  !generatedDraftContent.trim()
                }
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isPublishingDraft
                    ? 'جاري نشر الإعلان وإرسال الإشعارات...'
                    : 'اعتماد ونشر الإعلان رسمياً الآن'}
                </span>
              </button>
            </div>
          </div>

          {draftFeedback && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-bold ${
                draftFeedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : draftFeedback.type === 'error'
                  ? 'bg-red-500/15 border-red-500/30 text-red-300'
                  : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-200'
              }`}
            >
              {draftFeedback.text}
            </div>
          )}
        </div>
      )}

      {/* SPECIALIZED EXPORT BAR FOR ASSISTANT B (FINANCIAL) & ASSISTANT E (REPORTING) */}
      {(selectedAssistantId === 'smart_financial' ||
        selectedAssistantId === 'reporting_assistant') &&
        effectiveUserRole === 'super_admin' && (
          <div className="rounded-3xl bg-[#101827] border border-[#35D6C5]/30 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
            <div className="space-y-1">
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-[#35D6C5]" />
                <span>
                  تصدير التقارير المالية والإدارية المعتمدة (Excel & CSV)
                </span>
              </h4>
              <p className="text-xs text-[#929BAA]">
                جميع الأرقام المحاسبية مستخرجة حتمياً من قاعدة البيانات ومطابقة
                100% لسجلات الطلاب والمدفوعات.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={() => {
                  const xlsContent = exportCompleteStudentProfilesExcelXLS(
                    scrubStudents,
                    studentPayments
                  );
                  downloadBlobFile(
                    xlsContent,
                    `سجل_الطلاب_الشامل_2027_${new Date().toISOString().slice(0, 10)}.xls`,
                    'application/vnd.ms-excel;charset=utf-8'
                  );
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير سجل الطلاب الشامل (Excel .xls)</span>
              </button>

              <button
                onClick={() => {
                  const csvContent = exportCompleteStudentProfilesCSV(
                    scrubStudents,
                    studentPayments
                  );
                  downloadBlobFile(
                    csvContent,
                    `سجل_الطلاب_الشامل_2027_${new Date().toISOString().slice(0, 10)}.csv`,
                    'text/csv;charset=utf-8'
                  );
                }}
                className="px-3.5 py-2 rounded-xl bg-[#142638] hover:bg-[#1c344d] border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير ملف (CSV)</span>
              </button>

              <button
                onClick={() => {
                  const reportXls = exportFinancialActivityReportExcelXLS({
                    periodLabel: 'تقرير مركز الذكاء الاصطناعي الشامل',
                    filteredPayments: studentPayments,
                    filteredAuditLogs: auditLogs,
                  });
                  downloadBlobFile(
                    reportXls,
                    `تقرير_المالية_والنشاط_2027_${new Date().toISOString().slice(0, 10)}.xls`,
                    'application/vnd.ms-excel;charset=utf-8'
                  );
                }}
                className="px-3.5 py-2 rounded-xl bg-[#35D6C5] hover:bg-[#2bc0b0] text-[#10151C] text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>تصدير التقرير المالي والنشاط (Excel)</span>
              </button>
            </div>
          </div>
        )}

      {/* MAIN CONVERSATIONAL AI CHAT INTERFACE */}
      <div className="rounded-3xl bg-[#101827] border border-white/15 overflow-hidden shadow-2xl flex flex-col">
        <div className="bg-[#142638]/90 border-b border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#35D6C5]/15 border border-[#35D6C5]/40 flex items-center justify-center text-[#35D6C5]">
              <activeAssistant.icon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-white">
                  {activeAssistant.titleAr}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-[#35D6C5] text-[10px] font-black">
                  {activeAssistant.badgeAr}
                </span>
              </div>
              <p className="text-xs text-[#929BAA]">
                {activeAssistant.subtitleAr}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleClearConversation}
              disabled={currentMessages.length === 0}
              className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح المحادثة ({currentMessages.length})</span>
            </button>
          </div>
        </div>

        <div className="bg-[#0A0D12]/60 border-b border-white/10 px-4 py-3 space-y-2">
          <span className="block text-[11px] font-bold text-[#929BAA]">
            أسئلة سريعة مقترحة (اضغط للإرسال الفوري):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {activeAssistant.quickPromptsAr.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(q)}
                disabled={isSendingChat}
                className="px-3 py-1.5 rounded-xl bg-[#142638] hover:bg-[#35D6C5] hover:text-[#10151C] text-[#E8EEF2] border border-white/10 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-4 max-h-[540px] min-h-[320px] overflow-y-auto bg-[#0A0D12]/40">
          {currentMessages.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#35D6C5]/10 border border-[#35D6C5]/30 flex items-center justify-center mx-auto text-[#35D6C5]">
                <MessageSquare className="w-7 h-7" />
              </div>
              <h4 className="text-base font-black text-white">
                ابدأ المحادثة مع «{activeAssistant.titleAr}»
              </h4>
              <p className="text-xs text-[#929BAA] max-w-md mx-auto leading-relaxed">
                اطرح سؤالك باللهجة العراقية أو العربية الفصحى، أو اختر أحد
                الأسئلة السريعة أعلاه للحصول على إجابة فورية موثقة من بيانات
                النظام.
              </p>
            </div>
          ) : (
            currentMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-3xl w-full rounded-2xl p-4 space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-[#142638] border border-[#35D6C5]/30 text-white'
                      : 'bg-[#101827] border border-white/15 text-[#E8EEF2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-[#35D6C5]">
                        {msg.role === 'user'
                          ? 'أنت'
                          : activeAssistant.titleAr}
                      </span>
                      {msg.providerUsed && (
                        <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-[#929BAA]">
                          المزود: {msg.providerUsed} ({msg.modelUsed})
                        </span>
                      )}
                      {msg.fallbackUsed && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                          مزود احتياطي آمن
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#929BAA] font-mono">
                        {new Date(msg.timestamp).toLocaleTimeString('ar-IQ', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {msg.role === 'assistant' && (
                        <button
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[11px] font-bold text-[#E8EEF2] flex items-center gap-1 cursor-pointer"
                          title="نسخ الرد"
                        >
                          {copiedMessageId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>نسخ</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </div>
                </div>
              </div>
            ))
          )}

          {isSendingChat && (
            <div className="p-4 rounded-2xl bg-[#101827] border border-[#35D6C5]/30 text-xs font-bold text-[#35D6C5] flex items-center gap-2.5">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>
                جاري معالجة الطلب والتحقق من المؤشرات الحتمية عبر الخادم
                الآمن...
              </span>
            </div>
          )}

          {chatError && (
            <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-xs font-bold text-red-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{chatError}</span>
              </div>
              <button
                onClick={() => setChatError(null)}
                className="text-white/60 hover:text-white"
              >
                ✕
              </button>
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="p-4 bg-[#142638]/70 border-t border-white/10 flex items-center gap-3"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={`اكتب سؤالك هنا لـ «${activeAssistant.titleAr}» (مثال: كم عدد الطلاب؟ أو شكد المجموع المستلم اليوم؟)...`}
            disabled={isSendingChat}
            className="flex-1 rounded-2xl bg-[#0A0D12] border border-white/15 px-4 py-3 text-xs sm:text-sm text-white focus:outline-none focus:border-[#35D6C5]"
          />
          <button
            type="submit"
            disabled={isSendingChat || !chatInput.trim()}
            className="px-5 py-3 rounded-2xl bg-[#35D6C5] hover:bg-[#2bc0b0] text-[#10151C] font-black text-xs sm:text-sm flex items-center gap-2 shrink-0 transition-all cursor-pointer disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
            <span>إرسال</span>
          </button>
        </form>
      </div>
    </div>
  );
};
