import nodemailer, { type Transporter } from 'nodemailer';
import { env, smtpConfigured, resendConfigured, emailConfigured, emailProvider } from '../env';
import { EmailLog } from '../models';
import { renderPdf } from '../pdf';
import { bookingPdfData, leadQuotationPdfData, receiptPdfData, brandInfo } from '../documents';

let transport: Transporter | null = null;
let transportKey = '';

export function getTransport(): Transporter {
  if (!smtpConfigured()) throw new Error('SMTP is not configured (SMTP_USER / SMTP_PASS missing).');
  const key = `${env.smtpHost}|${env.smtpPort}|${env.smtpSecure}|${env.smtpUser}`;
  if (!transport || key !== transportKey) {
    transport = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: { user: env.smtpUser, pass: env.smtpPass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      ...(env.smtpHost === '127.0.0.1' || env.smtpHost === 'localhost' ? { tls: { rejectUnauthorized: false } } : {}),
    });
    transportKey = key;
  }
  return transport;
}

/** Never expose credentials in errors shown to admins or written to logs. */
export function cleanError(err: unknown) {
  let msg = err instanceof Error ? err.message : String(err);
  for (const secret of [env.smtpPass, env.resendKey, env.cloudSecret, env.sessionSecret]) if (secret) msg = msg.split(secret).join('***');
  return msg.slice(0, 500);
}

interface OutMail {
  fromName: string; to: string[]; subject: string; html?: string; text?: string;
  attachments: { filename: string; content: Buffer; contentType: string }[];
}

