import test from 'node:test';
import assert from 'node:assert/strict';
import { emiError, monthlyEmi } from '../src/utils/emiPlan.ts';

test('the instalment shown is the one the server saves', () => {
  assert.equal(monthlyEmi(1_200_000, 200_000, 12, 12), 88848.79); // same case as WebFormTests.cs
  assert.equal(monthlyEmi(1_200_000, 200_000, 10, 0), 100_000);
  assert.equal(monthlyEmi(0, 0, 12, 8.5), 0);
});

test('tenure, interest rate and first due date are required', () => {
  assert.match(emiError('', '8.5', '2027-01-01'), /Tenure/);
  for (const rate of ['', '31', '-1', 'abc']) assert.match(emiError('12', rate, '2027-01-01'), /Interest/);
  assert.match(emiError('12', '0', ''), /First Due/);
  assert.equal(emiError('12', '8.5', '2027-01-01'), null);
});
