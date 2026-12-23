import {loadHistoricalImport} from '../services/rosterClient';
import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  Play,
  Users,
  Wallet,
  FileWarning,
  ArrowUpRight,
  RefreshCw,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  INITIAL_6_BULK_IMPORT_TEXT,
  parseSmartBulkStudentsText,
} from '../services/studentManagement';
import { BulkStudentParsedRow, BulkImportRowDecision } from '../types';

export const SmartBulkStudentImportSection: React.FC = () => {
  const {
    scrubStudents,
    canManageFinances,
    isSuperAdmin,
    executeBulkStudentImport,
  } = useApp();

  // Pre-load the 6 initial students into the textarea for preview (Module 9) — never auto-saves without Admin confirmation!
  const [rawText, setRawText] = useState<string>(INITIAL_6_BULK_IMPORT_TEXT);
  const [defaultFeeIQD, setDefaultFeeIQD] = useState<number>(35000);
  const [parsedRows, setParsedRows] = useState<BulkStudentParsedRow[]>(() => {
    const initial = parseSmartBulkStudentsText({
      rawText: INITIAL_6_BULK_IMPORT_TEXT,
      existingStudents: scrubStudents,
      defaultTotalFeeIQD: 35000,
    });
    return initial.rows;
  });
  const [parseErrors, setParseErrors] = useState<
    Array<{ lineNumber: number; rawLine: string; reason: string }>
  >([]);
  const [hasAnalyzed, setHasAnalyzed] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const handleAnalyzeList = () => {
    setBannerMessage(null);
    if (!rawText.trim()) {
      setParsedRows([]);
      setParseErrors([]);
      setHasAnalyzed(false);
      setBannerMessage({
        type: 'error',
        text: 'يرجى لصق قائمة الطلاب والمدفوعات في الصندوق النصي أولاً قبل الضغط على «تحليل القائمة».',
      });
      return;
    }

    const result = parseSmartBulkStudentsText({
      rawText,
      existingStudents: scrubStudents,
      defaultTotalFeeIQD: defaultFeeIQD,
    });

    setParsedRows(result.rows);
    setParseErrors(result.errors);
    setHasAnalyzed(true);
    setBannerMessage({
      type: 'info',
      text: `تم تحليل القائمة بنجاح: (${result.rows.length}) سجل جاهز للمعاينة والمراجعة، و(${result.errors.length}) سطر غير مفهوم تم فصله.`,
    });
  };

  const handleLoadInitial6List = async() => {
    const data=await loadHistoricalImport().catch(()=>null);
    if(!data){setBannerMessage({type:'error',text:'فتح البيانات القديمة متاح للمدير عند الاتصال بالخادم.'});return}
    const INITIAL_6_BULK_IMPORT_TEXT=data.initial;
    setRawText(INITIAL_6_BULK_IMPORT_TEXT);
    const result = parseSmartBulkStudentsText({
      rawText: INITIAL_6_BULK_IMPORT_TEXT,
      existingStudents: scrubStudents,
      defaultTotalFeeIQD: defaultFeeIQD,
    });
    setParsedRows(result.rows);
    setParseErrors(result.errors);
    setHasAnalyzed(true);
    setBannerMessage({
      type: 'info',
      text: 'تم تحميل قائمة الطلاب الـ 6 الأولية في جدول المعاينة. يرجى مراجعة البيانات ثم الضغط على «اعتماد وإضافة الطلاب» لحفظها.',
    });
  };

  const handleClearList = () => {
    setRawText('');
    setParsedRows([]);
    setParseErrors([]);
    setHasAnalyzed(false);
    setBannerMessage(null);
  };

  const handleChangeRowDecision = (
    rowIndex: number,
    decision: BulkImportRowDecision
  ) => {
    setParsedRows((prev) =>
      prev.map((r) =>
        r.rowIndex === rowIndex ? { ...r, adminDecision: decision } : r
      )
    );
  };

  const handleChangeTargetStudent = (rowIndex: number, targetStudentId: string) => {
    const targetStu = scrubStudents.find((s) => s.id === targetStudentId);
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.rowIndex !== rowIndex) return r;
        return {
          ...r,
          selectedTargetStudentId: targetStudentId,
          assignedSerialNumber: targetStu
            ? targetStu.studentNumber
            : r.assignedSerialNumber,
          matchedExistingStudent: targetStu
            ? {
                id: targetStu.id,
                studentNumber: targetStu.studentNumber,
                fullName: targetStu.fullName,
                currentPaidIQD: targetStu.verifiedPaidIQD,
                section: targetStu.section,
              }
            : r.matchedExistingStudent,
        };
      })
    );
  };

  const handleEditRowField = (
    rowIndex: number,
    field: 'extractedName' | 'paidAmountIQD' | 'extractedNotes',
    value: string | number
  ) => {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.rowIndex !== rowIndex) return r;
        if (field === 'paidAmountIQD') {
          const paid = Math.max(0, Math.round(Number(value) || 0));
          const rem = Math.max(0, r.totalFeeIQD - paid);
          const status =
            paid >= r.totalFeeIQD
              ? 'completed'
              : paid > 0
              ? 'partial'
              : 'unpaid';
          const statusAr =
            status === 'completed'
              ? 'مكتمل'
              : status === 'partial'
              ? 'مدفوع جزئياً'
              : 'غير مدفوع';
          return {
            ...r,
            paidAmountIQD: paid,
            remainingAmountIQD: rem,
            calculatedStatus: status,
            calculatedStatusArabic: statusAr,
          };
        }
        if (field === 'extractedName') {
          return { ...r, extractedName: String(value) };
        }
        return { ...r, extractedNotes: String(value) };
      })
    );
  };

  const summaryStats = useMemo(() => {
    const activeRows = parsedRows.filter((r) => r.adminDecision !== 'skip');
    const newCount = parsedRows.filter((r) => r.adminDecision === 'add_new').length;
    const updateCount = parsedRows.filter(
      (r) => r.adminDecision === 'update_existing'
    ).length;
    const skipCount = parsedRows.filter((r) => r.adminDecision === 'skip').length;
    const totalPaid = activeRows.reduce((s, r) => s + r.paidAmountIQD, 0);
    const totalRem = activeRows.reduce((s, r) => s + r.remainingAmountIQD, 0);
    return {
      activeRowsCount: activeRows.length,
      newCount,
      updateCount,
      skipCount,
      totalPaid,
      totalRem,
    };
  }, [parsedRows]);

  const handleConfirmAndExecute = async () => {
    if (!canManageFinances && !isSuperAdmin) {
      setBannerMessage({
        type: 'error',
        text: 'غير مصرح لك بتنفيذ الإضافة الجماعية للطلاب.',
      });
      return;
    }

    if (parsedRows.length === 0) {
      setBannerMessage({
        type: 'error',
        text: 'لا توجد بيانات محللة لاعتمادها. اضغط على «تحليل القائمة» أولاً.',
      });
      return;
    }

    setIsSubmitting(true);
    setBannerMessage(null);
    try {
      const res = await executeBulkStudentImport(parsedRows);
      if (res.success) {
        setBannerMessage({
          type: 'success',
          text: res.message,
        });
        // Re-analyze so table reflects updated balances immediately
        const refreshed = parseSmartBulkStudentsText({
          rawText,
          existingStudents: scrubStudents,
          defaultTotalFeeIQD: defaultFeeIQD,
        });
        setParsedRows(refreshed.rows);
      } else {
        setBannerMessage({
          type: 'error',
          text: res.message,
        });
      }
    } catch (e: any) {
      setBannerMessage({
        type: 'error',
        text: e?.message || 'حدث خطأ أثناء تنفيذ الإضافة الجماعية.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-slate-900 via-teal-950 to-slate-900 rounded-2xl p-6 text-white border border-teal-500/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>نظام التحليل الذكي ومنع التكرار — MODULE 1 &amp; 9</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <FileSpreadsheet className="w-6 h-6 text-teal-400 shrink-0" />
              <span>إضافة الطلاب جماعياً وتحليل قوائم المدفوعات</span>
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm max-w-3xl leading-relaxed">
              الصق قائمة أسماء الطلاب مع المبالغ المدفوعة والملاحظات بأي صيغة نصية (أرقام عربية أو إنجليزية مثل:{' '}
              <code className="text-amber-300 bg-white/10 px-1.5 py-0.5 rounded">35000</code> أو{' '}
              <code className="text-amber-300 bg-white/10 px-1.5 py-0.5 rounded">٣٥٠٠٠</code> أو{' '}
              <code className="text-amber-300 bg-white/10 px-1.5 py-0.5 rounded">واصل 35 الف</code> أو{' '}
              <code className="text-amber-300 bg-white/10 px-1.5 py-0.5 rounded">- 30000 - بدون كروة</code>
              ). يقوم النظام باستخراج الاسم والمبلغ والملاحظات ومطابقتها مع الـ 244 طالباً لمنع التكرار قبل الحفظ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadInitial6List}
              className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 text-xs font-bold flex items-center gap-2 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              <span>استعادة قائمة الـ 6 طلاب الأولية</span>
            </button>
          </div>
        </div>
      </div>

      {/* Status / Feedback Banner */}
      {bannerMessage && (
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : bannerMessage.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-sky-50 border-sky-300 text-sky-900'
          }`}
        >
          {bannerMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : bannerMessage.type === 'error' ? (
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
          )}
          <div className="text-sm font-bold leading-relaxed flex-1">
            {bannerMessage.text}
          </div>
        </div>
      )}

      {/* Input Box & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-black text-slate-900 text-base">
              1. صندوق إدخال ولصق قائمة الطلاب والمدفوعات
            </h3>
            <p className="text-xs text-slate-500">
              اكتب أو الصق كل طالب في سطر مستقل. الملاحظات مثل «بدون كروة» تُحفظ كملاحظة إدارية دون خصم المبلغ الأساسي تلقائياً.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600 whitespace-nowrap">
              مبلغ الحفلة الكامل للسطر (د.ع):
            </label>
            <input
              type="number"
              value={defaultFeeIQD}
              onChange={(e) =>
                setDefaultFeeIQD(Math.max(1000, Number(e.target.value) || 35000))
              }
              className="w-28 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-black text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={7}
          placeholder="الاسم الثلاثي - المبلغ - الملاحظة"
          className="w-full p-4 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-slate-900 font-bold text-sm leading-relaxed focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
          dir="rtl"
        />

        {/* Required 4 Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleAnalyzeList}
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>تحليل القائمة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleAnalyzeList();
                const previewEl = document.getElementById('smart-bulk-preview-table');
                previewEl?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-all"
            >
              <FileSpreadsheet className="w-4 h-4 text-teal-400" />
              <span>معاينة البيانات</span>
            </button>

            <button
              type="button"
              onClick={handleClearList}
              className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              <span>مسح القائمة</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isSubmitting || parsedRows.length === 0}
            onClick={handleConfirmAndExecute}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-md transition-all"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isSubmitting
                ? 'جاري الاعتماد والحفظ في قاعدة البيانات...'
                : `اعتماد وإضافة الطلاب (${summaryStats.activeRowsCount} سجل)`}
            </span>
          </button>
        </div>
      </div>

      {/* Preview Summary KPI Cards */}
      {hasAnalyzed && (
        <div
          id="smart-bulk-preview-table"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        >
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">إجمالي السطور المحللة</div>
            <div className="text-xl font-black text-slate-900 mt-1">
              {parsedRows.length}
            </div>
          </div>
          <div className="bg-sky-50 p-3.5 rounded-xl border border-sky-200">
            <div className="text-[11px] font-bold text-sky-700">تحديث طلاب موجودين</div>
            <div className="text-xl font-black text-sky-900 mt-1">
              {summaryStats.updateCount}
            </div>
          </div>
          <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
            <div className="text-[11px] font-bold text-emerald-700">إضافة كطلاب جدد</div>
            <div className="text-xl font-black text-emerald-900 mt-1">
              {summaryStats.newCount}
            </div>
          </div>
          <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200">
            <div className="text-[11px] font-bold text-amber-700">سطور متخطاة / مكررة</div>
            <div className="text-xl font-black text-amber-900 mt-1">
              {summaryStats.skipCount}
            </div>
          </div>
          <div className="bg-teal-50 p-3.5 rounded-xl border border-teal-200">
            <div className="text-[11px] font-bold text-teal-700">مجموع المدفوع بالقائمة</div>
            <div className="text-base font-black text-teal-900 mt-1">
              {summaryStats.totalPaid.toLocaleString('en-US')} د.ع
            </div>
          </div>
          <div className="bg-rose-50 p-3.5 rounded-xl border border-rose-200">
            <div className="text-[11px] font-bold text-rose-700">مجموع المتبقي بالقائمة</div>
            <div className="text-base font-black text-rose-900 mt-1">
              {summaryStats.totalRem.toLocaleString('en-US')} د.ع
            </div>
          </div>
        </div>
      )}

      {/* Interactive Preview Table */}
      {parsedRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-teal-400" />
              <h3 className="font-black text-sm sm:text-base">
                2. جدول معاينة البيانات الذكي قبل الحفظ في قاعدة البيانات
              </h3>
            </div>
            <span className="text-xs text-teal-300 font-bold">
              لا يتم حفظ أي سطر إلا بعد الضغط على زر «اعتماد وإضافة الطلاب»
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-black text-slate-700">
                  <th className="p-3 text-center"># التسلسل</th>
                  <th className="p-3">اسم الطالب المستخرج</th>
                  <th className="p-3 text-center">المبلغ المدفوع (د.ع)</th>
                  <th className="p-3 text-center">المتبقي (د.ع)</th>
                  <th className="p-3 text-center">الحالة المحسوبة</th>
                  <th className="p-3">الملاحظات المستخرجة</th>
                  <th className="p-3">نتيجة المطابقة مع السجلات</th>
                  <th className="p-3 text-center">قرار الأدمن قبل الحفظ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {parsedRows.map((row) => {
                  const isSkipped = row.adminDecision === 'skip';
                  return (
                    <tr
                      key={row.rowIndex}
                      className={
                        isSkipped
                          ? 'bg-slate-50/70 opacity-60'
                          : row.matchType === 'similar_existing'
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : row.matchType === 'exact_existing'
                          ? 'bg-sky-50/40 hover:bg-sky-50/70'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="p-3 text-center font-black text-slate-900">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-200 text-slate-900 font-black">
                          #{row.assignedSerialNumber}
                        </span>
                      </td>

                      <td className="p-3 min-w-[190px]">
                        <input
                          type="text"
                          value={row.extractedName}
                          onChange={(e) =>
                            handleEditRowField(
                              row.rowIndex,
                              'extractedName',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-black text-slate-900 bg-white focus:ring-2 focus:ring-teal-500 outline-none"
                        />
                        <div className="text-[10px] text-slate-400 mt-1">
                          السطر الأصلي: {row.rawLine}
                        </div>
                      </td>

                      <td className="p-3 text-center min-w-[125px]">
                        <input
                          type="number"
                          value={row.paidAmountIQD}
                          onChange={(e) =>
                            handleEditRowField(
                              row.rowIndex,
                              'paidAmountIQD',
                              Number(e.target.value)
                            )
                          }
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-emerald-300 font-black text-emerald-800 bg-emerald-50/50 text-center focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </td>

                      <td className="p-3 text-center font-black">
                        <span
                          className={
                            row.remainingAmountIQD === 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {row.remainingAmountIQD.toLocaleString('en-US')} د.ع
                        </span>
                      </td>

                      <td className="p-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-black ${
                            row.calculatedStatus === 'completed'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : row.calculatedStatus === 'partial'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : row.calculatedStatus === 'needs_review'
                              ? 'bg-purple-100 text-purple-800 border border-purple-300'
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}
                        >
                          {row.calculatedStatusArabic}
                        </span>
                      </td>

                      <td className="p-3 min-w-[150px]">
                        <input
                          type="text"
                          value={row.extractedNotes}
                          placeholder="لا توجد ملاحظات"
                          onChange={(e) =>
                            handleEditRowField(
                              row.rowIndex,
                              'extractedNotes',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 bg-white text-xs font-bold focus:ring-2 focus:ring-teal-500 outline-none"
                        />
                      </td>

                      <td className="p-3 min-w-[230px]">
                        {row.matchType === 'exact_existing' &&
                        row.matchedExistingStudent ? (
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1 text-sky-800 font-black text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span>
                                مطابق للسجل #{row.matchedExistingStudent.studentNumber}:{' '}
                                {row.matchedExistingStudent.fullName}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-600">
                              المدفوع المسجل سابقاً:{' '}
                              <b>
                                {row.matchedExistingStudent.currentPaidIQD.toLocaleString(
                                  'en-US'
                                )}{' '}
                                د.ع
                              </b>
                            </div>
                          </div>
                        ) : row.matchType === 'similar_existing' ? (
                          <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1 text-amber-800 font-black text-[11px]">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>تشابه مع سجل رسمي في قاعدة البيانات:</span>
                            </div>
                            {row.similarCandidates.length > 0 && (
                              <select
                                value={row.selectedTargetStudentId || ''}
                                onChange={(e) =>
                                  handleChangeTargetStudent(
                                    row.rowIndex,
                                    e.target.value
                                  )
                                }
                                className="w-full px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-bold text-slate-900"
                              >
                                {row.similarCandidates.map((cand) => (
                                  <option key={cand.id} value={cand.id}>
                                    #{cand.studentNumber} — {cand.fullName} (مدفوع:{' '}
                                    {cand.currentPaidIQD.toLocaleString('en-US')} د.ع)
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ) : row.matchType === 'duplicate_in_batch' ? (
                          <div className="text-rose-700 font-bold text-[11px]">
                            {row.warningMessage}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>طالب جديد (غير موجود مسبقاً)</span>
                          </span>
                        )}
                      </td>

                      <td className="p-3 text-center min-w-[175px]">
                        <select
                          value={row.adminDecision}
                          onChange={(e) =>
                            handleChangeRowDecision(
                              row.rowIndex,
                              e.target.value as BulkImportRowDecision
                            )
                          }
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-black outline-none ${
                            row.adminDecision === 'update_existing'
                              ? 'bg-sky-50 border-sky-300 text-sky-900'
                              : row.adminDecision === 'add_new'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : 'bg-slate-100 border-slate-300 text-slate-600'
                          }`}
                        >
                          {(row.matchedExistingStudent ||
                            row.similarCandidates.length > 0) && (
                            <option value="update_existing">
                              تحديث السجل الموجود (#{row.assignedSerialNumber})
                            </option>
                          )}
                          <option value="add_new">إضافة كطالب جديد مستقل</option>
                          <option value="skip">تخطي هذا السطر</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unparseable / Error Lines Table */}
      {parseErrors.length > 0 && (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-5 space-y-3">
          <div className="flex items-center gap-2 text-rose-900 font-black text-sm">
            <FileWarning className="w-5 h-5 text-rose-600" />
            <span>
              سطور غير مفهومة أو تحتاج تصحيحاً يدوياً ({parseErrors.length} سطر) — تم فصلها حتى لا تفشل العملية الكاملة:
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right bg-white rounded-xl overflow-hidden border border-rose-200 text-xs">
              <thead>
                <tr className="bg-rose-100 text-rose-900 font-black">
                  <th className="p-2.5 w-24 text-center">رقم السطر</th>
                  <th className="p-2.5">النص الأصلي</th>
                  <th className="p-2.5">سبب الفصل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100">
                {parseErrors.map((err) => (
                  <tr key={err.lineNumber}>
                    <td className="p-2.5 text-center font-black text-rose-800">
                      سطر #{err.lineNumber}
                    </td>
                    <td className="p-2.5 font-mono text-slate-800">{err.rawLine}</td>
                    <td className="p-2.5 text-rose-700 font-bold">{err.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
