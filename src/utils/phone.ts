/**
 * The web now stores phones as E.164 (e.g. +919876543210). The app's forms still
 * take a 10-digit Indian number, so convert stored values back for editing.
 */
export function toLocalIndianPhone(value?: string | null): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/** Number for wa.me / whatsapp:// links: country code + number, digits only. */
export function toWhatsAppNumber(value?: string | null): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}
