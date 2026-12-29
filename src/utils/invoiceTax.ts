/** The "Tax %" choices of the web invoice form, with the configured GST rate added when it is not one of them. */
export function taxRateOptions(configuredRate?: number): { value: string; label: string }[] {
  const standard = [0, 5, 12, 18];
  const options = standard.map((rate) => ({ value: String(rate), label: rate === 0 ? '0% (no tax)' : `${rate}% (GST)` }));
  return configuredRate === undefined || standard.includes(configuredRate)
    ? options
    : [{ value: String(configuredRate), label: `${configuredRate}% (configured GST)` }, ...options];
}

/** GST on top of the amount, to the paisa. The server calculates it again when the invoice is saved. */
export const taxOn = (amount: number, rate: number) => Math.round(amount * rate) / 100;
