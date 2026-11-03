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
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportFinancialActivityReportExcelXLS,
  getOfficialGradPaidAmountForStudent,
} from '../services/studentManagement';
import { PaymentEventTarget } from '../types';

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
    isSuperAdmin,
    canManageFinances,
    myPermissions,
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
    'recent_payments' | 'new_students' | 'modifications_log' | 'announcements_log'
  >('recent_payments');

  const canViewFinancialDetails =
    isSuperAdmin || canManageFinances || myPermissions.view_payments_list;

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

  const handleExportFinancialReport = () => {
    const periodLabel =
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

    const xlsContent = exportFinancialActivityReportExcelXLS({
      periodLabel,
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

      {/* Navigation Sub-Tabs for the 4 Activity Logs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('recent_payments')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'recent_payments'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Wallet className="w-4 h-4 text-emerald-400" />
          <span>1. المبالغ المضافة حديثاً ({filteredPayments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('new_students')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'new_students'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <UserPlus className="w-4 h-4 text-sky-400" />
          <span>2. سجل الطلاب الجدد ({newlyAddedStudents.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('modifications_log')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'modifications_log'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileEdit className="w-4 h-4 text-amber-400" />
          <span>3. سجل التعديلات والعمليات ({filteredAuditLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('announcements_log')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
            activeSubTab === 'announcements_log'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Megaphone className="w-4 h-4 text-purple-400" />
          <span>4. سجل الإعلانات المنشورة ({announcements.length})</span>
        </button>
      </div>

      {/* Sub-Tab 1: Recently Added Amounts */}
      {activeSubTab === 'recent_payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                  <th className="p-3">اسم الطالب</th>
                  <th className="p-3 text-center">المبلغ المضاف</th>
                  <th className="p-3 text-center">رقم الدفعة</th>
                  <th className="p-3 text-center">نوع الحفلة</th>
                  <th className="p-3 text-center">المدفوع سابقاً</th>
                  <th className="p-3 text-center">المدفوع الجديد</th>
                  <th className="p-3 text-center">المتبقي</th>
                  <th className="p-3 text-center">التاريخ والوقت</th>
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
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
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
                    <td colSpan={10} className="p-8 text-center text-slate-400 font-bold">
                      لا توجد دفعات مطابقة لمعايير الفلترة الحالية.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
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

      {/* Sub-Tab 3: Modifications & Operations Audit Log */}
      {activeSubTab === 'modifications_log' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                  <th className="p-3">نوع العملية</th>
                  <th className="p-3">التفاصيل والقيم قبل وبعد التعديل</th>
                  <th className="p-3">اسم المنفذ</th>
                  <th className="p-3 text-center">التاريخ والوقت</th>
                  <th className="p-3">السبب الموثق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.slice(0, 120).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 font-black text-slate-900">{log.action}</td>
                    <td className="p-3 text-slate-700 leading-relaxed max-w-xl">
                      {log.details}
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
                    <td colSpan={5} className="p-8 text-center text-slate-400 font-bold">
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
