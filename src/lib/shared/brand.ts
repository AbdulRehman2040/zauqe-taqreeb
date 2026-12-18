/** The gold logo with a transparent background. The old black crest is swapped for it unless the admin uploaded their own logo. */
export const GOLD_LOGO = '/brand/logo-gold-480.webp';
export function brandLogo(logo?: string | null) {
  return !logo || logo.startsWith('/brand/logo-crest') ? GOLD_LOGO : logo;
}
