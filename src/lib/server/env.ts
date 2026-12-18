// Server-only configuration. Never import this file from client components.
// Values are read from process.env at run time, so they are never copied into the build output
// and a changed setting takes effect on the next start without a rebuild.
if (import.meta.env?.DEV) {
  try { process.loadEnvFile(); } catch { /* no .env file: rely on the shell environment */ }
}
const read = (k: string) => {
  const v = process.env[k];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
};

export const env = {
  get mongoUri() { return read('MONGODB_URI'); },
  get mongoDb() { return read('MONGODB_DB_NAME') ?? 'zauq_taqreeb'; },
  get smtpHost() { return read('SMTP_HOST') ?? 'smtp.gmail.com'; },
  get smtpPort() { return Number(read('SMTP_PORT') ?? 465); },
  get smtpSecure() { return (read('SMTP_SECURE') ?? 'true') !== 'false'; },
  get smtpUser() { return read('SMTP_USER'); },
  get smtpPass() { return read('SMTP_PASS'); },
  get resendKey() { return read('RESEND_API_KEY'); },
  /** Only for local tests: send Resend calls to a stand-in server instead of api.resend.com. */
  get resendApiUrl() { return (read('RESEND_API_URL') ?? 'https://api.resend.com').replace(/\/$/, ''); },
  get emailFrom() { return read('EMAIL_FROM') ?? read('SMTP_USER'); },
  get adminNotificationEmail() { return read('ADMIN_NOTIFICATION_EMAIL') ?? read('SMTP_USER'); },
  get sessionSecret() { return read('SESSION_SECRET'); },
  get cloudName() { return read('CLOUDINARY_CLOUD_NAME'); },
  get cloudKey() { return read('CLOUDINARY_API_KEY'); },
  get cloudSecret() { return read('CLOUDINARY_API_SECRET'); },
  get siteUrl() { return (read('PUBLIC_SITE_URL') ?? 'http://localhost:4321').replace(/\/$/, ''); },
  get cronSecret() { return read('CRON_SECRET'); },
  get isProd() { return (read('NODE_ENV') ?? (import.meta.env.PROD ? 'production' : 'development')) === 'production'; },
};

export const smtpConfigured = () => !!(env.smtpUser && env.smtpPass);
/** Resend is used when RESEND_API_KEY and EMAIL_FROM are set; Gmail SMTP stays as a fallback. */
export const resendConfigured = () => !!(env.resendKey && env.emailFrom);
export const emailConfigured = () => resendConfigured() || smtpConfigured();
export const emailProvider = (): 'resend' | 'smtp' | null => (resendConfigured() ? 'resend' : smtpConfigured() ? 'smtp' : null);
export const cloudinaryConfigured = () => !!(env.cloudName && env.cloudKey && env.cloudSecret);
