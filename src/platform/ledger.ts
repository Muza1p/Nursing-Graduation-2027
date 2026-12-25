import type { ScrubStudent, PaymentEventTarget } from '../types';
import { validAmount } from './core';
export function balance(
  s: ScrubStudent,
  target: PaymentEventTarget,
  defaultFee: number,
) {
  const official = target === 'official_grad';
  const fee = official
    ? (s.officialTotalFeeIQD ?? s.officialGradTotalFeeIQD ?? defaultFee)
    : s.totalFeeIQD;
  const paid = official
    ? (s.officialVerifiedPaidIQD ?? s.officialGradPaidIQD ?? 0)
    : s.verifiedPaidIQD;
  const adjustment = official ? 0 : (s.settlementAdjustmentIQD ?? 0);
  const due = Math.max(0, fee - paid - adjustment);
  return { fee, paid, due, adjustment };
}
export function credit(
  s: ScrubStudent,
  target: PaymentEventTarget,
  amount: number,
  defaultFee: number,
  date: string,
) {
  const { due, paid } = balance(s, target, defaultFee);
  if (
    s.status !== 'active' ||
    !validAmount(amount, due) ||
    !Number.isSafeInteger(paid) ||
    paid < 0
  )
    throw Error('invalid credit');
  const left = due - amount,
    total = paid + amount;
  const state = left === 0 ? ('completed' as const) : ('partial' as const);
  return target === 'official_grad'
    ? {
        officialVerifiedPaidIQD: total,
        officialGradPaidIQD: total,
        officialRemainingBalanceIQD: left,
        officialGradRemainingIQD: left,
        officialPaymentStatus: state,
        officialLastPaymentDate: date,
      }
    : {
        verifiedPaidIQD: total,
        remainingBalanceIQD: left,
        paymentStatus: state,
        lastPaymentDate: date,
      };
}
