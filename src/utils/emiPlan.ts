/** EMI fields of the web booking form (Views/Bookings/Create.cshtml). */
export const EMI_TENURES = [12, 24, 36, 48, 60, 84, 120].map((months) => ({
  value: String(months),
  label: `${months} months (${months / 12} ${months === 12 ? 'year' : 'years'})`,
}));
export const DEFAULT_INTEREST_RATE = '8.5';

/** What the server will save as each monthly instalment (same formula as the API and the web). */
export function monthlyEmi(totalAmount: number, bookingAmount: number, tenure: number, ratePerYear: number): number {
  const loan = totalAmount - bookingAmount > 0 ? totalAmount - bookingAmount : totalAmount;
  if (!(loan > 0) || !(tenure > 0)) return 0;
  const r = ratePerYear / 1200;
  const emi = r > 0 ? (loan * r * (1 + r) ** tenure) / ((1 + r) ** tenure - 1) : loan / tenure;
  return Math.round(emi * 100) / 100;
}

/** The first problem in the EMI fields, or null. */
export function emiError(tenure: string, rate: string, firstDueDate: string): string | null {
  if (!(parseInt(tenure, 10) > 0)) return 'Please select the Tenure.';
  const value = Number(rate);
  if (!rate.trim() || !(value >= 0 && value <= 30)) return 'Interest Rate must be between 0 and 30%.';
  if (!firstDueDate) return 'Please select the First Due Date.';
  return null;
}
