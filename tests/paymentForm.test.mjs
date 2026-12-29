import test from 'node:test';
import assert from 'node:assert/strict';
import { PAYMENT_METHODS, paymentMethodError, paymentMethodPayload, showsBankName } from '../src/utils/paymentForm.ts';

const blank = { transactionReference: '', bankName: '', chequeNumber: '', chequeDate: '' };

test('each method requires what the web form requires', () => {
  const required = PAYMENT_METHODS.filter((m) => paymentMethodError(m, blank));
  assert.deepEqual(required, ['UPI', 'Cheque', 'NEFT', 'RTGS', 'Card']);
  assert.equal(paymentMethodError('NEFT', { ...blank, transactionReference: 'UTR1' }), null);
  assert.match(paymentMethodError('Cheque', { ...blank, chequeNumber: '123456' }), /Cheque Date/);
  assert.equal(paymentMethodError('Cheque', { ...blank, chequeNumber: '123456', chequeDate: '2026-12-29' }), null);
});

test('bank name is offered for NEFT, RTGS and Cheque only', () => {
  assert.deepEqual(PAYMENT_METHODS.filter(showsBankName), ['Cheque', 'NEFT', 'RTGS']);
});

test('values left over from another method are not saved', () => {
  const all = { transactionReference: 'T1', bankName: 'HDFC', chequeNumber: '123456', chequeDate: '2026-12-29' };
  assert.deepEqual(paymentMethodPayload('Cash', all),
    { transactionReference: null, bankName: null, chequeNumber: null, chequeDate: null });
  assert.deepEqual(paymentMethodPayload('Cheque', all),
    { transactionReference: null, bankName: 'HDFC', chequeNumber: '123456', chequeDate: '2026-12-29T00:00:00' });
});
