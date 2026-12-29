import test from 'node:test';
import assert from 'node:assert/strict';
import { followUpErrors, followUpRatingOptions, followUpStageOptions, followUpStatusOptions } from '../src/utils/followUpForm.ts';

const values = (options) => options.map((o) => o.value);

test('a new follow-up offers the same choices as the web form', () => {
  assert.deepEqual(values(followUpStageOptions()),
    ['New', 'Office Meeting', 'Site Visit Requested', 'Site Visit Done', 'Quotation', 'Quotation Sent', 'Negotiation', 'Booked']);
  assert.deepEqual(values(followUpStatusOptions(false)), ['Active', 'Spoke', 'No Response', 'Lost']);
  assert.deepEqual(values(followUpRatingOptions()), ['Cold', 'Warm', 'Hot', 'None']);
});

test('an older follow-up keeps its saved values and can still be completed', () => {
  assert.deepEqual(values(followUpStatusOptions(true, 'Scheduled')),
    ['Scheduled', 'Active', 'Spoke', 'No Response', 'Lost', 'Completed', 'Cancelled']);
  assert.equal(values(followUpRatingOptions('5'))[0], '5');
});

test('stage, status, date and time are required', () => {
  assert.deepEqual(Object.keys(followUpErrors({ stage: '', status: '', date: '', time: '' })), ['stage', 'status', 'date', 'time']);
  assert.deepEqual(followUpErrors({ stage: 'New', status: 'Spoke', date: '2026-12-30', time: '10:00' }), {});
  assert.deepEqual(followUpErrors({ stage: 'New', status: 'Cancelled', date: '', time: '' }, true), {});
});
