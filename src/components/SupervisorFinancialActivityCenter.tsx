import React, { useState, useMemo } from 'react';
import {
  Activity,
  Wallet,
  Calendar,
  Filter,
  Download,
  UserPlus,
  FileEdit,
  Megaphone,
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  Layers,
  ShieldCheck,
  TrendingUp,
  Send,
  Upload,
  Plus,
  Trash2,
  Eye,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportFinancialActivityReportExcelXLS,
  getOfficialGradPaidAmountForStudent,
  parseBulkPaymentAdditionsInput,
} from '../services/studentManagement';
import {
  buildFinancialOperationsTelegramReportMessage,
  isVerifiedSupervisorOrAdminSubscriber,
} from '../services/telegramAndAnnouncementsService';
import {
  PaymentEventTarget,
  PaymentMethod,
  BulkPaymentAdditionRow,
  FinancialReportStudentItem,
} from '../types';

type DateRangeFilter =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'custom';

export const SupervisorFinancialActivityCenter: React.FC = () => {
  const {
    scrubStudents,
    studentPayments,
    auditLogs,
    announcements,
    telegramSubscriptions,
    financialReportLogs,
    isSuperAdmin,
    isAdmin,
    canManageFinances,
    myPermissions,
    currentUser,
    addStudentPayment,
    sendFinancialReportViaTelegram,
    executeBatchPaymentAdditions,
    manageTelegramSupervisorAccess,
    resolveStudentReviewFlag,
  } = useApp();

  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [selectedSupervisor, setSelectedSupervisor] = useState<string>('all');
  const [partyFilter, setPartyFilter] = useState<'all' | PaymentEventTarget>('all');
  const [operationFilter, setOperationFilter] = useState<
    | 'all'
    | 'payment_added'
    | 'payment_edited'
    | 'payment_deleted'
    | 'student_added'
    | 'student_edited'
    | 'announcement_published'
  >('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<
    | 'recent_payments'
    | 'single_payment_center'
    | 'bulk_payments'
    | 'supervisor_dashboard'
    | 'new_students'
    | 'modifications_log'
    | 'announcements_log'
  >('recent_payments');

  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Section 8 State: Telegram Financial Report Dispatch
  const [selectedPaymentIdsForReport, setSelectedPaymentIdsForReport] = useState<string[]>([]);
  const [selectedSupervisorSubIdsForReport, setSelectedSupervisorSubIdsForReport] = useState<string[]>([]);
  const [reportTelegramMode, setReportTelegramMode] = useState<'detailed' | 'summary_only'>('detailed');
  const [isSendingTelegramReport, setIsSendingTelegramReport] = useState(false);

  // Section 5 State: Single Student Financial Payment Center
  const [finSearchStudent, setFinSearchStudent] = useState('');
  const [finSelectedStudentId, setFinSelectedStudentId] = useState('');
  const [finPartyTarget, setFinPartyTarget] = useState<PaymentEventTarget>('scrub_night');
  const [finAmountIQD, setFinAmountIQD] = useState<number>(5000);
  const [finPayDate, setFinPayDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [finPayMethod, setFinPayMethod] = useState<PaymentMethod>('cash');
  const [finNotes, setFinNotes] = useState<string>('');
  const [finAdminConfirmExceed, setFinAdminConfirmExceed] = useState<boolean>(false);
  const [isSavingSinglePay, setIsSavingSinglePay] = useState<boolean>(false);

  // Section 6 State: Bulk Payment Addition
  const [bulkRawText, setBulkRawText] = useState<string>('');
  const [bulkManualRows, setBulkManualRows] = useState<
    Array<{ inputName: string; amountIQD: number; notes?: string }>
  >([{ inputName: '', amountIQD: 5000, notes: '' }]);
  const [bulkPartyTarget, setBulkPartyTarget] = useState<PaymentEventTarget>('scrub_night');
  const [bulkPayMethod, setBulkPayMethod] = useState<PaymentMethod>('cash');
  const [bulkPayDate, setBulkPayDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [bulkPreviewRows, setBulkPreviewRows] = useState<BulkPaymentAdditionRow[]>([]);
  const [isExecutingBulkPay, setIsExecutingBulkPay] = useState<boolean>(false);

  const canViewFinancialDetails =
    isSuperAdmin || canManageFinances || myPermissions.view_payments_list;
  const canEditPaymentsPermission =
    isSuperAdmin || isAdmin || canManageFinances || myPermissions.add_payment || myPermissions.edit_payment;

  // Helper to check if an ISO or YYYY-MM-DD date string falls within the selected date filter
  const matchesDateFilter = (dateStr?: string): boolean => {
    if (!dateStr || dateFilter === 'all') return true;
    const cleanDate = dateStr.substring(0, 10);
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    if (dateFilter === 'today') {
      return cleanDate === todayStr;
    }
    if (dateFilter === 'yesterday') {
      return cleanDate === yesterdayStr;
    }
    if (dateFilter === 'last_7_days') {
      const d7 = new Date(now);
      d7.setDate(now.getDate() - 7);
      return cleanDate >= d7.toISOString().split('T')[0];
    }
    if (dateFilter === 'last_30_days') {
      const d30 = new Date(now);
      d30.setDate(now.getDate() - 30);
      return cleanDate >= d30.toISOString().split('T')[0];
    }
    if (dateFilter === 'custom') {
      if (customStartDate && cleanDate < customStartDate) return false;
      if (customEndDate && cleanDate > customEndDate) return false;
      return true;
    }
    return true;
  };

  // List of unique supervisors/actors who recorded payments or audit logs
  const supervisorsList = useMemo(() => {
    const names = new Set<string>();
    studentPayments.forEach((p) => {
      if (p.recordedBy) names.add(p.recordedBy);
    });
    auditLogs.forEach((l) => {
      if (l.performedBy) names.add(l.performedBy);
    });
    return Array.from(names);
  }, [studentPayments, auditLogs]);

  // 2. Comprehensive Financial Summary (Strictly Separated for Scrub vs Official Party)
  const financialSummary = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const weekStr = weekAgo.toISOString().split('T')[0];
    const monthAgo = new Date(now);
    monthAgo.setDate(now.getDate() - 30);
    const monthStr = monthAgo.toISOString().split('T')[0];

    const activeStudents = scrubStudents.filter((s) => s.status === 'active');
    const verifiedPays = studentPayments.filter(
      (p) => p.verificationStatus !== 'voided' && p.isVerified
    );

    const scrubPays = verifiedPays.filter(
      (p) => !p.eventTarget || p.eventTarget === 'scrub_night'
    );
    const officialPays = verifiedPays.filter(
      (p) => p.eventTarget === 'official_grad'
    );

    const sumAmounts = (list: typeof verifiedPays) =>
      list.reduce((s, p) => s + Math.max(0, Number(p.amountIQD) || 0), 0);

    const scrubTotalReceived = sumAmounts(scrubPays);
    const scrubToday = sumAmounts(scrubPays.filter((p) => p.date === todayStr));
    const scrubWeek = sumAmounts(scrubPays.filter((p) => p.date >= weekStr));
    const scrubMonth = sumAmounts(scrubPays.filter((p) => p.date >= monthStr));

    const scrubTotalRemaining = activeStudents.reduce(
      (s, stu) => s + Math.max(0, Number(stu.remainingBalanceIQD) || 0),
      0
    );
    const scrubCompletedCount = activeStudents.filter(
      (stu) => stu.paymentStatus === 'completed'
    ).length;
    const scrubPartialCount = activeStudents.filter(
      (stu) =>
        stu.paymentStatus === 'deposit' || stu.paymentStatus === 'partial'
    ).length;
    const scrubUnpaidCount = activeStudents.filter(
      (stu) => stu.paymentStatus === 'unpaid'
    ).length;

    const officialTotalReceived = sumAmounts(officialPays);
    const officialToday = sumAmounts(
      officialPays.filter((p) => p.date === todayStr)
    );
    const officialWeek = sumAmounts(
      officialPays.filter((p) => p.date >= weekStr)
    );
    const officialMonth = sumAmounts(
      officialPays.filter((p) => p.date >= monthStr)
    );
    const officialTotalRemaining = activeStudents.reduce((s, stu) => {
      const fee = stu.officialGradTotalFeeIQD || 0;
      const paid = getOfficialGradPaidAmountForStudent(stu, studentPayments);
      return s + Math.max(0, fee - paid);
    }, 0);

    return {
      scrub: {
        totalReceived: scrubTotalReceived,
        addedToday: scrubToday,
        addedWeek: scrubWeek,
        addedMonth: scrubMonth,
        totalRemaining: scrubTotalRemaining,
        completedCount: scrubCompletedCount,
        partialCount: scrubPartialCount,
        unpaidCount: scrubUnpaidCount,
      },
      official: {
        totalReceived: officialTotalReceived,
        addedToday: officialToday,
        addedWeek: officialWeek,
        addedMonth: officialMonth,
        totalRemaining: officialTotalRemaining,
      },
    };
  }, [scrubStudents, studentPayments]);

  // 1. Filtered Recently Added Payments with Previous/New Paid & Remaining Balance calculation
  const filteredPayments = useMemo(() => {
    const stuMap = new Map(scrubStudents.map((s) => [s.id, s]));

    return studentPayments
      .filter((p) => {
        if (p.verificationStatus === 'voided') return false;
        const target = p.eventTarget || 'scrub_night';
        if (partyFilter !== 'all' && target !== partyFilter) return false;
        if (
          selectedSupervisor !== 'all' &&
          p.recordedBy !== selectedSupervisor
        ) {
          return false;
        }
        if (!matchesDateFilter(p.date || p.createdAt)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const matchName = (p.studentName || '').toLowerCase().includes(q);
          const matchRec = (p.receiptNumber || '').toLowerCase().includes(q);
          const matchNotes = (p.notes || '').toLowerCase().includes(q);
          if (!matchName && !matchRec && !matchNotes) return false;
        }
        return true;
      })
      .sort((a, b) =>
        (b.createdAt || `${b.date}T${b.time || '00:00'}`).localeCompare(
          a.createdAt || `${a.date}T${a.time || '00:00'}`
        )
      )
      .map((p) => {
        const stu = stuMap.get(p.studentId);
        const currentTotalPaid =
          p.eventTarget === 'official_grad'
            ? stu?.officialGradPaidIQD || p.amountIQD
            : stu?.verifiedPaidIQD || p.amountIQD;
        const prevPaid = Math.max(0, currentTotalPaid - p.amountIQD);
        const remaining =
          p.eventTarget === 'official_grad'
            ? stu?.officialGradRemainingIQD || 0
            : stu?.remainingBalanceIQD ?? Math.max(0, 35000 - currentTotalPaid);
        return {
          ...p,
          previousPaidIQD: prevPaid,
          newPaidIQD: currentTotalPaid,
          remainingAfterIQD: remaining,
        };
      });
  }, [
    studentPayments,
    scrubStudents,
    partyFilter,
    selectedSupervisor,
    dateFilter,
    customStartDate,
    customEndDate,
    searchQuery,
  ]);

  // 3. Newly Added Students Log
  const newlyAddedStudents = useMemo(() => {
    return scrubStudents
      .filter((s) => {
        if (s.status !== 'active') return false;
        if (!matchesDateFilter(s.createdAt || s.updatedAt)) return false;
        if (
          selectedSupervisor !== 'all' &&
          s.addedBy &&
          s.addedBy !== selectedSupervisor
        ) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          if (
            !s.fullName.toLowerCase().includes(q) &&
            !String(s.studentNumber).includes(q) &&
            !(s.notes || '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.studentNumber - a.studentNumber);
  }, [
    scrubStudents,
    dateFilter,
    customStartDate,
    customEndDate,
    selectedSupervisor,
    searchQuery,
  ]);

  // 4. Filtered Audit / Modifications Log
  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (!matchesDateFilter(log.isoTimestamp || log.timestamp)) return false;
      if (
        selectedSupervisor !== 'all' &&
        log.performedBy !== selectedSupervisor
      ) {
        return false;
      }
      if (
        partyFilter !== 'all' &&
        log.eventTarget &&
        log.eventTarget !== partyFilter
      ) {
        return false;
      }
      if (
        operationFilter !== 'all' &&
        log.operationCategory &&
        log.operationCategory !== operationFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !log.action.toLowerCase().includes(q) &&
          !log.details.toLowerCase().includes(q) &&
          !(log.performedBy || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    auditLogs,
    dateFilter,
    customStartDate,
    customEndDate,
    selectedSupervisor,
    partyFilter,
    operationFilter,
    searchQuery,
  ]);

  const currentPeriodLabel =
      dateFilter === 'today'
        ? 'اليوم'
        : dateFilter === 'yesterday'
        ? 'أمس'
        : dateFilter === 'last_7_days'
        ? 'آخر 7 أيام'
        : dateFilter === 'last_30_days'
        ? 'آخر 30 يوماً'
        : dateFilter === 'custom'
        ? `${customStartDate || 'البداية'} إلى ${customEndDate || 'اليوم'}`
        : 'جميع الفترات';

  const periodMetrics = {
    uniqueStudentsPaidCount: new Set(filteredPayments.map(p => p.studentId)).size,
    totalAmountAddedInPeriod: filteredPayments.reduce((total,p) => total + p.amountIQD, 0)
  };
  const handleExportFinancialReport = () => {
    const xlsContent = exportFinancialActivityReportExcelXLS({
      periodLabel: currentPeriodLabel,
      filteredPayments,
      filteredAuditLogs,
    });

    const blob = new Blob([xlsContent], {
      type: 'application/vnd.ms-excel;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير_البيانات_المالية_والإدارية_2027_${new Date().toISOString().split('T')[0]}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canViewFinancialDetails) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="font-black text-amber-950 text-base">
          صلاحية عرض البيانات المالية مقيدة
        </h3>
        <p className="text-xs text-amber-800 max-w-lg mx-auto">
          يمكن للمشرف العام تفعيل صلاحية «عرض قائمة المدفوعات والبيانات المالية» لحسابك من قسم إدارة المشرفين.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="bg-gradient-to-l from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white border border-indigo-500/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-bold">
              <Activity className="w-3.5 h-3.5" />
              <span>تحديث لحظي مباشر (Real-time Sync) — MODULE 12</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2.5">
              <Wallet className="w-6 h-6 text-indigo-400" />
              <span>مركز البيانات المالية والإدارية للمشرفين</span>
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm max-w-3xl">
              متابعة فورية للمبالغ المضافة حديثاً، ملخصات اليوم والأسبوع والشهر، سجل الطلاب الجدد، سجل التعديلات الإدارية، وسجل الإعلانات مع فصل تام 100% بين حفلة السكراب والحفلة الرسمية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportFinancialReport}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-md transition-all"
            >
              <Download className="w-4 h-4" />
              <span>تصدير التقرير المالي والإداري (Excel)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Separated Financial Summaries: 1) Scrub Party vs 2) Official Graduation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Scrub Party Summary Card */}
        <div className="bg-white rounded-2xl border border-teal-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-teal-500"></span>
              <h3 className="font-black text-slate-900 text-sm sm:text-base">
                ملخص مبالغ حفلة السكراب (35,000 د.ع للطالب)
              </h3>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              مستقل 100%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-bold text-emerald-700">إجمالي المستلم</div>
              <div className="text-sm sm:text-base font-black text-emerald-950 mt-0.5">
                {financialSummary.scrub.totalReceived.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-bold text-amber-700">إجمالي المتبقي</div>
              <div className="text-sm sm:text-base font-black text-amber-950 mt-0.5">
                {financialSummary.scrub.totalRemaining.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
              <div className="text-[11px] font-bold text-sky-700">المضاف اليوم</div>
              <div className="text-sm sm:text-base font-black text-sky-950 mt-0.5">
                {financialSummary.scrub.addedToday.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
              <div className="text-[11px] font-bold text-indigo-700">المضاف هذا الأسبوع</div>
              <div className="text-sm sm:text-base font-black text-indigo-950 mt-0.5">
                {financialSummary.scrub.addedWeek.toLocaleString('en-US')} د.ع
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block text-[10px] font-bold">هذا الشهر</span>
              <span className="font-black text-slate-900">
                {financialSummary.scrub.addedMonth.toLocaleString('en-US')}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-emerald-50/60 border border-emerald-200">
              <span className="text-emerald-700 block text-[10px] font-bold">مكتملون</span>
              <span className="font-black text-emerald-900">
                {financialSummary.scrub.completedCount} طالب
              </span>
            </div>
            <div className="p-2 rounded-lg bg-amber-50/60 border border-amber-200">
              <span className="text-amber-700 block text-[10px] font-bold">دفع جزئي/عربون</span>
              <span className="font-black text-amber-900">
                {financialSummary.scrub.partialCount} طالب
              </span>
            </div>
            <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-200">
              <span className="text-rose-700 block text-[10px] font-bold">غير دافعين</span>
              <span className="font-black text-rose-900">
                {financialSummary.scrub.unpaidCount} طالب
              </span>
            </div>
          </div>
        </div>

        {/* Official Graduation Party Summary Card */}
        <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-indigo-600"></span>
              <h3 className="font-black text-slate-900 text-sm sm:text-base">
                ملخص مبالغ الحفلة الرسمية (منفصل عن السكراب)
              </h3>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
              سجل مالي مستقل
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
              <div className="text-[11px] font-bold text-indigo-700">إجمالي المستلم</div>
              <div className="text-sm sm:text-base font-black text-indigo-950 mt-0.5">
                {financialSummary.official.totalReceived.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold text-slate-600">إجمالي المتبقي</div>
              <div className="text-sm sm:text-base font-black text-slate-900 mt-0.5">
                {financialSummary.official.totalRemaining.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
              <div className="text-[11px] font-bold text-sky-700">المضاف اليوم</div>
              <div className="text-sm sm:text-base font-black text-sky-950 mt-0.5">
                {financialSummary.official.addedToday.toLocaleString('en-US')} د.ع
              </div>
            </div>
            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
              <div className="text-[11px] font-bold text-purple-700">هذا الشهر</div>
              <div className="text-sm sm:text-base font-black text-purple-950 mt-0.5">
                {financialSummary.official.addedMonth.toLocaleString('en-US')} د.ع
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <span>
              صلاحية المشرف الحالي:{' '}
              <b className="text-slate-900">
                {isSuperAdmin
                  ? 'مدير النظام الأعلى (تعديل كامل)'
                  : canManageFinances
                  ? 'مشرف مالي مخول'
                  : 'مشرف (عرض ومراجعة القراءة فقط)'}
              </b>
            </span>
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
          </div>
        </div>
      </div>

      {/* 6. Advanced Filters Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black text-slate-700 flex items-center gap-1.5 ml-2">
            <Filter className="w-4 h-4 text-indigo-600" />
            <span>الفلترة الزمنية:</span>
          </span>
          {(
            [
              { id: 'all', label: 'كل الأوقات' },
              { id: 'today', label: 'اليوم' },
              { id: 'yesterday', label: 'أمس' },
              { id: 'last_7_days', label: 'آخر 7 أيام' },
              { id: 'last_30_days', label: 'آخر 30 يوماً' },
              { id: 'custom', label: 'تاريخ مخصص' },
            ] as Array<{ id: DateRangeFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setDateFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                dateFilter === f.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}

          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2 mr-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold"
              />
              <span className="text-xs text-slate-500">إلى</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الطالب، رقم الوصل، أو الملاحظة..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="all">جميع الحفلات (السكراب + الرسمية)</option>
            <option value="scrub_night">حفلة السكراب فقط</option>
            <option value="official_grad">الحفلة الرسمية فقط</option>
          </select>

          <select
            value={selectedSupervisor}
            onChange={(e) => setSelectedSupervisor(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="all">جميع المشرفين والمنفذين</option>
            {supervisorsList.map((sup) => (
              <option key={sup} value={sup}>
                المشرف/المسجل: {sup}
              </option>
            ))}
          </select>

          <select
            value={operationFilter}
            onChange={(e) => setOperationFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="all">جميع أنواع العمليات</option>
            <option value="payment_added">إضافة دفعة مالية</option>
            <option value="payment_edited">تعديل دفعة مالية</option>
            <option value="payment_deleted">حذف/إلغاء دفعة</option>
            <option value="student_added">إضافة طالب جديد</option>
            <option value="student_edited">تعديل بيانات طالب</option>
            <option value="announcement_published">نشر/تعديل إعلان</option>
          </select>
        </div>
      </div>

      {actionBanner && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm font-black flex items-center justify-between ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : actionBanner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-sky-50 border-sky-300 text-sky-950'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="px-2 text-slate-500 hover:text-slate-900"
          >
            ✕
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs for Financial Management, Bulk Payments, Telegram Reports & Audit Logs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('recent_payments')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'recent_payments'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Wallet className="w-4 h-4 text-emerald-400" />
          <span>1. آخر العمليات المالية + تقارير Telegram ({filteredPayments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('single_payment_center')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'single_payment_center'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Plus className="w-4 h-4 text-teal-400" />
          <span>2. الإدارة المالية — تسجيل دفعة لطالب</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('bulk_payments')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'bulk_payments'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Upload className="w-4 h-4 text-amber-400" />
          <span>3. الإضافة الجماعية للمبالغ</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('supervisor_dashboard')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'supervisor_dashboard'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-indigo-400" />
          <span>4. لوحة المشرفين والمراجعة</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('modifications_log')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'modifications_log'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileEdit className="w-4 h-4 text-amber-400" />
          <span>5. سجل التدقيق والحماية ({filteredAuditLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('new_students')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'new_students'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <UserPlus className="w-4 h-4 text-sky-400" />
          <span>6. سجل الطلاب الجدد ({newlyAddedStudents.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('announcements_log')}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'announcements_log'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Megaphone className="w-4 h-4 text-purple-400" />
          <span>7. سجل الإعلانات ({announcements.length})</span>
        </button>
      </div>

      {/* Sub-Tab 1: Recently Added Amounts + Send Financial Reports to Supervisors via Telegram */}
      {activeSubTab === 'recent_payments' && (
        <div className="space-y-5">
          {/* Section 8: Send Financial Operations Report to Supervisors via Telegram */}
          <div className="bg-gradient-to-l from-[#071122] via-[#0D1E3A] to-[#071122] text-white rounded-2xl border border-[#D4AF37]/40 p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-black text-[#E5C365] flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#D4AF37]" />
                  <span>إرسال تقارير العمليات المالية إلى المشرفين عبر Telegram</span>
                </h4>
                <p className="text-xs text-slate-300 mt-0.5">
                  اختر دفعات الطلاب المفلترة بالاعتماد على تاريخ إضافة الدفعة الفعلي، وحدد المشرفين الموثقين لإرسال التقرير إليهم عبر البوت.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-bold">
                  العمليات المحددة للتقرير:{' '}
                  <strong className="text-[#E5C365]">
                    {selectedPaymentIdsForReport.length > 0
                      ? selectedPaymentIdsForReport.length
                      : filteredPayments.length}
                  </strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
              <div className="lg:col-span-5 space-y-3">
                <div>
                  <label className="block font-black text-[#E5C365] mb-1.5">
                    1. نوع التقرير المرسل عبر Telegram
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setReportTelegramMode('detailed')}
                      className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                        reportTelegramMode === 'detailed'
                          ? 'bg-[#D4AF37] text-[#050B16] border-[#FFF3C4]'
                          : 'bg-white/5 border-white/15 text-slate-300'
                      }`}
                    >
                      1. إرسال تقرير مفصل
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTelegramMode('summary_only')}
                      className={`p-2.5 rounded-xl border text-center font-black transition-all ${
                        reportTelegramMode === 'summary_only'
                          ? 'bg-[#D4AF37] text-[#050B16] border-[#FFF3C4]'
                          : 'bg-white/5 border-white/15 text-slate-300'
                      }`}
                    >
                      2. إرسال ملخص إجمالي فقط
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-black text-[#E5C365]">
                      2. اختر المشرفين الموثقين المستلمين للتقرير:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const verifiedSups = telegramSubscriptions.filter(
                          (s) =>
                            s.status === 'active' &&
                            Boolean(s.chatId) &&
                            isVerifiedSupervisorOrAdminSubscriber(s)
                        );
                        setSelectedSupervisorSubIdsForReport(
                          selectedSupervisorSubIdsForReport.length === verifiedSups.length
                            ? []
                            : verifiedSups.map((s) => s.id)
                        );
                      }}
                      className="text-[11px] text-sky-300 hover:underline font-bold"
                    >
                      تحديد / إلغاء كل المشرفين
                    </button>
                  </div>

                  <div className="max-h-36 overflow-y-auto space-y-1.5 bg-[#050B16]/80 p-2.5 rounded-xl border border-white/15">
                    {telegramSubscriptions
                      .filter(
                        (s) =>
                          s.status === 'active' &&
                          Boolean(s.chatId) &&
                          isVerifiedSupervisorOrAdminSubscriber(s)
                      )
                      .map((sup) => {
                        const checked = selectedSupervisorSubIdsForReport.includes(sup.id);
                        return (
                          <label
                            key={sup.id}
                            className={`flex items-center justify-between p-2 rounded-lg border cursor-pointer ${
                              checked
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37]'
                                : 'bg-white/5 border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedSupervisorSubIdsForReport((prev) =>
                                    prev.includes(sup.id)
                                      ? prev.filter((id) => id !== sup.id)
                                      : [...prev, sup.id]
                                  );
                                }}
                                className="rounded text-amber-500"
                              />
                              <span className="font-bold text-white">
                                {sup.fullName}
                                {sup.telegramUsername ? ` (@${sup.telegramUsername})` : ''}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                sup.canViewFinancialDetails !== false
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {sup.canViewFinancialDetails !== false
                                ? 'تفاصيل كاملة'
                                : 'ملخص فقط'}
                            </span>
                          </label>
                        );
                      })}
                    {telegramSubscriptions.filter(
                      (s) =>
                        s.status === 'active' &&
                        Boolean(s.chatId) &&
                        isVerifiedSupervisorOrAdminSubscriber(s)
                    ).length === 0 && (
                      <div className="text-slate-400 text-[11px] p-2">
                        لا يوجد مشرفون مفعلون بـ Chat ID حالياً. يرجى ربط حساب المشرف من قسم Telegram أولاً.
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSendingTelegramReport}
                  onClick={async () => {
                    const sourcePays =
                      selectedPaymentIdsForReport.length > 0
                        ? filteredPayments.filter((p) =>
                            selectedPaymentIdsForReport.includes(p.id)
                          )
                        : filteredPayments;

                    if (sourcePays.length === 0) {
                      setActionBanner({
                        type: 'error',
                        text: 'لا توجد عمليات مالية في الفترة المحددة لإرسالها.',
                      });
                      return;
                    }

                    const items: FinancialReportStudentItem[] = sourcePays.map((p) => ({
                      paymentId: p.id,
                      studentId: p.studentId,
                      studentName: p.studentName,
                      eventTarget: p.eventTarget || 'scrub_night',
                        previousPaidIQD: Math.max(0, p.newPaidIQD - p.amountIQD),
                        paymentStatusArabic: p.remainingAfterIQD === 0 ? 'مكتمل' : 'جزئي',
                        paymentMethodArabic: ({cash:'نقدي',bank_transfer:'تحويل',superqi:'سوبر كي',zaincash:'زين كاش'})[p.paymentMethod],
                        partyNameArabic:
                        p.eventTarget === 'official_grad'
                          ? 'الحفلة الرسمية'
                          : 'حفلة السكراب',
                      addedAmountIQD: p.amountIQD,
                      newTotalPaidIQD: p.newPaidIQD,
                      remainingBalanceIQD: p.remainingAfterIQD,
                      paymentDate: `${p.date} ${p.time || ''}`.trim(),
                      recordedBy: p.recordedBy || 'اللجنة المالية',
                    }));

                    const targetIds =
                      selectedSupervisorSubIdsForReport.length > 0
                        ? selectedSupervisorSubIdsForReport
                        : telegramSubscriptions
                            .filter(
                              (s) =>
                                s.status === 'active' &&
                                Boolean(s.chatId) &&
                                isVerifiedSupervisorOrAdminSubscriber(s)
                            )
                            .map((s) => s.id);

                    setIsSendingTelegramReport(true);
                    try {
                      const res = await sendFinancialReportViaTelegram({
                        periodLabel: currentPeriodLabel,
                        reportMode: reportTelegramMode,
                        items,
                        targetSupervisorIds: targetIds,
                      });
                      setActionBanner({
                        type: res.success ? 'success' : 'error',
                        text: res.message,
                      });
                    } finally {
                      setIsSendingTelegramReport(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-gradient-to-l from-[#E5C365] via-[#D4AF37] to-[#B38728] text-[#050B16] font-black flex items-center justify-center gap-2 shadow-lg hover:brightness-105 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isSendingTelegramReport
                      ? 'جاري إرسال التقرير المالي عبر Telegram...'
                      : 'إرسال التقرير إلى المشرفين'}
                  </span>
                </button>
              </div>

              {/* Live Preview of the Financial Telegram Report */}
              <div className="lg:col-span-7 bg-[#0E1621] rounded-2xl p-4 border border-[#D4AF37]/40 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-black text-[#D4AF37] border-b border-white/10 pb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>معاينة رسالة التقرير المالي كما ستصل للمشرفين في Telegram</span>
                  </span>
                  <span>
                    {reportTelegramMode === 'detailed' ? 'تقرير مفصل' : 'ملخص إجمالي فقط'}
                  </span>
                </div>
                <div className="text-[11px] leading-relaxed whitespace-pre-line font-semibold text-white max-h-56 overflow-y-auto">
                  {buildFinancialOperationsTelegramReportMessage({
                    periodLabel: currentPeriodLabel,
                    reportMode: reportTelegramMode,
                    items: (selectedPaymentIdsForReport.length > 0
                      ? filteredPayments.filter((p) =>
                          selectedPaymentIdsForReport.includes(p.id)
                        )
                      : filteredPayments
                    )
                      .slice(0, 15)
                      .map((p) => ({
                        paymentId: p.id,
                        studentId: p.studentId,
                        studentName: p.studentName,
                        eventTarget: p.eventTarget || 'scrub_night',
                        previousPaidIQD: Math.max(0, p.newPaidIQD - p.amountIQD),
                        paymentStatusArabic: p.remainingAfterIQD === 0 ? 'مكتمل' : 'جزئي',
                        paymentMethodArabic: ({cash:'نقدي',bank_transfer:'تحويل',superqi:'سوبر كي',zaincash:'زين كاش'})[p.paymentMethod],
                        partyNameArabic:
                          p.eventTarget === 'official_grad'
                            ? 'الحفلة الرسمية'
                            : 'حفلة السكراب',
                        addedAmountIQD: p.amountIQD,
                        newTotalPaidIQD: p.newPaidIQD,
                        remainingBalanceIQD: p.remainingAfterIQD,
                        paymentDate: `${p.date} ${p.time || ''}`.trim(),
                        recordedBy: p.recordedBy || 'اللجنة المالية',
                      })),
                  })
                    .replace(/<\/?b>/g, '')
                    .replace(/<\/?code>/g, '')}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-black text-slate-800">
                جدول آخر العمليات المالية المفلترة حسب تاريخ تسجيل الدفعة ({filteredPayments.length} عملية — لشمل {periodMetrics.uniqueStudentsPaidCount} طالب بإجمالي {periodMetrics.totalAmountAddedInPeriod.toLocaleString('en-US')} د.ع)
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedPaymentIdsForReport.length === filteredPayments.length) {
                    setSelectedPaymentIdsForReport([]);
                  } else {
                    setSelectedPaymentIdsForReport(filteredPayments.map((p) => p.id));
                  }
                }}
                className="px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 font-black"
              >
                {selectedPaymentIdsForReport.length === filteredPayments.length
                  ? 'إلغاء تحديد الكل'
                  : 'تحديد كل العمليات في الجدول'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                    <th className="p-3 text-center">تحديد</th>
                    <th className="p-3">اسم الطالب</th>
                    <th className="p-3 text-center">المبلغ المضاف</th>
                    <th className="p-3 text-center">رقم الدفعة</th>
                    <th className="p-3 text-center">نوع الحفلة</th>
                    <th className="p-3 text-center">المدفوع سابقاً</th>
                    <th className="p-3 text-center">المدفوع الجديد</th>
                    <th className="p-3 text-center">المتبقي</th>
                    <th className="p-3 text-center">تاريخ الدفعة الفعلي</th>
                    <th className="p-3">أضيف بواسطة</th>
                    <th className="p-3">الملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.slice(0, 120).map((p) => {
                    const isOfficial = p.eventTarget === 'official_grad';
                    const instNum = p.installmentNumber || 1;
                    const instArabic =
                      instNum === 1
                        ? 'الدفعة الأولى'
                        : instNum === 2
                        ? 'الدفعة الثانية'
                        : instNum === 3
                        ? 'الدفعة الثالثة'
                        : instNum === 4
                        ? 'الدفعة الرابعة'
                        : `الدفعة ${instNum}`;
                    const isSelected = selectedPaymentIdsForReport.includes(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedPaymentIdsForReport((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id]
                              );
                            }}
                            className="rounded text-emerald-600 cursor-pointer"
                          />
                        </td>
                        <td className="p-3 font-black text-slate-900">
                          #{p.studentNumber} — {p.studentName}
                        </td>
                        <td className="p-3 text-center font-black text-emerald-700">
                          +{p.amountIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-800">
                            {instArabic}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                              isOfficial
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-teal-100 text-teal-800'
                            }`}
                          >
                            {isOfficial ? 'الحفلة الرسمية' : 'حفلة السكراب'}
                          </span>
                        </td>
                        <td className="p-3 text-center text-slate-500 font-bold">
                          {p.previousPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-3 text-center font-black text-slate-900">
                          {p.newPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-3 text-center font-black text-amber-700">
                          {p.remainingAfterIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-3 text-center text-slate-600 font-mono">
                          {p.date} {p.time || ''}
                        </td>
                        <td className="p-3 font-bold text-slate-800">
                          {p.recordedBy}
                        </td>
                        <td className="p-3 text-slate-600 max-w-xs truncate">
                          {p.notes || '-'}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPayments.length === 0 && (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-400 font-bold">
                        لا توجد دفعات مطابقة لمعايير الفلترة الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2 (Section 5): Single Student Financial Management Center */}
      {activeSubTab === 'single_payment_center' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-black text-slate-900">
              الإدارة المالية — تسجيل ومتابعة المدفوعات
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ابحث عن الطالب واختره من القائمة لتسجيل دفعة جديدة كعملية مستقلة دون المساس بالمدفوعات السابقة، مع حساب تلقائي للمدفوع السابق والجديد والمتبقي.
            </p>
          </div>

          {!canEditPaymentsPermission ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
              حسابك الحالي يمتلك صلاحية الاطلاع على التقارير المالية فقط دون صلاحية تعديل أو تسجيل المدفوعات.
            </div>
          ) : (
            (() => {
              const matchedStudents = scrubStudents
                .filter((s) => s.status === 'active')
                .filter((s) =>
                  !finSearchStudent.trim()
                    ? true
                    : s.fullName.includes(finSearchStudent.trim()) ||
                      String(s.studentNumber).includes(finSearchStudent.trim())
                );
              const selectedStu =
                scrubStudents.find((s) => s.id === finSelectedStudentId) ||
                matchedStudents[0];

              const isOff = finPartyTarget === 'official_grad';
              const prevPaid = selectedStu
                ? isOff
                  ? selectedStu.officialGradPaidIQD || 0
                  : selectedStu.verifiedPaidIQD || 0
                : 0;
              const reqFee = selectedStu
                ? isOff
                  ? selectedStu.officialGradTotalFeeIQD || 50000
                  : selectedStu.totalFeeIQD || 35000
                : 35000;
              const addedAmt = Math.max(0, Math.round(Number(finAmountIQD) || 0));
              const newTotal = prevPaid + addedAmt;
              const newRemaining = Math.max(0, reqFee - newTotal);
              const exceedsFee = newTotal > reqFee;

              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        1. البحث عن الطالب بالاسم أو الرقم
                      </label>
                      <input
                        type="text"
                        value={finSearchStudent}
                        onChange={(e) => setFinSearchStudent(e.target.value)}
                        placeholder="اكتب اسم الطالب للبحث السريع..."
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                      />
                    </div>

                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        2. اختيار الطالب من القائمة ({matchedStudents.length})
                      </label>
                      <select
                        value={selectedStu?.id || ''}
                        onChange={(e) => setFinSelectedStudentId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
                      >
                        {matchedStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            #{s.studentNumber} — {s.fullName} (مدفوع: {s.verifiedPaidIQD.toLocaleString('en-US')} د.ع)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        3. اختيار الحفلة / الحساب
                      </label>
                      <select
                        value={finPartyTarget}
                        onChange={(e) => setFinPartyTarget(e.target.value as PaymentEventTarget)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
                      >
                        <option value="scrub_night">حفلة السكراب (35,000 د.ع)</option>
                        <option value="official_grad">الحفلة الرسمية (50,000 د.ع)</option>
                      </select>
                    </div>
                  </div>

                  {/* Live Balance Calculation Cards */}
                  {selectedStu && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 rounded-2xl bg-slate-900 text-white">
                      <div>
                        <div className="text-[11px] text-slate-400">المبلغ المستحق</div>
                        <div className="text-sm font-black text-white mt-0.5">
                          {reqFee.toLocaleString('en-US')} د.ع
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">المدفوع السابق</div>
                        <div className="text-sm font-black text-sky-300 mt-0.5">
                          {prevPaid.toLocaleString('en-US')} د.ع
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">المدفوع الجديد</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">
                          +{addedAmt.toLocaleString('en-US')} د.ع
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">إجمالي المدفوع الجديد</div>
                        <div className="text-sm font-black text-[#E5C365] mt-0.5">
                          {newTotal.toLocaleString('en-US')} د.ع
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">المبلغ المتبقي تلقائياً</div>
                        <div className="text-sm font-black text-amber-300 mt-0.5">
                          {newRemaining.toLocaleString('en-US')} د.ع
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        المبلغ المدفوع (د.ع)
                      </label>
                      <input
                        type="number"
                        step={500}
                        min={0}
                        value={finAmountIQD}
                        onChange={(e) => setFinAmountIQD(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-black"
                      />
                    </div>

                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        تاريخ الدفع
                      </label>
                      <input
                        type="date"
                        value={finPayDate}
                        onChange={(e) => setFinPayDate(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
                      />
                    </div>

                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        طريقة الدفع
                      </label>
                      <select
                        value={finPayMethod}
                        onChange={(e) => setFinPayMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
                      >
                        <option value="cash">نقدي (Cash)</option>
                        <option value="zaincash">زين كاش (ZainCash)</option>
                        <option value="superqi">سوبر كي / ماستر كارد (SuperQi)</option>
                        <option value="bank_transfer">تحويل مصرفي</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-black text-slate-700 mb-1">
                        ملاحظات اختيارية
                      </label>
                      <input
                        type="text"
                        value={finNotes}
                        onChange={(e) => setFinNotes(e.target.value)}
                        placeholder="مثال: استلام مباشر..."
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                      />
                    </div>
                  </div>

                  {exceedsFee && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black">
                        ⚠️ تنبيه: إجمالي المدفوع الجديد ({newTotal.toLocaleString('en-US')} د.ع) يتجاوز المبلغ المستحق ({reqFee.toLocaleString('en-US')} د.ع). لا يُسمح بالحفظ دون تأكيد إداري صريح.
                      </span>
                      <label className="inline-flex items-center gap-2 font-black cursor-pointer">
                        <input
                          type="checkbox"
                          checked={finAdminConfirmExceed}
                          onChange={(e) => setFinAdminConfirmExceed(e.target.checked)}
                          className="rounded text-rose-600"
                        />
                        <span>تأكيد إداري لتجاوز المبلغ المستحق</span>
                      </label>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSavingSinglePay || !selectedStu}
                    onClick={async () => {
                      if (!selectedStu) return;
                      setIsSavingSinglePay(true);
                      try {
                        const res = await addStudentPayment({
                          studentId: selectedStu.id,
                          amountIQD: finAmountIQD,
                          paymentMethod: finPayMethod,
                          eventTarget: finPartyTarget,
                          date: finPayDate,
                          notes: finNotes,
                          isVerified: true,
                          adminConfirmExceedFee: finAdminConfirmExceed,
                        });
                        setActionBanner({
                          type: res.success ? 'success' : 'error',
                          text: res.message,
                        });
                        if (res.success) {
                          setFinNotes('');
                          setFinAdminConfirmExceed(false);
                        }
                      } finally {
                        setIsSavingSinglePay(false);
                      }
                    }}
                    className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md cursor-pointer"
                  >
                    {isSavingSinglePay ? 'جاري حفظ العملية...' : 'حفظ العملية'}
                  </button>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* Sub-Tab 3 (Section 6): Bulk Payment Addition */}
      {activeSubTab === 'bulk_payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 text-xs">
          <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-slate-900">
                الإضافة الجماعية للمبالغ — إدخال عدة طلاب ومبالغهم دفعة واحدة
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يدعم لصق قائمة أسماء ومبالغ مباشرة، أو الإدخال المتعدد داخل جدول، أو استيراد ملف CSV / Excel مع معاينة كاملة قبل التأكيد الجماعي.
              </p>
            </div>
            <label className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black cursor-pointer flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-teal-600" />
              <span>استيراد ملف CSV / TXT</span>
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const text = String(reader.result || '');
                    setBulkRawText((prev) => (prev ? `${prev}\n${text}` : text));
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-black text-slate-700 mb-1">نوع الحفلة</label>
              <select
                value={bulkPartyTarget}
                onChange={(e) => setBulkPartyTarget(e.target.value as PaymentEventTarget)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
              >
                <option value="scrub_night">حفلة السكراب</option>
                <option value="official_grad">الحفلة الرسمية</option>
              </select>
            </div>
            <div>
              <label className="block font-black text-slate-700 mb-1">طريقة الدفع</label>
              <select
                value={bulkPayMethod}
                onChange={(e) => setBulkPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
              >
                <option value="cash">نقدي</option>
                <option value="zaincash">زين كاش</option>
                <option value="superqi">سوبر كي</option>
              </select>
            </div>
            <div>
              <label className="block font-black text-slate-700 mb-1">تاريخ تسجيل الدفعات</label>
              <input
                type="date"
                value={bulkPayDate}
                onChange={(e) => setBulkPayDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block font-black text-slate-700 mb-1">
                1. لصق قائمة أسماء ومبالغ مباشرة (كل طالب في سطر)
              </label>
              <textarea
                rows={5}
                value={bulkRawText}
                onChange={(e) => setBulkRawText(e.target.value)}
                placeholder={`مثال:\nمحمد باقر حسن — 10000\nعلي أكبر حسين عبيد — 5000\nمريم صباح — 2000`}
                className="w-full p-3 rounded-xl border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold leading-relaxed"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-black text-slate-700">
                  2. أو إدخال متعدد داخل جدول واحد
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setBulkManualRows((prev) => [
                      ...prev,
                      { inputName: '', amountIQD: 5000, notes: '' },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 font-black"
                >
                  + إضافة صف لطالب
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2">
                {bulkManualRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={row.inputName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBulkManualRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, inputName: val } : r))
                        );
                      }}
                      placeholder="اسم الطالب..."
                      className="col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] text-[#172033] placeholder:text-[#737B8C] font-bold"
                    />
                    <input
                      type="number"
                      step={500}
                      value={row.amountIQD}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBulkManualRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, amountIQD: val } : r))
                        );
                      }}
                      placeholder="المبلغ"
                      className="col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] text-[#172033] font-black"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBulkManualRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-2 p-1.5 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const parsed = parseBulkPaymentAdditionsInput({
                rawText: bulkRawText,
                manualRows: bulkManualRows,
                existingStudents: scrubStudents,
                existingPayments: studentPayments,
                defaultEventTarget: bulkPartyTarget,
                defaultPaymentMethod: bulkPayMethod,
                defaultPaymentDate: bulkPayDate,
              });
              setBulkPreviewRows(parsed);
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black cursor-pointer"
          >
            تحليل ومطابقة الأسماء ومعاينة العمليات ({bulkPreviewRows.length})
          </button>

          {bulkPreviewRows.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-black text-slate-700">
                      <th className="p-2.5 text-center">تأكيد</th>
                      <th className="p-2.5">الاسم المدخل</th>
                      <th className="p-2.5">الطالب المطابق في قاعدة البيانات</th>
                      <th className="p-2.5 text-center">الحالة</th>
                      <th className="p-2.5 text-center">المبلغ المضاف</th>
                      <th className="p-2.5 text-center">المدفوع السابق</th>
                      <th className="p-2.5 text-center">الإجمالي الجديد</th>
                      <th className="p-2.5 text-center">المتبقي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkPreviewRows.map((row, idx) => (
                      <tr key={row.rowIndex} className="hover:bg-slate-50">
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setBulkPreviewRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, selected: checked } : r
                                )
                              );
                            }}
                            className="rounded text-emerald-600"
                          />
                        </td>
                        <td className="p-2.5 font-bold text-slate-800">{row.inputName}</td>
                        <td className="p-2.5">
                          <select
                            value={row.matchedStudent?.id || ''}
                            onChange={(e) => {
                              const st = scrubStudents.find(
                                (s) => s.id === e.target.value
                              );
                              setBulkPreviewRows((prev) =>
                                prev.map((r, i) => {
                                  if (i !== idx) return r;
                                  const prevPaid = st ? r.eventTarget === 'official_grad' ? getOfficialGradPaidAmountForStudent(st,studentPayments) : st.verifiedPaidIQD : 0;
                                  const totalFee = r.eventTarget === 'official_grad' ? st?.officialTotalFeeIQD ?? 50000 : st?.totalFeeIQD ?? 35000;
                                  const newTot = prevPaid + r.amountIQD;
                                  return {
                                    ...r,
                                    matchedStudent: st,

                                    matchStatus: !st ? 'not_found' : newTot > totalFee ? 'exceeds_fee' : 'matched',
                                    previousPaidIQD: prevPaid,
                                    newTotalPaidIQD: newTot,
                                    remainingBalanceIQD: Math.max(0, totalFee - newTot),

                                    selected: Boolean(st && r.amountIQD > 0),
                                  };
                                })
                              );
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-300 bg-[#FFFFFF] text-[#172033] font-bold"
                          >
                            <option value="">-- اختر طالباً يدوياً للمطابقة --</option>
                            {scrubStudents
                              .filter((s) => s.status === 'active')
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  #{s.studentNumber} — {s.fullName}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="p-2.5 text-center">
                          {row.matchStatus === 'matched' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-black">
                              مطابق
                            </span>
                          ) : row.matchStatus === 'exceeds_fee' ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black">
                              يتجاوز المتبقي
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 text-[10px] font-black">
                              غير معروف — يحتاج مراجعة
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-center">
                          <input
                            type="number"
                            step={500}
                            value={row.amountIQD}
                            onChange={(e) => {
                              const amt = Math.max(0, Number(e.target.value) || 0);
                              setBulkPreviewRows((prev) =>
                                prev.map((r, i) => {
                                  if (i !== idx) return r;
                                  const newTot = r.previousPaidIQD + amt;
                                  return {
                                    ...r,
                                    amountIQD: amt,
                                    newTotalPaidIQD: newTot,
                                    remainingBalanceIQD: Math.max(0, (r.eventTarget === 'official_grad' ? r.matchedStudent?.officialTotalFeeIQD ?? 50000 : r.matchedStudent?.totalFeeIQD ?? 35000) - newTot),
                                    matchStatus: !r.matchedStudent ? 'not_found' : newTot > (r.eventTarget === 'official_grad' ? r.matchedStudent?.officialTotalFeeIQD ?? 50000 : r.matchedStudent?.totalFeeIQD ?? 35000) ? 'exceeds_fee' : amt > 0 ? 'matched' : 'invalid_amount',
                                    selected: !!r.matchedStudent && amt > 0 && newTot <= (r.eventTarget === 'official_grad' ? r.matchedStudent?.officialTotalFeeIQD ?? 50000 : r.matchedStudent?.totalFeeIQD ?? 35000),
                                  };
                                })
                              );
                            }}
                            className="w-24 px-2 py-1 rounded border border-slate-300 bg-[#FFFFFF] text-[#172033] font-black text-center"
                          />
                        </td>
                        <td className="p-2.5 text-center font-bold text-slate-600">
                          {row.previousPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-2.5 text-center font-black text-slate-900">
                          {row.newTotalPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-2.5 text-center font-black text-amber-800">
                          {row.remainingBalanceIQD.toLocaleString('en-US')} د.ع
                          {row.matchStatus === 'exceeds_fee' && <strong>المبلغ يتجاوز المتبقي</strong>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                disabled={isExecutingBulkPay}
                onClick={async () => {
                  setIsExecutingBulkPay(true);
                  try {
                    const res = await executeBatchPaymentAdditions(bulkPreviewRows.filter(row => row.matchStatus === 'matched'));
                    setActionBanner({
                      type: res.success ? 'success' : 'error',
                      text: res.message,
                    });
                    if (res.success) {
                      setBulkPreviewRows([]);
                      setBulkRawText('');
                    }
                  } finally {
                    setIsExecutingBulkPay(false);
                  }
                }}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md cursor-pointer"
              >
                {isExecutingBulkPay
                  ? 'جاري حفظ الدفعات الجماعية...'
                  : 'تأكيد جماعي لحفظ الدفعات'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 4 (Section 9): Supervisors Dashboard & Operations Needing Review */}
      {activeSubTab === 'supervisor_dashboard' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-slate-500 font-bold">الطلاب المضافون في الفترة</div>
              <div className="text-xl font-black text-slate-900 mt-1">
                {newlyAddedStudents.length} طالب
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-slate-500 font-bold">العمليات المالية في الفترة</div>
              <div className="text-xl font-black text-emerald-700 mt-1">
                {filteredPayments.length} عملية ({periodMetrics.totalAmountAddedInPeriod.toLocaleString('en-US')} د.ع)
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-slate-500 font-bold">التقارير المرسلة للمشرفين</div>
              <div className="text-xl font-black text-indigo-700 mt-1">
                {financialReportLogs.length} تقرير
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-slate-500 font-bold">العمليات التي تحتاج مراجعة</div>
              <div className="text-xl font-black text-amber-700 mt-1">
                {
                  scrubStudents.filter(
                    (s) => s.status === 'active' && (s.needsReview || s.matchStatus === 'needs_review')
                  ).length
                }{' '}
                سجل
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h4 className="font-black text-slate-900 text-sm">
              العمليات والسجلات التي تحتاج مراجعة إدارية
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 font-black text-slate-700">
                    <th className="p-2.5">الطالب</th>
                    <th className="p-2.5 text-center">سبب المراجعة</th>
                    <th className="p-2.5 text-center">المدفوع الحالي</th>
                    <th className="p-2.5 text-center">إجراء المراجعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scrubStudents
                    .filter(
                      (s) => s.status === 'active' && (s.needsReview || s.matchStatus === 'needs_review')
                    )
                    .map((s) => (
                      <tr key={s.id}>
                        <td className="p-2.5 font-black text-slate-900">
                          #{s.studentNumber} — {s.fullName}
                        </td>
                        <td className="p-2.5 text-center text-amber-800 font-bold">
                          {s.reviewNote || 'يحتاج تأكيد مطابقة السجل'}
                        </td>
                        <td className="p-2.5 text-center font-black text-emerald-700">
                          {s.verifiedPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await resolveStudentReviewFlag(
                                s.id,
                                'تمت المراجعة والتأكيد من لوحة المشرفين'
                              );
                              setActionBanner({
                                type: res.success ? 'success' : 'error',
                                text: res.message,
                              });
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-black"
                          >
                            اعتماد وإنهاء المراجعة
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Newly Added Students Log */}
      {activeSubTab === 'new_students' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                  <th className="p-3 text-center">الرقم التسلسلي</th>
                  <th className="p-3">اسم الطالب الكامل</th>
                  <th className="p-3 text-center">الشعبة</th>
                  <th className="p-3 text-center">المدفوع الحالي</th>
                  <th className="p-3 text-center">المتبقي</th>
                  <th className="p-3 text-center">تاريخ الإضافة</th>
                  <th className="p-3">أضيف بواسطة</th>
                  <th className="p-3">الملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {newlyAddedStudents.slice(0, 100).map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50">
                    <td className="p-3 text-center font-black text-slate-900">
                      #{stu.studentNumber}
                    </td>
                    <td className="p-3 font-black text-slate-900">{stu.fullName}</td>
                    <td className="p-3 text-center font-bold text-slate-700">
                      {stu.section || 'عام'}
                    </td>
                    <td className="p-3 text-center font-black text-emerald-700">
                      {stu.verifiedPaidIQD.toLocaleString('en-US')} د.ع
                    </td>
                    <td className="p-3 text-center font-black text-amber-700">
                      {stu.remainingBalanceIQD.toLocaleString('en-US')} د.ع
                    </td>
                    <td className="p-3 text-center font-mono text-slate-600">
                      {stu.createdAt}
                    </td>
                    <td className="p-3 font-bold text-slate-800">
                      {stu.addedBy || 'اللجنة التنظيمية'}
                    </td>
                    <td className="p-3 text-slate-600 max-w-xs truncate">
                      {stu.adminNotes || stu.notes || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 5 (Section 10): Immutable Audit Log with Previous & New Values */}
      {activeSubTab === 'modifications_log' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-black text-slate-800">
              سجل التدقيق والحماية المحاسبي غير القابل للتعديل (Audit Log)
            </span>
            <span className="text-[11px] text-slate-500 font-bold">
              يوثق المنفذ، التاريخ، القيمة السابقة، القيمة الجديدة، والسبب
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                  <th className="p-3">نوع العملية</th>
                  <th className="p-3">التفاصيل</th>
                  <th className="p-3">القيمة السابقة / الجديدة</th>
                  <th className="p-3">اسم المنفذ</th>
                  <th className="p-3 text-center">التاريخ والوقت</th>
                  <th className="p-3">السبب الموثق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.slice(0, 120).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 font-black text-slate-900">{log.action}</td>
                    <td className="p-3 text-slate-700 leading-relaxed max-w-md">
                      {log.details}
                    </td>
                    <td className="p-3 text-[11px]">
                      {log.previousValue && (
                        <div className="text-rose-700 font-bold">
                          قبل: {log.previousValue}
                        </div>
                      )}
                      {log.newValue && (
                        <div className="text-emerald-700 font-black">
                          بعد: {log.newValue}
                        </div>
                      )}
                      {!log.previousValue && !log.newValue && (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="p-3 font-bold text-indigo-900">
                      {log.performedBy}
                    </td>
                    <td className="p-3 text-center font-mono text-slate-600">
                      {log.timestamp}
                    </td>
                    <td className="p-3 font-bold text-amber-800">
                      {log.reason || '-'}
                    </td>
                  </tr>
                ))}
                {filteredAuditLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-bold">
                      لا توجد سجلات تعديلات مطابقة للفلاتر المختارة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Announcements Log */}
      {activeSubTab === 'announcements_log' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                  <th className="p-3">عنوان الإعلان</th>
                  <th className="p-3 text-center">نوع الإعلان</th>
                  <th className="p-3 text-center">الحالة</th>
                  <th className="p-3">الناشر</th>
                  <th className="p-3 text-center">تاريخ ووقت النشر</th>
                  <th className="p-3 text-center">حالة إشعار Telegram</th>
                  <th className="p-3 text-center">عدد القراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {announcements.map((ann) => {
                  const typeLabel =
                    ann.audienceType === 'supervisors'
                      ? 'إعلان المشرفين'
                      : ann.audienceType === 'students'
                      ? 'إعلان الطلاب'
                      : 'إعلان عام';
                  return (
                    <tr key={ann.id} className="hover:bg-slate-50">
                      <td className="p-3 font-black text-slate-900">{ann.title}</td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                            ann.audienceType === 'supervisors'
                              ? 'bg-purple-100 text-purple-800'
                              : ann.audienceType === 'students'
                              ? 'bg-teal-100 text-teal-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {typeLabel}
                        </span>
                      </td>
                      <td className="p-3 text-center font-bold">
                        {ann.status === 'draft'
                          ? 'مسودة'
                          : ann.status === 'archived'
                          ? 'مؤرشف'
                          : 'منشور'}
                      </td>
                      <td className="p-3 font-bold text-slate-800">
                        {ann.publisherName || ann.author}
                      </td>
                      <td className="p-3 text-center font-mono text-slate-600">
                        {ann.publishDate || ann.date} {ann.publishTime || ''}
                      </td>
                      <td className="p-3 text-center">
                        {ann.telegramDispatched ? (
                          <span className="text-emerald-700 font-black">
                            تم الإرسال ({ann.telegramSentCount || 0}) / فشل (
                            {ann.telegramFailedCount || 0})
                          </span>
                        ) : (
                          <span className="text-slate-400">داخل الموقع فقط</span>
                        )}
                      </td>
                      <td className="p-3 text-center font-black text-slate-800">
                        {(ann.readBy || []).length} قارئ
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
