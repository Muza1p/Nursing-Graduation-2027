import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalize,
  eventTime,
  nextEvent,
  instagramProfile,
  validAmount,
  highlights,
} from '../src/platform/core';
import { credit } from '../src/platform/ledger';
import type { ScrubStudent } from '../src/types';
test('Baghdad time, hidden and expired events', () => {
  assert.equal(
    eventTime('2027-01-25', '00:00'),
    Date.parse('2027-01-24T21:00:00Z'),
  );
  assert(Number.isNaN(eventTime('2027-02-31')));
  const cfg = {
    countdownDate: '2026-12-12',
    countdownEnabled: true,
    countdownPublished: true,
    officialGradCountdownEnabled: false,
    officialGraduationTitle: 'future',
  };
  const iso = '2027-01-24T21:00:00.000Z';
  assert.equal(
    nextEvent(
      {
        ...cfg,
        officialGradCountdownEnabled: true,
        officialGradCountdownDate: iso,
      },
      Date.parse('2026-12-23'),
    )?.when,
    Date.parse(iso),
  );
  assert.equal(nextEvent(cfg, Date.parse('2026-12-23')), undefined);
  assert.equal(nextEvent({ ...cfg, countdownPublished: false }, 0), undefined);
});
test('Arabic search, official albums and valid hosts', () => {
  assert.equal(normalize('إدارة ٢٠٢٧'), 'اداره 2027');
  assert.equal(new Set(highlights.map((a) => a[1])).size, 5);
  assert.equal(
    instagramProfile('https://instagram.com.example.org/test'),
    'uofaon.1',
  );
  assert.equal(instagramProfile('https://instagram.com/example/'), 'example');
});
test('separate balances, settlements, input and overpayment', () => {
  const s = {
    status: 'active',
    totalFeeIQD: 35000,
    verifiedPaidIQD: 5000,
    settlementAdjustmentIQD: 2000,
  } as ScrubStudent;
  for (const n of [0, 1.3, -1, Infinity, NaN, 29000])
    assert(!validAmount(n, 28000));
  assert.equal(
    credit(s, 'scrub_night', 28000, 50000, 'today').remainingBalanceIQD,
    0,
  );
  assert.equal(
    credit(s, 'official_grad', 28000, 50000, 'today')
      .officialRemainingBalanceIQD,
    22000,
  );
  assert.throws(() => credit(s, 'scrub_night', 28001, 50000, 'today'));
});
