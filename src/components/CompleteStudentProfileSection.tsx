import React, { useState, useMemo } from 'react';
import {
  UserCheck,
  Search,
  Download,
  FileSpreadsheet,
  Printer,
  Edit3,
  Save,
  PlusCircle,
  Bell,
  Send,
  Trash2,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  Wallet,
  Phone,
  Mail,
  Award,
  Image as ImageIcon,
  X,
  History,
  MessageSquare,
  Link2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getInstallmentsBreakdownForStudent,
  getOfficialGradPaidAmountForStudent,
  getUnifiedPaymentStatusArabic,
  exportCompleteStudentProfilesCSV,
  exportCompleteStudentProfilesExcelXLS,
} from '../services/studentManagement';
import { ScrubStudent, PaymentEventTarget, StudentPayment } from '../types';

export const CompleteStudentProfileSection: React.FC = () => {
  const {
    scrubStudents,
    studentPayments,
    savedDesigns,
    receiptSubmissions,
    isSuperAdmin,
    canManageFinances,
    myPermissions,
    updateCompleteStudentProfile,
    addStudentPayment,
    editStudentPayment,
    voidStudentPayment,
    createTelegramLinkCodeForUser,
    linkTelegramAccountWithChatId,
    sendTargetedTelegramNotification,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [scrubStatusFilter, setScrubStatusFilter] = useState('all');
  const [telegramFilter, setTelegramFilter] = useState('all');

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null
  );
  const [activeProfileTab, setActiveProfileTab] = useState<
    | 'personal_academic'
    | 'graduation_sash'
    | 'financial_installments'
    | 'telegram_comm'
    | 'photos_attachments'
  >('financial_installments');
  const [selectedPartyTab, setSelectedPartyTab] =
    useState<PaymentEventTarget>('scrub_night');

  // Edit profile state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState<Partial<ScrubStudent>>({});
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add / Edit Installment Modal State
  const [paymentModal, setPaymentModal] = useState<{
    mode: 'add' | 'edit';
    installmentNumber: number;
    eventTarget: PaymentEventTarget;
    existingPayment?: StudentPayment;
    amountIQD: number;
    date: string;
    notes: string;
    reason: string;
  } | null>(null);

  // Direct Notification State
  const [directMessageTitle, setDirectMessageTitle] = useState(
    'تنبيه من اللجنة التنظيمية والمالية — دفعة 2027'
  );
  const [directMessageBody, setDirectMessageBody] = useState('');
  const [manualChatIdInput, setManualChatIdInput] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);

  const canEdit = isSuperAdmin || canManageFinances;
  const canViewFinances =
    isSuperAdmin || canManageFinances || myPermissions.view_payments_list;

  const activeStudents = useMemo(
    () =>
      scrubStudents
        .filter((s) => s.status === 'active')
        .sort((a, b) => a.studentNumber - b.studentNumber),
    [scrubStudents]
  );

  const filteredStudents = useMemo(() => {
    return activeStudents.filter((stu) => {
      if (sectionFilter !== 'all' && (stu.section || '') !== sectionFilter) {
        return false;
      }
      if (scrubStatusFilter !== 'all') {
        if (scrubStatusFilter === 'completed' && stu.paymentStatus !== 'completed')
          return false;
        if (
          scrubStatusFilter === 'partial' &&
          stu.paymentStatus !== 'deposit' &&
          stu.paymentStatus !== 'partial'
        )
          return false;
        if (scrubStatusFilter === 'unpaid' && stu.paymentStatus !== 'unpaid')
          return false;
      }
      if (telegramFilter !== 'all') {
        const isSub = stu.telegramSubStatus === 'active' || Boolean(stu.telegramChatId);
        if (telegramFilter === 'subscribed' && !isSub) return false;
        if (telegramFilter === 'unsubscribed' && isSub) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = stu.fullName.toLowerCase().includes(q);
        const matchNum = String(stu.studentNumber) === q || `#${stu.studentNumber}` === q;
        const matchPhone = (stu.phone || '').includes(q);
        const matchNotes = (stu.adminNotes || stu.notes || '')
          .toLowerCase()
          .includes(q);
        if (!matchName && !matchNum && !matchPhone && !matchNotes) return false;
      }
      return true;
    });
  }, [
    activeStudents,
    sectionFilter,
    scrubStatusFilter,
    telegramFilter,
    searchQuery,
  ]);

  const selectedStudent = useMemo(
    () => activeStudents.find((s) => s.id === selectedStudentId) || null,
    [activeStudents, selectedStudentId]
  );

  const handleOpenStudentProfile = (
    stu: ScrubStudent,
    defaultTab: typeof activeProfileTab = 'financial_installments'
  ) => {
    setSelectedStudentId(stu.id);
    setActiveProfileTab(defaultTab);
    setIsEditingProfile(false);
    setFeedbackBanner(null);
    setGeneratedCode(null);
    setManualChatIdInput(stu.telegramChatId || '');
    setProfileForm({
      fullName: stu.fullName,
      section: stu.section || 'الشعبة A',
      phone: stu.phone || '',
      linkedUserEmail: stu.linkedUserEmail || '',
      institutionalStudentId: stu.institutionalStudentId || '',
      avatarUrl: stu.avatarUrl || '',
      graduationPhotoUrl: stu.graduationPhotoUrl || '',
      adminNotes: stu.adminNotes || stu.notes || '',
      academicStage: stu.academicStage || 'المرحلة الثانية',
      studyType: stu.studyType || 'morning',
      graduationEligibility: stu.graduationEligibility || 'eligible',
      graduationYear: String(stu.graduationYear || '2027'),
      participatingScrubParty: stu.participatingScrubParty !== false,
      participatingOfficialGrad: stu.participatingOfficialGrad !== false,
      gownAndSashStatus: stu.gownAndSashStatus || 'not_received',
      sashText: stu.sashText || '',
      committeeNotes: stu.committeeNotes || '',
      totalFeeIQD: stu.totalFeeIQD || 35000,
      officialGradTotalFeeIQD: stu.officialGradTotalFeeIQD || 50000,
    });
  };

  const handleSaveProfileEdits = async () => {
    if (!selectedStudent) return;
    const res = await updateCompleteStudentProfile(
      selectedStudent.id,
      profileForm
    );
    if (res.success) {
      setIsEditingProfile(false);
      setFeedbackBanner({ type: 'success', text: res.message });
    } else {
      setFeedbackBanner({ type: 'error', text: res.message });
    }
  };

  const handleSavePaymentModal = async () => {
    if (!selectedStudent || !paymentModal) return;

    if (paymentModal.mode === 'add') {
      const res = await addStudentPayment({
        studentId: selectedStudent.id,
        amountIQD: paymentModal.amountIQD,
        paymentMethod: 'cash',
        eventTarget: paymentModal.eventTarget,
        installmentNumber: paymentModal.installmentNumber,
        date: paymentModal.date,
        notes: paymentModal.notes,
        isVerified: true,
      });
      if (res.success) {
        setFeedbackBanner({ type: 'success', text: res.message });
        setPaymentModal(null);
      } else {
        setFeedbackBanner({ type: 'error', text: res.message });
      }
    } else if (paymentModal.mode === 'edit' && paymentModal.existingPayment) {
      const res = await editStudentPayment({
        paymentId: paymentModal.existingPayment.id,
        amountIQD: paymentModal.amountIQD,
        date: paymentModal.date,
        paymentMethod: paymentModal.existingPayment.paymentMethod || 'cash',
        installmentNumber: paymentModal.installmentNumber,
        notes: paymentModal.notes,
        reason: paymentModal.reason || 'تعديل إداري من ملف الطالب الشامل',
      });
      if (res.success) {
        setFeedbackBanner({ type: 'success', text: res.message });
        setPaymentModal(null);
      } else {
        setFeedbackBanner({ type: 'error', text: res.message });
      }
    }
  };

  const handleVoidInstallment = async (pay: StudentPayment) => {
    if (!canEdit) return;
    const reason = window.prompt(
      `يرجى كتابة سبب إلغاء/حذف الوصل رقم (${pay.receiptNumber}) بقيمة ${pay.amountIQD.toLocaleString()} د.ع لتوثيقه في سجل التدقيق:`,
      'تصحيح خطأ إدخال مالي'
    );
    if (reason === null) return;
    const res = await voidStudentPayment(pay.id, reason);
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleExportAllExcel = () => {
    const xls = exportCompleteStudentProfilesExcelXLS(
      activeStudents,
      studentPayments
    );
    const blob = new Blob([xls], {
      type: 'application/vnd.ms-excel;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ملفات_الطلاب_الشاملة_دفعة_2027_${new Date().toISOString().split('T')[0]}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllCSV = () => {
    const csv = exportCompleteStudentProfilesCSV(
      activeStudents,
      studentPayments
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ملفات_الطلاب_الشاملة_دفعة_2027_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintSingleStudentProfile = (stu: ScrubStudent) => {
    const scrubInst = getInstallmentsBreakdownForStudent(
      stu.id,
      studentPayments,
      'scrub_night'
    );
    const gradInst = getInstallmentsBreakdownForStudent(
      stu.id,
      studentPayments,
      'official_grad'
    );

    const html = `<html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8" />
        <title>ملف الطالب الشامل — ${stu.fullName}</title>
      </head>
      <body style="font-family:'Cairo','Segoe UI',Tahoma,sans-serif;padding:24px;color:#0f172a;">
        <h2 style="text-align:center;border-bottom:2px solid #0d9488;padding-bottom:12px;">بطاقة الملف الشامل للطالب — تخرج دفعة التمريض 2027</h2>
        <p><b>الرقم التسلسلي:</b> #${stu.studentNumber} | <b>الاسم الكامل:</b> ${stu.fullName} | <b>الشعبة:</b> ${stu.section || '-'}</p>
        <p><b>الدراسة:</b> ${stu.studyType === 'evening' ? 'مسائي' : 'صباحي'} | <b>حالة التخرج:</b> ${stu.graduationEligibility === 'postponed' ? 'مؤجل' : 'مؤهل للتخرج'} | <b>نص الوشاح:</b> ${stu.sashText || '-'}</p>
        <h3>أولاً: السجل المالي لحفلة السكراب (المطلوب: ${(stu.totalFeeIQD || 35000).toLocaleString()} د.ع)</h3>
        <p><b>إجمالي المدفوع:</b> ${scrubInst.totalVerifiedIQD.toLocaleString()} د.ع | <b>المتبقي:</b> ${stu.remainingBalanceIQD.toLocaleString()} د.ع | <b>الحالة:</b> ${getUnifiedPaymentStatusArabic(stu)}</p>
        <table border="1" cellpadding="6" style="border-collapse:collapse;width:100%;text-align:center;">
          <tr style="background:#f1f5f9;"><th>الدفعة</th><th>المبلغ (د.ع)</th><th>التاريخ</th><th>رقم الوصل</th><th>المسجل</th><th>ملاحظات</th></tr>
          ${scrubInst.slots
            .map(
              (sl) =>
                `<tr><td>${sl.labelArabic}</td><td>${sl.amountIQD.toLocaleString()}</td><td>${sl.date}</td><td>${sl.receiptNumber}</td><td>${sl.recordedBy}</td><td>${sl.notes || '-'}</td></tr>`
            )
            .join('')}
        </table>
        <h3 style="margin-top:20px;">ثانياً: السجل المالي للحفلة الرسمية (منفصل تماماً)</h3>
        <p><b>المدفوع للحفلة الرسمية:</b> ${gradInst.totalVerifiedIQD.toLocaleString()} د.ع</p>
        <p style="margin-top:24px;font-size:12px;color:#64748b;">تاريخ استخراج البطاقة: ${new Date().toLocaleString('ar-IQ')}</p>
      </body>
    </html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `بطاقة_الطالب_${stu.studentNumber}_${stu.fullName.replace(/\s+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Top Header */}
      <div className="bg-gradient-to-l from-slate-900 via-teal-950 to-slate-900 rounded-2xl p-6 text-white border border-teal-500/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-bold">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>ملف شامل لكل طالب + نظام الدفعات الأربع — MODULE 2 &amp; 11</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2.5">
              <UserCheck className="w-6 h-6 text-teal-400" />
              <span>بيانات الطلاب والملف المالي والأكاديمي الشامل</span>
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm max-w-3xl">
              إدارة متكاملة لملف كل طالب (البيانات الشخصية، الأكاديمية، التخرج والوشاح، 4 دفعات مستقلة لحفلة السكراب و4 دفعات مستقلة للحفلة الرسمية، ربط Telegram، والمرفقات).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAllExcel}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-md transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel (.xls)</span>
            </button>
            <button
              type="button"
              onClick={handleExportAllCSV}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all"
            >
              <Download className="w-4 h-4 text-teal-400" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالاسم، الرقم التسلسلي، الهاتف، أو الملاحظات..."
            className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-xs font-bold outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
        >
          <option value="all">جميع الشعب الدراسية ({activeStudents.length})</option>
          <option value="الشعبة A">الشعبة A</option>
          <option value="الشعبة B">الشعبة B</option>
          <option value="الشعبة C">الشعبة C</option>
          <option value="الشعبة D">الشعبة D</option>
          <option value="مضاف حديثاً">مضاف حديثاً</option>
        </select>

        <select
          value={scrubStatusFilter}
          onChange={(e) => setScrubStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
        >
          <option value="all">جميع حالات دفع حفلة السكراب</option>
          <option value="completed">مكتمل (35,000 د.ع)</option>
          <option value="partial">مدفوع جزئياً / عربون</option>
          <option value="unpaid">غير مدفوع (0 د.ع)</option>
        </select>

        <select
          value={telegramFilter}
          onChange={(e) => setTelegramFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
        >
          <option value="all">جميع حالات اشتراك Telegram</option>
          <option value="subscribed">مشترك في بوت Telegram</option>
          <option value="unsubscribed">غير مربوط بعد</option>
        </select>
      </div>

      {/* Students Table with 4 Installments Preview */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white font-black text-[11px]">
                <th className="p-3 text-center">#</th>
                <th className="p-3">اسم الطالب والشعبة</th>
                {canViewFinances && (
                  <>
                    <th className="p-3 text-center">الدفعة 1</th>
                    <th className="p-3 text-center">الدفعة 2</th>
                    <th className="p-3 text-center">الدفعة 3</th>
                    <th className="p-3 text-center">الدفعة 4</th>
                    <th className="p-3 text-center">إجمالي مدفوع السكراب</th>
                    <th className="p-3 text-center">المتبقي</th>
                  </>
                )}
                <th className="p-3 text-center">حالة السكراب</th>
                <th className="p-3 text-center">Telegram</th>
                <th className="p-3">الملاحظات</th>
                <th className="p-3 text-center">إجراءات الملف الشامل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((stu) => {
                const scrubInst = getInstallmentsBreakdownForStudent(
                  stu.id,
                  studentPayments,
                  'scrub_night'
                );
                const statusAr = getUnifiedPaymentStatusArabic(stu);
                const isTgLinked =
                  stu.telegramSubStatus === 'active' || Boolean(stu.telegramChatId);

                return (
                  <tr key={stu.id} className="hover:bg-slate-50/90 transition-colors">
                    <td className="p-3 text-center font-black text-slate-900">
                      #{stu.studentNumber}
                    </td>
                    <td className="p-3">
                      <div className="font-black text-slate-900">{stu.fullName}</div>
                      <div className="text-[10px] text-slate-500 font-bold">
                        {stu.section || 'عام'} •{' '}
                        {stu.studyType === 'evening' ? 'مسائي' : 'صباحي'}
                      </div>
                    </td>

                    {canViewFinances && (
                      <>
                        {scrubInst.slots.map((slot) => (
                          <td key={slot.installmentNumber} className="p-3 text-center">
                            {slot.isPaid ? (
                              <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-black">
                                {slot.amountIQD.toLocaleString('en-US')}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        ))}
                        <td className="p-3 text-center font-black text-emerald-700">
                          {stu.verifiedPaidIQD.toLocaleString('en-US')} د.ع
                        </td>
                        <td className="p-3 text-center font-black text-amber-700">
                          {stu.remainingBalanceIQD.toLocaleString('en-US')} د.ع
                        </td>
                      </>
                    )}

                    <td className="p-3 text-center">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                          stu.paymentStatus === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : stu.paymentStatus === 'deposit' ||
                              stu.paymentStatus === 'partial'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {statusAr}
                      </span>
                    </td>

                    <td className="p-3 text-center">
                      {isTgLinked ? (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-black">
                          مربوط ✅
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[10px] font-bold">
                          غير مربوط
                        </span>
                      )}
                    </td>

                    <td className="p-3 text-slate-600 max-w-[160px] truncate">
                      {stu.adminNotes || stu.notes || '-'}
                    </td>

                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenStudentProfile(stu, 'financial_installments')
                          }
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-black transition-all"
                        >
                          الملف الشامل والدفعات
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintSingleStudentProfile(stu)}
                          title="طباعة وتحميل بطاقة الطالب"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          <Printer className="w-3.5 h-3.5" />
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

      {/* COMPLETE STUDENT PROFILE MODAL (MODULE 11 & MODULE 2) */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
            dir="rtl"
          >
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center font-black text-teal-300 text-lg">
                  #{selectedStudent.studentNumber}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    {selectedStudent.fullName}
                  </h3>
                  <p className="text-xs text-slate-300 font-bold">
                    {selectedStudent.section || 'الشعبة العامة'} •{' '}
                    {selectedStudent.studyType === 'evening'
                      ? 'الدراسة المسائية'
                      : 'الدراسة الصباحية'}{' '}
                    • دفعة التمريض 2027
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingProfile(!isEditingProfile);
                      if (!isEditingProfile) {
                        setActiveProfileTab('personal_academic');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEditingProfile ? 'إلغاء التعديل' : 'تعديل البيانات'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePrintSingleStudentProfile(selectedStudent)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-teal-400" />
                  <span>طباعة ملف الطالب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudentId(null)}
                  className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {feedbackBanner && (
              <div
                className={`px-5 py-3 text-xs font-black flex items-center justify-between ${
                  feedbackBanner.type === 'success'
                    ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
                    : 'bg-rose-50 text-rose-900 border-b border-rose-200'
                }`}
              >
                <span>{feedbackBanner.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedbackBanner(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Profile Navigation Tabs */}
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveProfileTab('financial_installments')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  activeProfileTab === 'financial_installments'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>البيانات المالية والدفعات الـ 4</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveProfileTab('personal_academic')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  activeProfileTab === 'personal_academic'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>البيانات الشخصية والأكاديمية</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveProfileTab('graduation_sash')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  activeProfileTab === 'graduation_sash'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>بيانات التخرج والوشاح</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveProfileTab('telegram_comm')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  activeProfileTab === 'telegram_comm'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>التواصل وإشعارات Telegram</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveProfileTab('photos_attachments')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  activeProfileTab === 'photos_attachments'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>الصور والوصولات والمرفقات</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* TAB 1: FINANCIAL DATA & 4 INSTALLMENTS (SCRUB vs OFFICIAL GRADUATION) */}
              {activeProfileTab === 'financial_installments' && (
                <div className="space-y-5">
                  {/* Party Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-2 rounded-2xl">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPartyTab('scrub_night')}
                        className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                          selectedPartyTab === 'scrub_night'
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        🩺 سجل دفعات حفلة السكراب (35,000 د.ع)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPartyTab('official_grad')}
                        className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                          selectedPartyTab === 'official_grad'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        🎓 سجل دفعات الحفلة الرسمية (منفصل 100%)
                      </button>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const inst = getInstallmentsBreakdownForStudent(
                            selectedStudent.id,
                            studentPayments,
                            selectedPartyTab
                          );
                          const nextSlot =
                            inst.slots.find((s) => !s.isPaid)?.installmentNumber ||
                            inst.slots.length + inst.extraPayments.length + 1;
                          setPaymentModal({
                            mode: 'add',
                            installmentNumber: nextSlot,
                            eventTarget: selectedPartyTab,
                            amountIQD:
                              selectedPartyTab === 'scrub_night'
                                ? Math.min(15000, selectedStudent.remainingBalanceIQD || 35000)
                                : 15000,
                            date: new Date().toISOString().split('T')[0],
                            notes: '',
                            reason: '',
                          });
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>إضافة دفعة جديدة</span>
                      </button>
                    )}
                  </div>

                  {(() => {
                    const instData = getInstallmentsBreakdownForStudent(
                      selectedStudent.id,
                      studentPayments,
                      selectedPartyTab
                    );
                    const totalFee =
                      selectedPartyTab === 'official_grad'
                        ? selectedStudent.officialGradTotalFeeIQD || 50000
                        : selectedStudent.totalFeeIQD || 35000;
                    const paid = instData.totalVerifiedIQD;
                    const rem = Math.max(0, totalFee - paid);

                    return (
                      <>
                        {/* Financial KPI Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] font-bold text-slate-500">
                              المبلغ الكامل المطلوب
                            </div>
                            <div className="text-base font-black text-slate-900 mt-1">
                              {totalFee.toLocaleString('en-US')} د.ع
                            </div>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                            <div className="text-[11px] font-bold text-emerald-700">
                              إجمالي المدفوع المعتمد
                            </div>
                            <div className="text-base font-black text-emerald-900 mt-1">
                              {paid.toLocaleString('en-US')} د.ع
                            </div>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                            <div className="text-[11px] font-bold text-amber-700">
                              المبلغ المتبقي
                            </div>
                            <div className="text-base font-black text-amber-900 mt-1">
                              {rem.toLocaleString('en-US')} د.ع
                            </div>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200">
                            <div className="text-[11px] font-bold text-sky-700">
                              تاريخ آخر دفعة
                            </div>
                            <div className="text-sm font-black text-sky-900 mt-1">
                              {instData.lastPaymentDate}
                            </div>
                          </div>
                        </div>

                        {/* 4 Structured Installments Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {instData.slots.map((slot) => (
                            <div
                              key={slot.installmentNumber}
                              className={`p-4 rounded-2xl border transition-all ${
                                slot.isPaid
                                  ? 'bg-emerald-50/40 border-emerald-300'
                                  : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-black text-sm text-slate-900">
                                  {slot.labelArabic}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                                    slot.isPaid
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}
                                >
                                  {slot.isPaid
                                    ? `${slot.amountIQD.toLocaleString('en-US')} د.ع`
                                  : 'غير مدفوعة بعد'}
                                </span>
                              </div>

                              {slot.isPaid && slot.payment ? (
                                <div className="space-y-1.5 text-xs text-slate-700">
                                  <div className="flex justify-between">
                                    <span className="text-slate-500">رقم الوصل:</span>
                                    <span className="font-mono font-bold">
                                      {slot.receiptNumber}
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-500">التاريخ والوقت:</span>
                                    <span className="font-mono">
                                      {slot.date} {slot.time}
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-500">المسجل:</span>
                                    <span className="font-bold">{slot.recordedBy}</span>
                                  </div>
                                  {slot.notes && (
                                    <div className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600">
                                      ملاحظة: {slot.notes}
                                    </div>
                                  )}

                                  {slot.payment.editHistory &&
                                    slot.payment.editHistory.length > 0 && (
                                      <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                                        <div className="font-black flex items-center gap-1">
                                          <History className="w-3 h-3" />
                                          <span>سجل التعديلات ({slot.payment.editHistory.length}):</span>
                                        </div>
                                        {slot.payment.editHistory.slice(-2).map((eh, idx) => (
                                          <div key={idx}>
                                            • من {eh.previousAmountIQD.toLocaleString()} إلى{' '}
                                            {eh.newAmountIQD.toLocaleString()} د.ع بواسطة{' '}
                                            {eh.editedBy} ({eh.reason || ''})
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                  {canEdit && (
                                    <div className="flex items-center gap-2 pt-2 border-t border-emerald-200/60">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPaymentModal({
                                            mode: 'edit',
                                            installmentNumber: slot.installmentNumber,
                                            eventTarget: selectedPartyTab,
                                            existingPayment: slot.payment,
                                            amountIQD: slot.amountIQD,
                                            date: slot.date,
                                            notes: slot.notes,
                                            reason: '',
                                          })
                                        }
                                        className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-[11px]"
                                      >
                                        تعديل الدفعة
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          slot.payment && handleVoidInstallment(slot.payment)
                                        }
                                        className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px]"
                                      >
                                        حذف/إلغاء الدفعة
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="pt-2">
                                  {canEdit ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPaymentModal({
                                          mode: 'add',
                                          installmentNumber: slot.installmentNumber,
                                          eventTarget: selectedPartyTab,
                                          amountIQD: Math.min(10000, rem || 10000),
                                          date: new Date().toISOString().split('T')[0],
                                          notes: '',
                                          reason: '',
                                        })
                                      }
                                      className="w-full py-2 rounded-xl border border-dashed border-teal-400 text-teal-700 hover:bg-teal-50 text-xs font-black flex items-center justify-center gap-1.5"
                                    >
                                      <PlusCircle className="w-3.5 h-3.5" />
                                      <span>تسجيل {slot.labelArabic}</span>
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      لم يتم تسجيل هذه الدفعة بعد.
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* TAB 2: PERSONAL & ACADEMIC DATA */}
              {activeProfileTab === 'personal_academic' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        الاسم الكامل للطالب
                      </label>
                      <input
                        type="text"
                        disabled={!isEditingProfile}
                        value={profileForm.fullName || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, fullName: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        الشعبة / القسم الدراسي
                      </label>
                      <input
                        type="text"
                        disabled={!isEditingProfile}
                        value={profileForm.section || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, section: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        رقم الهاتف (اختياري)
                      </label>
                      <input
                        type="text"
                        disabled={!isEditingProfile}
                        value={profileForm.phone || ''}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, phone: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        نوع الدراسة
                      </label>
                      <select
                        disabled={!isEditingProfile}
                        value={profileForm.studyType || 'morning'}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            studyType: e.target.value as any,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      >
                        <option value="morning">صباحي</option>
                        <option value="evening">مسائي</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        حالة التخرج (الأهلية)
                      </label>
                      <select
                        disabled={!isEditingProfile}
                        value={profileForm.graduationEligibility || 'eligible'}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            graduationEligibility: e.target.value as any,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      >
                        <option value="eligible">مؤهل للتخرج (دفعة 2027)</option>
                        <option value="postponed">مؤجل</option>
                        <option value="under_review">قيد التدقيق</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        معرف الطالب الأكاديمي
                      </label>
                      <input
                        type="text"
                        disabled={!isEditingProfile}
                        value={profileForm.institutionalStudentId || ''}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            institutionalStudentId: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1">
                      ملاحظات الإدارة حول الطالب
                    </label>
                    <textarea
                      rows={3}
                      disabled={!isEditingProfile}
                      value={profileForm.adminNotes || ''}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          adminNotes: e.target.value,
                          notes: e.target.value,
                        })
                      }
                      className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                    />
                  </div>

                  {isEditingProfile && (
                    <button
                      type="button"
                      onClick={handleSaveProfileEdits}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-2"
                    >
                      <Save className="w-4 h-4" />
                      <span>حفظ التعديلات في قاعدة البيانات</span>
                    </button>
                  )}
                </div>
              )}

              {/* TAB 3: GRADUATION & SASH DATA */}
              {activeProfileTab === 'graduation_sash' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        المشاركة في حفلة السكراب
                      </label>
                      <select
                        disabled={!isEditingProfile}
                        value={
                          profileForm.participatingScrubParty === false ? 'no' : 'yes'
                        }
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            participatingScrubParty: e.target.value === 'yes',
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      >
                        <option value="yes">مشارك</option>
                        <option value="no">غير مشارك</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        المشاركة في الحفلة الرسمية
                      </label>
                      <select
                        disabled={!isEditingProfile}
                        value={
                          profileForm.participatingOfficialGrad === false
                            ? 'no'
                            : 'yes'
                        }
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            participatingOfficialGrad: e.target.value === 'yes',
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      >
                        <option value="yes">مشارك</option>
                        <option value="no">غير مشارك</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 mb-1">
                        حالة استلام الروب والوشاح
                      </label>
                      <select
                        disabled={!isEditingProfile}
                        value={profileForm.gownAndSashStatus || 'not_received'}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            gownAndSashStatus: e.target.value as any,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                      >
                        <option value="not_received">لم يستلم بعد</option>
                        <option value="in_preparation">قيد التطريز والتجهيز</option>
                        <option value="received">تم الاستلام ✅</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1">
                      النص المكتوب على وشاح التخرج (اختياري)
                    </label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      placeholder="مثال: الممرض الجامعي / الممرضة الفنية — دفعة 2027"
                      value={profileForm.sashText || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, sashText: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1">
                      ملاحظات لجنة التخرج والوشاح
                    </label>
                    <textarea
                      rows={2}
                      disabled={!isEditingProfile}
                      value={profileForm.committeeNotes || ''}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          committeeNotes: e.target.value,
                        })
                      }
                      className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                    />
                  </div>

                  {isEditingProfile && (
                    <button
                      type="button"
                      onClick={handleSaveProfileEdits}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-2"
                    >
                      <Save className="w-4 h-4" />
                      <span>حفظ بيانات التخرج والوشاح</span>
                    </button>
                  )}
                </div>
              )}

              {/* TAB 4: TELEGRAM LINKING & DIRECT NOTIFICATION */}
              {activeProfileTab === 'telegram_comm' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-black text-sky-950 text-sm">
                          ربط حساب Telegram الخاص بالطالب
                        </h4>
                        <p className="text-xs text-sky-800">
                          حالة الاشتراك الحالية:{' '}
                          <b>
                            {selectedStudent.telegramChatId
                              ? `مربوط بنجاح (Chat ID: ${selectedStudent.telegramChatId})`
                              : 'غير مربوط بعد'}
                          </b>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const rec = await createTelegramLinkCodeForUser({
                            userId: selectedStudent.linkedUserId || selectedStudent.id,
                            userName: selectedStudent.fullName,
                            userRole: 'student',
                            studentId: selectedStudent.id,
                            studentNumber: selectedStudent.studentNumber,
                          });
                          setGeneratedCode(rec.code);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black"
                      >
                        توليد رمز ربط آمن (NUR-XXXXXX)
                      </button>
                    </div>

                    {generatedCode && (
                      <div className="p-3 rounded-xl bg-white border border-sky-300 text-xs font-bold text-slate-800">
                        رمز الربط المؤقت للطالب (صالح لمدة 24 ساعة):{' '}
                        <code className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-black text-sm">
                          {generatedCode}
                        </code>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                      <input
                        type="text"
                        value={manualChatIdInput}
                        onChange={(e) => setManualChatIdInput(e.target.value)}
                        placeholder="أدخل معرف المحادثة الرقمي (Chat ID) للطالب لربطه مباشرة..."
                        className="flex-1 w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await linkTelegramAccountWithChatId({
                            chatId: manualChatIdInput,
                            userId: selectedStudent.linkedUserId || selectedStudent.id,
                            userName: selectedStudent.fullName,
                            userRole: 'student',
                            studentId: selectedStudent.id,
                            studentNumber: selectedStudent.studentNumber,
                            linkCodeUsed: generatedCode || undefined,
                          });
                          setFeedbackBanner({
                            type: res.success ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black whitespace-nowrap"
                      >
                        ربط معرف المحادثة بالطالب
                      </button>
                    </div>
                  </div>

                  {/* Send Direct Notification */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                    <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                      <Send className="w-4 h-4 text-teal-600" />
                      <span>إرسال إشعار مباشر لهذا الطالب عبر Telegram</span>
                    </h4>
                    <input
                      type="text"
                      value={directMessageTitle}
                      onChange={(e) => setDirectMessageTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                    <textarea
                      rows={3}
                      value={directMessageBody}
                      onChange={(e) => setDirectMessageBody(e.target.value)}
                      placeholder={`اكتب رسالة خاصة للطالب ${selectedStudent.fullName}...`}
                      className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!directMessageBody.trim()) return;
                        const res = await sendTargetedTelegramNotification({
                          title: directMessageTitle,
                          messageText: `📢 <b>${directMessageTitle}</b>\n👤 الطالب: ${selectedStudent.fullName}\n\n${directMessageBody}`,
                          targetAudience: 'individual',
                          targetStudentId: selectedStudent.id,
                          targetChatIdOverride:
                            selectedStudent.telegramChatId || manualChatIdInput || undefined,
                        });
                        setFeedbackBanner({
                          type: res.success ? 'success' : 'error',
                          text: res.message,
                        });
                        if (res.success) setDirectMessageBody('');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black flex items-center gap-2"
                    >
                      <Send className="w-4 h-4" />
                      <span>إرسال الإشعار للطالب الآن</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 5: PHOTOS & ATTACHMENTS */}
              {activeProfileTab === 'photos_attachments' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                      <h4 className="font-black text-xs text-slate-800">
                        وصولات الدفع المرفوعة للطالب
                      </h4>
                      {receiptSubmissions.filter(
                        (r) => r.studentId === selectedStudent.id
                      ).length === 0 ? (
                        <p className="text-xs text-slate-400">
                          لا توجد وصولات مرفوعة إلكترونياً لهذا الطالب.
                        </p>
                      ) : (
                        receiptSubmissions
                          .filter((r) => r.studentId === selectedStudent.id)
                          .map((r) => (
                            <div
                              key={r.id}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex justify-between"
                            >
                              <span className="font-bold">
                                {r.amountIQD.toLocaleString()} د.ع ({r.transactionDate})
                              </span>
                              <span className="font-black text-teal-700">
                                {r.status}
                              </span>
                            </div>
                          ))
                      )}
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                      <h4 className="font-black text-xs text-slate-800">
                        تصاميم التخرج المحفوظة للطالب
                      </h4>
                      {savedDesigns.filter(
                        (d) => d.userId === selectedStudent.linkedUserId
                      ).length === 0 ? (
                        <p className="text-xs text-slate-400">
                          لا توجد تصاميم محفوظة مرتبطة بهذا الطالب حالياً.
                        </p>
                      ) : (
                        savedDesigns
                          .filter((d) => d.userId === selectedStudent.linkedUserId)
                          .map((d) => (
                            <div
                              key={d.id}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold"
                            >
                              {d.customTitle} — {d.sashText}
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Add / Edit Payment Sub-Modal */}
            {paymentModal && (
              <div className="fixed inset-0 z-60 bg-slate-950/60 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
                  <h4 className="font-black text-slate-900 text-base">
                    {paymentModal.mode === 'add'
                      ? `تسجيل الدفعة رقم (${paymentModal.installmentNumber})`
                      : `تعديل الدفعة رقم (${paymentModal.installmentNumber})`}{' '}
                    —{' '}
                    {paymentModal.eventTarget === 'official_grad'
                      ? 'الحفلة الرسمية'
                      : 'حفلة السكراب'}
                  </h4>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        مبلغ الدفعة (بالدينار العراقي)
                      </label>
                      <input
                        type="number"
                        value={paymentModal.amountIQD}
                        onChange={(e) =>
                          setPaymentModal({
                            ...paymentModal,
                            amountIQD: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-black text-sm"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        تاريخ الدفعة
                      </label>
                      <input
                        type="date"
                        value={paymentModal.date}
                        onChange={(e) =>
                          setPaymentModal({
                            ...paymentModal,
                            date: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        ملاحظات الدفعة (مثل: بدون كروة / قسط أول)
                      </label>
                      <input
                        type="text"
                        value={paymentModal.notes}
                        onChange={(e) =>
                          setPaymentModal({
                            ...paymentModal,
                            notes: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                    </div>

                    {paymentModal.mode === 'edit' && (
                      <div>
                        <label className="block font-bold text-amber-800 mb-1">
                          سبب تعديل الدفعة (يُحفظ في سجل التعديلات)
                        </label>
                        <input
                          type="text"
                          value={paymentModal.reason}
                          placeholder="مثال: تصحيح المبلغ المستلم..."
                          onChange={(e) =>
                            setPaymentModal({
                              ...paymentModal,
                              reason: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 font-bold"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPaymentModal(null)}
                      className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePaymentModal}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
                    >
                      حفظ واعتماد الدفعة
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
