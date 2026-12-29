import test from 'node:test';
import assert from 'node:assert/strict';
import { taxOn, taxRateOptions } from '../src/utils/invoiceTax.ts';

test('GST is added on top, to the paisa', () => {
  assert.equal(taxOn(300, 5), 15);
  assert.equal(taxOn(88848.79, 5), 4442.44);
  assert.equal(taxOn(1000, 0), 0);
});

test('the configured rate is always one of the choices', () => {
  const values = (rate) => taxRateOptions(rate).map((o) => o.value);
  assert.deepEqual(values(5), ['0', '5', '12', '18']);
  assert.deepEqual(values(7.5), ['7.5', '0', '5', '12', '18']);
  assert.deepEqual(values(undefined), ['0', '5', '12', '18']);
});
