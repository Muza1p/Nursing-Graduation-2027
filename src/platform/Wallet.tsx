import { useState, useRef } from 'react';
import { ReceiptText, Copy, Printer, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { balance } from './ledger';
import { normalize, validAmount } from './core';
import { SUPERQI_CARD_NUMBER } from '../services/superQiReceiptService';
import type { PaymentEventTarget, StudentPayment } from '../types';
const money = (n: number) => n.toLocaleString('en-US') + ' د.ع';
const names = { scrub_night: 'حفلة السكراب', official_grad: 'التخرّج الرسمي' };
const states = {
  pending_review: 'قيد المراجعة',
  approved: 'معتمد',
  rejected: 'مرفوض',
};
export function Wallet() {
  const {
    firebaseUser: user,
    eventConfig: c,
    scrubStudents,
    studentPayments,
    receiptSubmissions,
    submitSuperQiReceipt,
    navigateTo: go,
  } = useApp();
  const [target, select] = useState<PaymentEventTarget>('official_grad'),
    [msg, feedback] = useState(''),
    [busy, wait] = useState(false),
    [filter, set] = useState(''),
    [print, show] = useState<StudentPayment | null>(null);
  const lock = useRef(false);
  if (!user) return null;
  const matches = scrubStudents.filter(
    (s) =>
      s.status === 'active' &&
      s.isLinkedToAccount &&
      s.linkedUserId === user.uid,
  );
  const student = matches.length === 1 ? matches[0] : null;
  const info = student && balance(student, target, c.officialGradFeeIQD);
  const receipts = receiptSubmissions.filter(
    (r) => r.submitterUid === user.uid && r.eventTarget === target,
  );
  const entries = studentPayments.filter(
    (p) =>
      student &&
      p.studentId === student.id &&
      (!p.linkedUserId || p.linkedUserId === user.uid) &&
      p.isVerified &&
      p.verificationStatus === 'verified' &&
      (p.eventTarget || 'scrub_night') === target &&
      normalize(
        [p.receiptNumber, p.referenceCode, p.date, p.amountIQD].join(' '),
      ).includes(normalize(filter)),
  );
  async function send(form: HTMLFormElement) {
    if (!user || !student || !info || lock.current) return;
    const data = new FormData(form),
      file = data.get('file'),
      amount = Number(
        normalize(String(data.get('amount'))).replace(/[,٬]/g, ''),
      ),
      ref = String(data.get('ref')).trim();
    if (!validAmount(amount, info.due) || amount < 1000)
      return feedback('أدخل مبلغاً صحيحاً من ١٬٠٠٠ دينار إلى المبلغ المتبقي.');
    if (!(file instanceof File) || !file.size || ref.length < 4)
      return feedback('أرفق صورة الوصل ورقم العملية الكامل.');
    if (
      receipts.some(
        (r) =>
          r.status !== 'rejected' &&
          normalize(r.transactionReference || '') === normalize(ref),
      )
    )
      return feedback('هذا الرقم موجود ضمن طلباتك.');
    lock.current = true;
    wait(true);
    feedback('');
    try {
      const res = await submitSuperQiReceipt({
        studentId: student.id,
        studentNumber: student.studentNumber,
        studentName: student.fullName,
        submittedRawName: student.fullName,
        identityConfirmed: true,
        requestAnalysis: data.has('ai'),
        eventTarget: target,
        amountIQD: amount,
        transactionReference: ref,
        transactionDate: String(data.get('date')),
        file,
      });
      feedback(res.message);
      if (res.success) form.reset();
    } catch {
      feedback('تعذّر تأكيد الاستلام. راجع الطلبات قبل إعادة الإرسال.');
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className="campus workspace">
      <h1>دفعاتي ووصولاتي</h1>
      <div className="switcher">
        {(Object.keys(names) as PaymentEventTarget[]).map((k) => (
          <button
            key={k}
            disabled={busy}
            aria-pressed={target === k}
            onClick={() => {
              select(k);
              feedback('');
              set('');
            }}
          >
            {names[k]}
          </button>
        ))}
      </div>
      {info && student ? (
        <article className="panel">
          <h2>{student.fullName}</h2>
          <p>المتبقي</p>
          <strong className="amount">{money(info.due)}</strong>
          <progress
            max={Math.max(info.fee, 1)}
            value={info.fee - info.due}
            aria-label="نسبة التسديد"
          />
          <p>
            المدفوع المعتمد {money(info.paid)} من {money(info.fee)}{' '}
            {info.adjustment > 0 && ' · تسوية ' + money(info.adjustment)}
          </p>
          {info.due > 0 && (
            <details>
              <summary>تقديم وصل SuperQi</summary>
              <p>
                تحقّق من اسم المستلم ورقم البطاقة مع اللجنة قبل التحويل. رفع
                الوصل يرسله للمراجعة.
              </p>
              <button
                className="quiet"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(SUPERQI_CARD_NUMBER);
                    feedback('نُسخ الرقم');
                  } catch {
                    feedback('حدّد الرقم وانسخه يدوياً');
                  }
                }}
              >
                <bdi>{SUPERQI_CARD_NUMBER}</bdi>
                <Copy size={17} />
              </button>
              <form
                key={target}
                onSubmit={(e) => {
                  e.preventDefault();
                  send(e.currentTarget);
                }}
              >
                <label>
                  المبلغ بالدينار
                  <input
                    name="amount"
                    required
                    inputMode="numeric"
                    maxLength={10}
                  />
                </label>
                <label>
                  رقم العملية
                  <input name="ref" required dir="ltr" maxLength={80} />
                </label>
                <label>
                  تاريخ التحويل
                  <input
                    type="date"
                    name="date"
                    required
                    max={new Date(Date.now() + 10800000)
                      .toISOString()
                      .slice(0, 10)}
                  />
                </label>
                <label>
                  صورة الوصل
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    name="file"
                    required
                  />
                </label>
                <label className="consent">
                  <input type="checkbox" name="ai" /> أوافق على إرسال صورة الوصل
                  وتفاصيل العملية إلى Google Gemini للمساعدة في الفحص. اختياري،
                  والقرار للجنة.
                </label>
                <button className="primary" disabled={busy}>
                  {busy ? 'جارٍ الحفظ…' : 'إرسال للمراجعة'}
                </button>
              </form>
            </details>
          )}
          <p role="status">{msg}</p>
        </article>
      ) : (
        <article className="panel">
          <h2>ربط السجل المالي</h2>
          <p>
            {matches.length > 1
              ? 'وجدنا أكثر من سجل مرتبط. تواصل مع الإدارة لتصحيح الربط.'
              : 'بعد موافقة اللجنة على ربط حسابك، يظهر هنا رصيدك وتكدر ترفع وصل الدفع.'}
          </p>
          <button className="primary" onClick={() => go('graduate_dashboard')}>
            افتح حسابي <ArrowLeft size={17} />
          </button>
        </article>
      )}
      <article className="panel">
        <h2>طلبات المراجعة</h2>
        {!receipts.length && <p>ما عندك طلبات ظاهرة لهذه الفعالية.</p>}
        {receipts.map((r) => (
          <div className="line" key={r.id}>
            <span>
              {money(r.amountIQD)} · <bdi>{r.transactionReference}</bdi>
              <small>{r.rejectionReason}</small>
            </span>
            <b>{states[r.status]}</b>
          </div>
        ))}
      </article>
      <article className="panel">
        <h2>الوصولات المعتمدة</h2>
        <input
          placeholder="ابحث برقم الوصل أو التاريخ أو المبلغ"
          aria-label="بحث في الوصولات"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
        {entries.map((p) => (
          <button key={p.id} className="line" onClick={() => show(p)}>
            <ReceiptText />
            {money(p.amountIQD)}
            <bdi>{p.date}</bdi>
            <Printer size={18} />
          </button>
        ))}
        {!entries.length && <p>لا توجد وصولات مطابقة.</p>}
      </article>
      {print && (
        <div
          className="printReceipt"
          role="dialog"
          aria-modal="true"
          aria-label="وصل دفعة"
        >
          <article>
            <h2>وصل دفعة • {names[target]}</h2>
            <p>{student?.fullName}</p>
            <bdi>{print.receiptNumber}</bdi>
            <h2>{money(print.amountIQD)}</h2>
            <p>
              {print.date} · {print.recordedBy}
            </p>
            <div className="actions no-print">
              <button className="primary" onClick={() => window.print()}>
                طباعة أو حفظ PDF
              </button>
              <button onClick={() => show(null)}>إغلاق</button>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
