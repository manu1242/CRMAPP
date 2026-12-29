/** Record Payment rules of the web form (Views/Payments/Create.cshtml): which fields each method shows and requires. */
export const PAYMENT_METHODS = ['Cash', 'UPI', 'Cheque', 'NEFT', 'RTGS', 'Card'];

/** The transaction reference is shown, and required, for these methods. */
export const needsTransactionReference = (method: string) => ['UPI', 'NEFT', 'RTGS', 'Card'].includes(method);

/** The bank name is shown for these methods. It is always optional. */
export const showsBankName = (method: string) => ['NEFT', 'RTGS', 'Cheque'].includes(method);

export interface PaymentMethodDetails {
  transactionReference: string;
  bankName: string;
  chequeNumber: string;
  chequeDate: string;
}

/** The first missing field for the chosen method, or null when nothing is missing. */
export function paymentMethodError(method: string, details: PaymentMethodDetails): string | null {
  if (needsTransactionReference(method) && !details.transactionReference.trim()) return 'Please enter the Transaction Reference.';
  if (method === 'Cheque' && !details.chequeNumber.trim()) return 'Please enter Cheque Number.';
  if (method === 'Cheque' && !details.chequeDate.trim()) return 'Please select Cheque Date.';
  return null;
}

/** Only what the chosen method uses, so a value typed before switching method is not saved. */
export function paymentMethodPayload(method: string, details: PaymentMethodDetails) {
  const isCheque = method === 'Cheque';
  return {
    transactionReference: (needsTransactionReference(method) && details.transactionReference.trim()) || null,
    bankName: (showsBankName(method) && details.bankName.trim()) || null,
    chequeNumber: (isCheque && details.chequeNumber.trim()) || null,
    chequeDate: isCheque && details.chequeDate.trim() ? `${details.chequeDate.trim()}T00:00:00` : null,
  };
}
