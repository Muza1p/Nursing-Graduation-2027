import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import type {
  ScrubStudent,
  StudentPayment,
  PaymentReceiptSubmission,
} from '../types';
import { credit, balance } from './ledger';
import { normalize } from './core';
export async function approveOnce(
  db: Firestore,
  review: PaymentReceiptSubmission,
  payment: StudentPayment,
  fee: number,
) {
  const source = doc(db, 'payment_receipt_submissions', review.id);
  const student = doc(db, 'scrub_students', payment.studentId);
  const entry = doc(db, 'student_payments', payment.id);
  const ref = normalize(review.transactionReference || '').replace(/\s/g, '');
  const keys = [
    'img-' + review.imageSha256,
    ...(ref ? ['ref-' + encodeURIComponent(ref)] : []),
  ].map((k) => doc(db, 'receipt_claims', k));
  return runTransaction(db, async (tx) => {
    const [snap, account, previous, ...claims] = await Promise.all(
      [source, student, entry, ...keys].map((d) => tx.get(d)),
    );
    const row = snap.data() as PaymentReceiptSubmission;
    const s = account.data() as ScrubStudent;
    const target = payment.eventTarget || 'scrub_night';
    if (
      !s ||
      !row ||
      row.status !== 'pending_review' ||
      row.approvedPaymentId ||
      previous.exists() ||
      claims.some((x) => x.exists()) ||
      row.amountIQD !== payment.amountIQD ||
      row.imageSha256 !== review.imageSha256 ||
      row.transactionReference !== review.transactionReference ||
      row.eventTarget !== target ||
      row.submitterUid !== review.submitterUid ||
      !row.imageSha256 ||
      (s.linkedUserId && s.linkedUserId !== row.submitterUid)
    )
      throw Error('record changed');
    const delta = credit(s, target, payment.amountIQD, fee, payment.date);
    const { paid, due } = balance(s, target, fee);
    const saved: StudentPayment = {
      ...payment,
      studentName: s.fullName,
      studentNumber: s.studentNumber,
      linkedUserId: s.linkedUserId || row.submitterUid,
      paymentType:
        due === payment.amountIQD
          ? 'final_settlement'
          : paid
            ? 'installment'
            : 'initial_deposit',
    };
    tx.set(
      entry,
      Object.fromEntries(
        Object.entries(saved).filter(([, v]) => v !== undefined),
      ),
    );
    tx.update(student, { ...delta, updatedAt: review.reviewedAt });
    tx.update(source, {
      status: 'approved',
      studentId: student.id,
      studentName: s.fullName,
      studentNumber: s.studentNumber,
      identityConfirmed: true,
      approvedPaymentId: entry.id,
      reviewedAt: review.reviewedAt,
      updatedAt: review.reviewedAt,
      reviewedByUid: review.reviewedByUid,
      reviewedByName: review.reviewedByName,
      reviewNote: review.reviewNote,
    });
    keys.forEach((key) =>
      tx.set(key, { paymentId: entry.id, submissionId: source.id }),
    );
    return { student: { ...s, ...delta, id: student.id }, payment: saved };
  });
}
