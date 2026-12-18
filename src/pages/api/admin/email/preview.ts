import type { APIRoute } from 'astro';
import { handler, json, HttpError, requirePermission } from '../../../../lib/server/api';
import * as T from '../../../../lib/server/email/templates';
import { brandInfo } from '../../../../lib/server/documents';
import { env } from '../../../../lib/server/env';

export const prerender = false;

/** Renders each email template with sample data so the team can see what customers receive. */
export const GET: APIRoute = handler(async ({ url, locals }) => {
  requirePermission(locals, 'email.view');
  const brand = await brandInfo();
  const eventDate = new Date(Date.now() + 21 * 86400_000);
  const lead: T.LeadEmailData = {
    reference: 'ZET-2026-00001', name: 'Sample Customer', phone: '923001234567', email: 'customer@example.com', eventType: 'Wedding', eventDate,
    eventTime: '19:30', venue: 'Sample Banquet Hall', area: 'Gulshan-e-Iqbal', city: 'Karachi', guests: 300, packageName: 'Signature', pricePerHead: 1010,
    customDishes: [], estimatedAmount: 303000, message: 'Sample message from the customer.', preferredContact: 'WhatsApp', source: 'Instagram',
    adminUrl: `${env.siteUrl}/admin/leads`,
  };
  const booking: T.BookingEmailData = {
    reference: 'ZET-BK-2026-00001', customerName: 'Sample Customer', eventType: 'Wedding', eventDate, eventTime: '19:30', venue: 'Sample Banquet Hall', guests: 300,
    packageName: 'Signature', items: ['Chicken Yakhni Pulao', 'Chicken Green Karahi', 'Naan', 'Raita'], pricePerHead: 1010, total: 313000, amountPaid: 100000, balance: 213000,
    additionalCharges: [{ label: 'Live BBQ counter', amount: 10000 }], discount: 0,
  };
  const templates: Record<string, () => { subject: string; html: string }> = {
    'admin-notification': () => T.adminNotification(brand, lead),
    'customer-confirmation': () => T.customerConfirmation(brand, lead),
    quotation: () => T.quotationEmail(brand, { ...booking, reference: 'ZET-Q-2026-00001', validDays: 7 }),
    confirmation: () => T.bookingConfirmationEmail(brand, booking),
    invoice: () => T.invoiceEmail(brand, { ...booking, invoiceNumber: 'ZET-INV-2026-00001' }),
    'payment-receipt': () => T.paymentReceiptEmail(brand, booking, { reference: 'ZET-PAY-2026-00001', amount: 100000, method: 'Bank Transfer', receivedAt: new Date() }),
    'event-reminder': () => T.eventReminderEmail(brand, booking),
    'password-reset': () => T.passwordResetEmail(brand, 'Admin', `${env.siteUrl}/admin/reset-password?token=sample`, 30),
  };
  const name = url.searchParams.get('template') ?? 'admin-notification';
  const fn = templates[name];
  if (!fn) throw new HttpError(404, 'Unknown template.');
  const m = fn();
  return json({ templates: Object.keys(templates), subject: m.subject, html: m.html });
});
