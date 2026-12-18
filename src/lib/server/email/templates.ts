import { escapeHtml as e } from '../security';
import { formatPKR, formatDate } from '../../shared/format';
import { displayPkPhone } from '../../shared/phone';
import { whatsappUrl, buildWhatsAppMessage } from '../../shared/whatsapp';

export interface BrandInfo {
  name: string;
  tagline: string;
  email: string;
  contacts: { name: string; phone: string; whatsapp: string }[];
  siteUrl: string;
}

const C = { black: '#0B0B0B', charcoal: '#171717', gold: '#D4AF67', soft: '#E7CB8B', ivory: '#FAF7F0', text: '#2B2620', muted: '#6E655A', line: '#E8DFCC' };

function layout(brand: BrandInfo, opts: { preheader: string; title: string; body: string }) {
  const contacts = brand.contacts
    .map((c) => `${e(c.name)}: <a href="tel:${e(c.phone)}" style="color:${C.gold};text-decoration:none">${e(c.phone)}</a>`)
    .join(' &nbsp;·&nbsp; ');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${e(opts.title)}</title></head>
<body style="margin:0;padding:0;background:${C.ivory};font-family:Arial,Helvetica,sans-serif;color:${C.text}">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${e(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line}">
<tr><td align="center" style="background:${C.black};padding:28px 24px 22px;border-bottom:2px solid ${C.gold}">
  <img src="${e(brand.siteUrl)}/brand/logo-crest-192.png" width="84" height="84" alt="${e(brand.name)}" style="display:block;border:0;border-radius:50%">
  <div style="font-family:Georgia,'Times New Roman',serif;color:${C.gold};font-size:22px;letter-spacing:3px;margin-top:12px;text-transform:uppercase">${e(brand.name)}</div>
  <div style="color:${C.soft};font-size:11px;letter-spacing:2px;margin-top:4px;text-transform:uppercase">${e(brand.tagline)}</div>
</td></tr>
<tr><td style="padding:32px 28px 8px">
  <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:24px;line-height:1.3;color:${C.black}">${e(opts.title)}</h1>
  ${opts.body}
</td></tr>
<tr><td style="padding:8px 28px 28px">
  <div style="border-top:1px solid ${C.line};padding-top:16px;font-size:12px;line-height:1.7;color:${C.muted}">
    ${contacts}<br>
    <a href="mailto:${e(brand.email)}" style="color:${C.muted}">${e(brand.email)}</a> &nbsp;·&nbsp; Karachi, Pakistan
  </div>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

const p = (html: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65">${html}</p>`;

function rows(items: Array<[string, string | number | null | undefined]>) {
  const r = items
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid ${C.line};font-size:13px;color:${C.muted};width:42%;vertical-align:top">${e(k)}</td><td style="padding:9px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.black};vertical-align:top">${e(v)}</td></tr>`)
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px">${r}</table>`;
}

function button(label: string, href: string, primary = true) {
  return `<a href="${e(href)}" style="display:inline-block;margin:0 8px 10px 0;padding:12px 20px;font-size:14px;font-weight:bold;text-decoration:none;${primary ? `background:${C.black};color:${C.gold};border:1px solid ${C.black}` : `background:#fff;color:${C.black};border:1px solid ${C.gold}`}">${e(label)}</a>`;
}

function note(html: string) {
  return `<div style="margin:4px 0 20px;padding:14px 16px;background:${C.ivory};border-left:3px solid ${C.gold};font-size:13px;line-height:1.6">${html}</div>`;
}

export interface LeadEmailData {
  reference: string; name: string; phone: string; email?: string; eventType: string; eventDate?: Date | string | null;
  eventTime?: string; venue?: string; area?: string; city?: string; guests: number; packageName?: string; pricePerHead?: number;
  customDishes?: string[]; estimatedAmount?: number | null; message?: string; preferredContact?: string; source?: string; adminUrl: string;
  formType?: 'quote' | 'contact' | 'quick';
}

const plain = (lines: Array<string | number | false | null | undefined>) => lines.filter(Boolean).join('\n');

export function adminNotification(brand: BrandInfo, l: LeadEmailData) {
  const subject = `${l.formType === 'contact' ? 'New Contact Request' : 'New Quote Request'} | ${brand.name} | ${l.reference}`;
  const venue = [l.venue, l.area, l.city].filter(Boolean).join(', ');
  const wa = whatsappUrl(l.phone, `Assalam-o-Alaikum ${l.name}, thank you for your inquiry ${l.reference} with ${brand.name}.`);
  const body = [
    p(`A new inquiry has arrived from the website. Reference <strong>${e(l.reference)}</strong>.`),
    rows([
      ['Inquiry reference', l.reference], ['Customer name', l.name], ['Phone', displayPkPhone(l.phone)], ['Email', l.email],
      ['Event type', l.eventType], ['Date', l.eventDate ? formatDate(l.eventDate) + (l.eventTime ? `, ${l.eventTime}` : '') : 'Not given'],
      ['Venue', venue || 'Not given'], ['Guests', l.guests], ['Package', l.packageName ? `${l.packageName}${l.pricePerHead ? ` (${formatPKR(l.pricePerHead)} per head)` : ''}` : 'Custom / not chosen'],
      ['Custom dishes', l.customDishes?.length ? l.customDishes.join(', ') : undefined],
      ['Estimated amount', l.estimatedAmount ? `${formatPKR(l.estimatedAmount)} (estimate)` : 'Quote required'],
      ['Preferred contact', l.preferredContact], ['Lead source', l.source], ['Customer message', l.message],
    ]),
    `<div style="margin:0 0 18px">${button('View Lead', l.adminUrl)}${button('Contact on WhatsApp', wa, false)}${button('Call Customer', `tel:+${l.phone}`, false)}</div>`,
  ].join('');
  const text = plain([
    `New catering inquiry ${l.reference}`, `Name: ${l.name}`, `Phone: ${displayPkPhone(l.phone)}`, l.email && `Email: ${l.email}`,
    `Event: ${l.eventType}`, l.eventDate && `Date: ${formatDate(l.eventDate)}`, venue && `Venue: ${venue}`, `Guests: ${l.guests}`,
    l.packageName && `Package: ${l.packageName}`, l.customDishes?.length && `Dishes: ${l.customDishes.join(', ')}`,
    l.estimatedAmount && `Estimate: ${formatPKR(l.estimatedAmount)}`, l.message && `Message: ${l.message}`, `View lead: ${l.adminUrl}`,
  ]);
  return { subject, html: layout(brand, { preheader: `${l.name} · ${l.eventType} · ${l.guests} guests`, title: 'New catering inquiry', body }), text };
}

export function customerConfirmation(brand: BrandInfo, l: LeadEmailData) {
  const subject = `We've Received Your Inquiry | ${brand.name}`;
  const venue = [l.venue, l.area, l.city].filter(Boolean).join(', ');
  const primary = brand.contacts[0];
  const waMsg = buildWhatsAppMessage({ reference: l.reference, name: l.name, eventType: l.eventType, guests: l.guests, packageName: l.packageName }, brand.name);
  const body = [
    p(`Assalam-o-Alaikum ${e(l.name)},`),
    p(`Thank you for considering ${e(brand.name)} for your special occasion.`),
    p('We have received your catering inquiry. Our team will contact you to discuss your requirements and availability.'),
    note(`<strong>Your inquiry reference: ${e(l.reference)}</strong><br>Your booking is <strong>pending confirmation</strong>. Nothing is booked until our team confirms your date and menu with you.`),
    `<div style="font-family:Georgia,serif;font-size:17px;margin:0 0 4px;color:${C.black}">Event summary</div>`,
    rows([
      ['Event type', l.eventType], ['Date', l.eventDate ? formatDate(l.eventDate) + (l.eventTime ? `, ${l.eventTime}` : '') : 'To be confirmed'],
      ['Venue', venue || undefined], ['Guests', l.guests],
      ['Package', l.packageName ? `${l.packageName}${l.pricePerHead ? ` (${formatPKR(l.pricePerHead)} per head)` : ''}` : undefined],
      ['Selected dishes', l.customDishes?.length ? l.customDishes.join(', ') : undefined],
      ['Estimated total', l.estimatedAmount ? `${formatPKR(l.estimatedAmount)} (estimate based on listed menu prices; final amount confirmed by our team)` : undefined],
    ]),
    p('If you would like to speak to us sooner, call or message us:'),
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${brand.contacts
      .map((c) => `<tr><td style="padding:4px 14px 4px 0;font-size:14px">${e(c.name)}</td><td style="padding:4px 0;font-size:14px"><a href="tel:${e(c.phone)}" style="color:${C.black}">${e(c.phone)}</a> &nbsp; <a href="https://wa.me/${e(c.whatsapp)}" style="color:#1f7a4d">WhatsApp</a></td></tr>`)
      .join('')}</table>`,
    primary ? `<div style="margin:0 0 18px">${button('Continue on WhatsApp', whatsappUrl(primary.whatsapp, waMsg))}</div>` : '',
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  const text = plain([
    `Assalam-o-Alaikum ${l.name},`, '', `Thank you for considering ${brand.name} for your special occasion.`,
    'We have received your catering inquiry. Our team will contact you to discuss your requirements and availability.', '',
    `Inquiry reference: ${l.reference}`, 'Your booking is pending confirmation.', '',
    `Event: ${l.eventType}`, l.eventDate && `Date: ${formatDate(l.eventDate)}`, `Guests: ${l.guests}`, l.packageName && `Package: ${l.packageName}`, '',
    ...brand.contacts.map((c) => `${c.name}: ${c.phone}`), '', `Team ${brand.name}`,
  ]);
  return { subject, html: layout(brand, { preheader: `Reference ${l.reference}. Your booking is pending confirmation.`, title: "We've received your inquiry", body }), text };
}

export interface BookingEmailData {
  reference: string; customerName: string; eventType?: string; eventDate: Date | string; eventTime?: string; venue?: string; guests: number;
  packageName?: string; items: string[]; pricePerHead: number; total: number; amountPaid: number; balance: number;
  additionalCharges?: { label: string; amount: number }[]; discount?: number;
}

function moneyRows(b: BookingEmailData) {
  return rows([
    [`Menu (${b.guests} guests × ${formatPKR(b.pricePerHead)})`, formatPKR(b.guests * b.pricePerHead)],
    ...((b.additionalCharges ?? []).map((c) => [c.label, formatPKR(c.amount)] as [string, string])),
    ['Discount', b.discount ? `− ${formatPKR(b.discount)}` : undefined],
    ['Total', formatPKR(b.total)], ['Paid so far', formatPKR(b.amountPaid)], ['Remaining balance', formatPKR(b.balance)],
  ]);
}

function eventRows(b: BookingEmailData) {
  return rows([
    ['Reference', b.reference], ['Event', b.eventType], ['Date', formatDate(b.eventDate) + (b.eventTime ? `, ${b.eventTime}` : '')],
    ['Venue', b.venue], ['Guests', b.guests], ['Menu', b.packageName ? `${b.packageName}: ${b.items.join(', ')}` : b.items.join(', ')],
  ]);
}

export function quotationEmail(brand: BrandInfo, b: BookingEmailData & { validDays?: number }) {
  const subject = `Your Catering Quotation ${b.reference} | ${brand.name}`;
  const body = [
    p(`Assalam-o-Alaikum ${e(b.customerName)},`),
    p('Thank you for your interest. Please find your quotation below. A PDF copy is attached.'),
    eventRows(b), moneyRows(b),
    note(`This quotation is based on the menu and guest count above. Your booking is confirmed only once our team confirms the date with you.${b.validDays ? ` Prices are held for ${b.validDays} days.` : ''}`),
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  return { subject, html: layout(brand, { preheader: `Quotation for ${b.guests} guests: ${formatPKR(b.total)}`, title: 'Your catering quotation', body }), text: `Quotation ${b.reference}: ${formatPKR(b.total)} for ${b.guests} guests. PDF attached.` };
}

export function bookingConfirmationEmail(brand: BrandInfo, b: BookingEmailData) {
  const subject = `Booking Confirmed ${b.reference} | ${brand.name}`;
  const body = [
    p(`Assalam-o-Alaikum ${e(b.customerName)},`),
    p(`Your event with ${e(brand.name)} is confirmed. Here are the details we have on record. A PDF confirmation is attached.`),
    eventRows(b), moneyRows(b),
    p('If anything needs to change, please call or message us as early as possible.'),
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  return { subject, html: layout(brand, { preheader: `${formatDate(b.eventDate)} · ${b.guests} guests`, title: 'Your booking is confirmed', body }), text: `Booking ${b.reference} confirmed for ${formatDate(b.eventDate)}. Total ${formatPKR(b.total)}, balance ${formatPKR(b.balance)}.` };
}

export function paymentReceiptEmail(brand: BrandInfo, b: BookingEmailData, pay: { reference: string; amount: number; method: string; receivedAt: Date | string }) {
  const subject = `Payment Receipt ${pay.reference} | ${brand.name}`;
  const body = [
    p(`Assalam-o-Alaikum ${e(b.customerName)},`),
    p(`Thank you. We have received your payment of <strong>${e(formatPKR(pay.amount))}</strong> for booking ${e(b.reference)}.`),
    rows([['Receipt', pay.reference], ['Amount', formatPKR(pay.amount)], ['Method', pay.method], ['Received on', formatDate(pay.receivedAt)], ['Booking', b.reference], ['Event date', formatDate(b.eventDate)]]),
    moneyRows(b),
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  return { subject, html: layout(brand, { preheader: `Received ${formatPKR(pay.amount)}. Balance ${formatPKR(b.balance)}.`, title: 'Payment received', body }), text: `Payment ${pay.reference}: ${formatPKR(pay.amount)} received. Balance ${formatPKR(b.balance)}.` };
}

export function eventReminderEmail(brand: BrandInfo, b: BookingEmailData) {
  const subject = `Event Reminder ${b.reference} | ${brand.name}`;
  const body = [
    p(`Assalam-o-Alaikum ${e(b.customerName)},`),
    p(`This is a friendly reminder that your event with ${e(brand.name)} is coming up on <strong>${e(formatDate(b.eventDate))}</strong>.`),
    eventRows(b),
    b.balance > 0 ? note(`Remaining balance: <strong>${e(formatPKR(b.balance))}</strong>.`) : '',
    p('If you need to confirm any final details, such as the guest count or serving time, please call or message us.'),
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  return { subject, html: layout(brand, { preheader: `Your event on ${formatDate(b.eventDate)}`, title: 'Your event is coming up', body }), text: `Reminder: your event ${b.reference} is on ${formatDate(b.eventDate)}.` };
}

export function passwordResetEmail(brand: BrandInfo, name: string, url: string, minutes: number) {
  const body = [
    p(`Hello ${e(name)},`),
    p(`Someone asked to reset the password for your ${e(brand.name)} admin account. If this was you, use the button below. The link works once and expires in ${minutes} minutes.`),
    `<div style="margin:0 0 18px">${button('Reset password', url)}</div>`,
    p('If you did not ask for this, you can ignore this email. Your password will not change.'),
  ].join('');
  return { subject: `Reset your admin password | ${brand.name}`, html: layout(brand, { preheader: 'Password reset link', title: 'Reset your password', body }), text: `Reset your password: ${url} (expires in ${minutes} minutes)` };
}

export function testEmail(brand: BrandInfo, by: string) {
  const body = [p(`This is a test email sent from the ${e(brand.name)} admin panel by ${e(by)}.`), p('If you can read this, email sending is working.')];
  return { subject: `Test email | ${brand.name}`, html: layout(brand, { preheader: 'Email test', title: 'Email test successful', body: body.join('') }), text: 'Email test successful.' };
}

export function invoiceEmail(brand: BrandInfo, b: BookingEmailData & { invoiceNumber: string }) {
  const subject = `Invoice ${b.invoiceNumber} | ${brand.name}`;
  const body = [
    p(`Assalam-o-Alaikum ${e(b.customerName)},`),
    p(`Please find the invoice for your booking ${e(b.reference)} below. A PDF copy is attached.`),
    eventRows(b), moneyRows(b),
    b.balance > 0 ? note(`Amount due: <strong>${e(formatPKR(b.balance))}</strong>. Please contact us to arrange payment.`) : note('This booking is fully paid. Thank you.'),
    p(`Warm regards,<br>Team ${e(brand.name)}`),
  ].join('');
  return { subject, html: layout(brand, { preheader: `Total ${formatPKR(b.total)} · Balance ${formatPKR(b.balance)}`, title: 'Your invoice', body }), text: `Invoice ${b.invoiceNumber}: total ${formatPKR(b.total)}, balance ${formatPKR(b.balance)}. PDF attached.` };
}

export interface PartialLeadData {
  reference: string; name: string; phone: string; email?: string; stage: string;
  eventType?: string; guests?: number; eventDate?: Date; area?: string; startedAt: Date; adminUrl: string;
}

/** Sent to the team when someone gave their name and number in the home page quick quote but did not finish it. */
export function partialLeadNotification(brand: BrandInfo, l: PartialLeadData) {
  const subject = `Unfinished Quote, please call | ${l.name} | ${l.reference}`;
  const wa = whatsappUrl(l.phone, `Assalam-o-Alaikum ${l.name}, this is ${brand.name}. You started a catering quote on our website. How can we help with your event?`);
  const step = l.stage === 'event' ? 'gave their event details but did not choose a menu' : 'gave their name and number but stopped before the event details';
  const body = [
    p(`${e(l.name)} started a quote on the website and ${step}. A quick call or WhatsApp usually wins these back.`),
    rows([
      ['Reference', l.reference], ['Customer name', l.name], ['Phone', displayPkPhone(l.phone)], ['Email', l.email],
      ['Event type', l.eventType], ['Guests', l.guests], ['Date', l.eventDate ? formatDate(l.eventDate) : undefined], ['Area', l.area],
      ['Started', formatDate(l.startedAt)],
    ]),
    `<div style="margin:0 0 18px">${button('Call Customer', `tel:+${l.phone}`)}${button('WhatsApp', wa, false)}${button('View Lead', l.adminUrl, false)}</div>`,
  ].join('');
  const text = plain([
    `Unfinished quote ${l.reference}: please call`, `Name: ${l.name}`, `Phone: ${displayPkPhone(l.phone)}`, l.email && `Email: ${l.email}`,
    l.eventType && `Event: ${l.eventType}`, l.guests && `Guests: ${l.guests}`, l.area && `Area: ${l.area}`, `View lead: ${l.adminUrl}`,
  ]);
  return { subject, html: layout(brand, { preheader: `${l.name} · ${displayPkPhone(l.phone)}`, title: 'Unfinished quote request', body }), text };
}