/** Sends through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
async function sendWithResend(m: OutMail): Promise<string> {
  const res = await fetch(`${env.resendApiUrl}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${m.fromName.replace(/["<>]/g, '')} <${env.emailFrom}>`,
      to: m.to, subject: m.subject, html: m.html, text: m.text,
      ...(env.adminNotificationEmail ? { reply_to: env.adminNotificationEmail } : {}),
      attachments: m.attachments.length ? m.attachments.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })) : undefined,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok || !body.id) throw new Error(`Resend refused the email (${res.status}): ${body.message ?? body.name ?? 'no reason given'}`);
  return body.id;
}

async function sendWithSmtp(m: OutMail): Promise<string> {
  const info = await getTransport().sendMail({
    from: { name: m.fromName, address: env.emailFrom! }, to: m.to, subject: m.subject, html: m.html, text: m.text, attachments: m.attachments,
  });
  return info.messageId;
}

export async function verifySmtp(): Promise<{ ok: boolean; error?: string }> {
  if (resendConfigured()) {
    try {
      const res = await fetch(`${env.resendApiUrl}/domains`, { headers: { Authorization: `Bearer ${env.resendKey}` }, signal: AbortSignal.timeout(10_000) });
      // A key limited to sending can't list domains (401/403 with restricted_api_key) but still sends.
      if (res.ok) return { ok: true };
      const body = (await res.json().catch(() => ({}))) as { name?: string; message?: string };
      if (body.name === 'restricted_api_key') return { ok: true };
      return { ok: false, error: cleanError(`Resend (${res.status}): ${body.message ?? body.name ?? 'check RESEND_API_KEY'}`) };
    } catch (err) {
      return { ok: false, error: cleanError(err) };
    }
  }
  try {
    await getTransport().verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: cleanError(err) };
  }
}

export type AttachmentKind = 'quotation-lead' | 'quotation-booking' | 'invoice' | 'confirmation' | 'receipt';
export interface QueueInput {
  to: string | string[];
  subject: string;
  template: string;
  html: string;
  text?: string;
  related?: { kind: string; id: string; reference?: string };
  attachments?: { filename: string; kind: AttachmentKind; refId: string }[];
  maxAttempts?: number;
}

export async function queueEmail(input: QueueInput) {
  const to = (Array.isArray(input.to) ? input.to : [input.to]).map((x) => x.trim()).filter(Boolean);
  return EmailLog.create({
    to, subject: input.subject, template: input.template, html: input.html, text: input.text,
    related: input.related, attachments: input.attachments ?? [], maxAttempts: input.maxAttempts ?? 5,
    status: 'pending', nextAttemptAt: new Date(),
  });
}

async function buildAttachment(a: { filename?: string | null; kind?: string | null; refId?: string | null }) {
  const brand = await brandInfo();
  let data = null;
  if (a.kind === 'quotation-lead') data = await leadQuotationPdfData(a.refId!);
  else if (a.kind === 'quotation-booking') data = await bookingPdfData(a.refId!, 'quotation');
  else if (a.kind === 'invoice') data = await bookingPdfData(a.refId!, 'invoice');
  else if (a.kind === 'confirmation') data = await bookingPdfData(a.refId!, 'confirmation');
  else if (a.kind === 'receipt') data = await receiptPdfData(a.refId!);
  if (!data) throw new Error(`Attachment source not found (${a.kind})`);
  const bytes = await renderPdf(brand, data);
  return { filename: a.filename ?? 'document.pdf', content: Buffer.from(bytes), contentType: 'application/pdf' };
}

const BACKOFF_MIN = [1, 5, 15, 60, 180];

/** Sends one queued email. Uses a short lock so two workers never send the same job. */
export async function deliverEmail(id: string): Promise<{ ok: boolean; error?: string }> {
  const now = new Date();
  const job = await EmailLog.findOneAndUpdate(
    { _id: id, status: { $in: ['pending', 'failed'] }, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
    { $set: { status: 'sending', lockedUntil: new Date(now.getTime() + 60_000) }, $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  );
  if (!job) return { ok: false, error: 'Email is already being sent or does not exist.' };
  try {
    const attachments = [];
    for (const a of job.attachments ?? []) attachments.push(await buildAttachment(a));
    const mail: OutMail = { fromName: (await brandInfo()).name, to: job.to, subject: job.subject, html: job.html ?? undefined, text: job.text ?? undefined, attachments };
    const messageId = emailProvider() === 'resend' ? await sendWithResend(mail) : await sendWithSmtp(mail);
    job.status = 'sent';
    job.sentAt = new Date();
    job.messageId = messageId;
    job.lastError = undefined;
    job.lockedUntil = undefined;
    await job.save();
    return { ok: true };
  } catch (err) {
    const error = cleanError(err);
    const exhausted = job.attempts >= (job.maxAttempts ?? 5);
    job.status = 'failed';
    job.lastError = error;
    job.lockedUntil = undefined;
    job.set('nextAttemptAt', exhausted ? null : new Date(Date.now() + BACKOFF_MIN[Math.min(job.attempts - 1, BACKOFF_MIN.length - 1)] * 60_000));
    await job.save();
    console.error(`[email] ${job.template} to job ${job._id} failed (attempt ${job.attempts}): ${error}`);
    return { ok: false, error };
  }
}

/** Retries pending/failed emails whose retry time has come. Called by cron and the admin panel. */
export async function processDueEmails(limit = 10) {
  if (!emailConfigured()) return { processed: 0, sent: 0, failed: 0, skipped: 'Email sending is not set up' };
  const due = await EmailLog.find({
    status: { $in: ['pending', 'failed'] },
    nextAttemptAt: { $ne: null, $lte: new Date() },
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  }).sort({ nextAttemptAt: 1 }).limit(limit).select('_id').lean();
  let sent = 0, failed = 0;
  for (const j of due) { if ((await deliverEmail(String(j._id))).ok) sent++; else failed++; }
  return { processed: due.length, sent, failed };
}

/** Queue and try to send straight away; if sending fails the job stays queued for retry. */
export async function sendNow(input: QueueInput) {
  const job = await queueEmail(input);
  if (!emailConfigured()) {
    job.lastError = 'Email sending is not set up yet. The email will be sent once RESEND_API_KEY and EMAIL_FROM are added.';
    await job.save();
    return { queued: true, sent: false, id: String(job._id), error: job.lastError };
  }
  const res = await deliverEmail(String(job._id));
  return { queued: true, sent: res.ok, id: String(job._id), error: res.error };
}
