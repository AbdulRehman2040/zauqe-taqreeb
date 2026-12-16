import { Booking, Payment } from './models';
import { sendNow, type AttachmentKind } from './email';
import { brandInfo, bookingEmailData } from './documents';
import { quotationEmail, bookingConfirmationEmail, paymentReceiptEmail, eventReminderEmail, invoiceEmail } from './email/templates';

export type BookingEmailKind = 'quotation' | 'confirmation' | 'invoice' | 'reminder';

/** Sends a booking document by email (with its PDF). Failed sends stay queued for retry. */
export async function sendBookingEmail(bookingId: string, kind: BookingEmailKind) {
  const b = await Booking.findById(bookingId).lean();
  if (!b) throw new Error('Booking not found');
  if (!b.email) return { sent: false, error: 'This booking has no email address.' };
  const brand = await brandInfo();
  const data = bookingEmailData(b);
  const related = { kind: 'booking', id: String(b._id), reference: b.reference };
  let mail: { subject: string; html: string; text: string };
  let attach: { filename: string; kind: AttachmentKind } | null = null;
  if (kind === 'quotation') { mail = quotationEmail(brand, { ...data, reference: b.reference.replace('ZET-BK', 'ZET-Q'), validDays: 7 }); attach = { filename: `${b.reference.replace('ZET-BK', 'ZET-Q')}.pdf`, kind: 'quotation-booking' }; }
  else if (kind === 'confirmation') { mail = bookingConfirmationEmail(brand, data); attach = { filename: `${b.reference}-confirmation.pdf`, kind: 'confirmation' }; }
  else if (kind === 'invoice') {
    mail = invoiceEmail(brand, { ...data, invoiceNumber: b.reference.replace('ZET-BK', 'ZET-INV') });
    attach = { filename: `${b.reference.replace('ZET-BK', 'ZET-INV')}.pdf`, kind: 'invoice' };
  } else mail = eventReminderEmail(brand, data);
  return sendNow({ to: b.email, ...mail, template: kind === 'reminder' ? 'event-reminder' : kind, related, attachments: attach ? [{ ...attach, refId: String(b._id) }] : [] });
}

export async function sendPaymentReceipt(paymentId: string) {
  const p = await Payment.findById(paymentId).lean();
  if (!p) throw new Error('Payment not found');
  const b = await Booking.findById(p.booking).lean();
  if (!b?.email) return { sent: false, error: 'This booking has no email address.' };
  const mail = paymentReceiptEmail(await brandInfo(), bookingEmailData(b), { reference: p.reference, amount: p.amount, method: p.method ?? 'Cash', receivedAt: p.receivedAt });
  return sendNow({ to: b.email, ...mail, template: 'payment-receipt', related: { kind: 'booking', id: String(b._id), reference: b.reference }, attachments: [{ filename: `${p.reference}.pdf`, kind: 'receipt', refId: String(p._id) }] });
}
