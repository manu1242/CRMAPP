import test from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../src/utils/crmDateTime.ts';

const NOON_UTC = Date.UTC(2026, 11, 24, 12, 0); // 24 Dec 2026, 05:30 PM in India

test('display and API formats', () => {
  assert.equal(d.formatDateValue('2026-12-24'), '24 Dec 2026');
  assert.equal(d.formatDateValue('2026-12-24T16:30:00'), '24 Dec 2026');
  assert.equal(d.formatTimeValue('16:30'), '04:30 PM');
  assert.equal(d.formatTimeValue('00:05'), '12:05 AM');
  assert.equal(d.formatTimeValue('12:00'), '12:00 PM');
  assert.equal(d.toApiDateTime('2026-12-24', '16:30'), '2026-12-24T16:30:00');
});

test('reads every time format the CRM has stored', () => {
  const cases = { '16:30': '16:30', '4:30 PM': '16:30', '04:30pm': '16:30', '4.30 p.m.': '16:30', '16:30:00': '16:30', '4 PM': '16:00', '12:15 AM': '00:15', '4:30\u202FPM': '16:30', '2026-12-24T16:30:00': '16:30' };
  for (const [raw, expected] of Object.entries(cases)) assert.equal(d.toTimeValue(raw), expected, raw);
  for (const bad of ['', null, '25:00', '10:75', '13:00 PM', 'after lunch', '7']) assert.equal(d.toTimeValue(bad), null, String(bad));
});

test('impossible dates are refused', () => {
  for (const bad of ['2026-02-30', '2026-13-01', '24/12/2026', '', null]) assert.equal(d.toDateValue(bad), null);
  assert.equal(d.toDateValue('2028-02-29'), '2028-02-29');
});

test("India's date is used whatever the phone's time zone", () => {
  assert.deepEqual(d.nowInCrm(NOON_UTC), { date: '2026-12-24', time: '17:30' });
  assert.deepEqual(d.nowInCrm(Date.UTC(2026, 11, 24, 19, 0)), { date: '2026-12-25', time: '00:30' });
});

test('past times are refused, except for a finished or unchanged follow-up', () => {
  assert.equal(d.scheduleError('2026-12-24', '17:29', {}, NOON_UTC), 'Choose a date and time in the future.');
  assert.equal(d.scheduleError('2026-12-24', '17:30', {}, NOON_UTC), null);
  assert.equal(d.scheduleError('2026-12-23', '09:00', { allowPast: d.allowsPastSchedule('Completed') }, NOON_UTC), null);
  assert.equal(d.scheduleError('2026-12-23', '09:00', { unchangedFrom: { date: '2026-12-23', time: '09:00' } }, NOON_UTC), null);
  assert.ok(d.scheduleError('2026-12-23', '09:30', { unchangedFrom: { date: '2026-12-23', time: '09:00' } }, NOON_UTC));
  assert.equal(d.scheduleError('', '09:00'), 'Choose a date.');
  assert.equal(d.scheduleError('2099-01-01', ''), 'Choose a time.');
});

test('editing keeps the stored time; midnight means none was chosen', () => {
  assert.deepEqual(d.splitDateTime('2026-12-24T00:00:00', '16:30'), { date: '2026-12-24', time: '16:30' });
  assert.deepEqual(d.splitDateTime('2026-12-24T16:30:00'), { date: '2026-12-24', time: '16:30' });
  assert.deepEqual(d.splitDateTime('2026-12-24T00:00:00'), { date: '2026-12-24', time: '' });
  assert.deepEqual(d.splitDateTime(null, null), { date: '', time: '' });
});

test('the suggested time is always in the future', () => {
  for (let hour = 0; hour < 24; hour++) {
    const now = Date.UTC(2026, 11, 31, hour, 10);
    const next = d.suggestedSchedule(now);
    assert.equal(d.scheduleError(next.date, next.time, {}, now), null, String(hour));
  }
});
