import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  query,
  collection,
  where,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { approveOnce } from '../src/platform/transaction';
import type { PaymentReceiptSubmission, StudentPayment } from '../src/types';
test('private accounts, reviewed roles, atomic submission and simultaneous reviews', async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-nursing',
    firestore: {
      host: '127.0.0.1',
      port: 8089,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  try {
    const as = (uid: string) =>
      env.authenticatedContext(uid).firestore() as unknown as Firestore;
    const student = as('student'),
      other = as('other'),
      manager = as('manager'),
      guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
    const account = (db: Firestore) => doc(db, 'scrub_students', 'a');
    const receipt = (db: Firestore) =>
      doc(db, 'payment_receipt_submissions', 'r');
    const vault = (db: Firestore) => doc(db, 'private_receipt_vault', 'v');
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore() as unknown as Firestore;
      await setDoc(account(db), {
        studentNumber: 1,
        fullName: 'Test',
        linkedUserId: 'student',
        status: 'active',
        verifiedPaidIQD: 9000,
        totalFeeIQD: 35000,
        remainingBalanceIQD: 26000,
      });
      await setDoc(doc(db, 'admins', 'manager'), {
        role: 'moderator',
        reviewedV2: true,
        permissions: {
          view_payments_list: true,
          view_financial_receipts: true,
          approve_reject_payments: true,
        },
      });
      await setDoc(doc(db, 'admins', 'other'), {
        role: 'admin',
        permissions: { view_payments_list: true },
      });
    });
    await assertFails(getDoc(account(guest)));
    await assertFails(getDoc(account(other)));
    await assertFails(
      setDoc(doc(student, 'admins', 'student'), {
        role: 'admin',
        reviewedV2: true,
      }),
    );
    await assertSucceeds(getDoc(account(student)));
    await assertSucceeds(
      getDocs(
        query(
          collection(student, 'scrub_students'),
          where('linkedUserId', '==', 'student'),
        ),
      ),
    );
    await assertFails(getDocs(collection(student, 'scrub_students')));
    const pending = {
      id: 'r',
      studentId: 'a',
      submitterUid: 'student',
      status: 'pending_review',
      amountIQD: 12000,
      vaultReceiptId: 'v',
      imageSha256: 'test-image',
      eventTarget: 'official_grad',
      transactionReference: 'S-1',
    };
    await assertFails(setDoc(receipt(student), pending));
    const batch = writeBatch(student);
    batch.set(receipt(student), pending);
    batch.set(vault(student), {
      submissionId: 'r',
      submitterUid: 'student',
      encryptedPayload: 'test-only-payload-for-emulator',
    });
    await assertSucceeds(batch.commit());
    await assertFails(getDoc(vault(other)));
    await assertFails(getDoc(receipt(other)));
    await assertSucceeds(getDoc(vault(manager)));
    const approve = () =>
      approveOnce(
        manager,
        {
          ...pending,
          status: 'approved',
          reviewedAt: '2026-12-23',
          reviewedByUid: 'manager',
          reviewedByName: 'reviewer',
          reviewNote: 'ok',
        } as PaymentReceiptSubmission,
        {
          id: 'p',
          recordedByUid: 'manager',
          studentId: 'a',
          eventTarget: 'official_grad',
          date: '2026-12-23',
          amountIQD: 12000,
        } as StudentPayment,
        50000,
      );
    const out = await Promise.allSettled([approve(), approve()]);
    assert.equal(
      out.filter((r) => r.status === 'fulfilled').length,
      1,
      JSON.stringify(out),
    );
    const saved = (await getDoc(account(student))).data()!;
    assert.equal(saved.verifiedPaidIQD, 9000);
    assert.equal(saved.officialVerifiedPaidIQD, 12000);
    assert.equal((await getDoc(receipt(student))).data()?.status, 'approved');
  } finally {
    await env.cleanup();
  }
});
