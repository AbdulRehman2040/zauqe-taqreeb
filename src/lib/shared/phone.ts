/**
 * Normalises Pakistani phone numbers to international format without "+", e.g. 923238234457.
 * Accepts 03238234457, 0323-8234457, +923238234457, 923238234457, 0092 323 8234457 and
 * landlines like 021-34567890. Returns null when the number is not valid.
 */
export function normalizePkPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = String(input).trim().replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(d)) return null;
  d = d.replace(/^\+/, '');
  if (d.startsWith('0092')) d = d.slice(2);
  if (d.startsWith('92')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  // Mobile: 3XXXXXXXXX (10 digits). Landline: area code + number, 9-10 digits, not starting with 3.
  if (/^3\d{9}$/.test(d)) return `92${d}`;
  if (/^[2-9]\d{8,9}$/.test(d)) return `92${d}`;
  return null;
}

export const isPkMobile = (normalized: string) => /^923\d{9}$/.test(normalized);

/** 923238234457 -> 0323-8234457 */
export function displayPkPhone(normalized: string | null | undefined): string {
  if (!normalized) return '';
  if (/^923\d{9}$/.test(normalized)) return `0${normalized.slice(2, 5)}-${normalized.slice(5)}`;
  if (normalized.startsWith('92')) return `0${normalized.slice(2)}`;
  return normalized;
}
