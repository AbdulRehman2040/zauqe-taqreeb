import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { LOGO_PNG_BASE64 } from './logo-data';
import { formatPKR, formatDate } from '../shared/format';
import { displayPkPhone } from '../shared/phone';
import type { BrandInfo } from './email/templates';

export type PdfKind = 'quotation' | 'invoice' | 'confirmation' | 'receipt';

export interface PdfData {
  kind: PdfKind;
  number: string; // document reference
  issuedAt: Date;
  customer: { name: string; phone: string; email?: string };
  event: { type?: string; date?: Date | string | null; time?: string; venue?: string; address?: string; guests: number };
  menu: { packageName?: string; items: string[] };
  pricePerHead: number;
  additionalCharges: { label: string; amount: number }[];
  discount: number;
  total: number;
  amountPaid: number;
  balance: number;
  payments?: { reference: string; date: Date | string; method: string; amount: number }[];
  payment?: { reference: string; date: Date | string; method: string; amount: number };
  notes?: string;
  validDays?: number;
}

const BLACK = rgb(0.043, 0.043, 0.043);
const GOLD = rgb(0.83, 0.686, 0.404);
const MUTED = rgb(0.43, 0.4, 0.35);
const LINE = rgb(0.91, 0.875, 0.8);
const IVORY = rgb(0.98, 0.969, 0.941);

/** Standard PDF fonts only cover Latin-1, so replace anything else. */
const safe = (v: unknown) =>
  String(v ?? '')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...')
    .replace(/[•·]/g, '-').replace(/×/g, 'x')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of safe(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > width && line) { out.push(line); line = word; } else line = test;
    }
    out.push(line);
  }
  return out;
}

const TITLES: Record<PdfKind, string> = {
  quotation: 'QUOTATION', invoice: 'INVOICE', confirmation: 'BOOKING CONFIRMATION', receipt: 'PAYMENT RECEIPT',
};

export async function renderPdf(brand: BrandInfo, d: PdfData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${TITLES[d.kind]} ${d.number} - ${brand.name}`);
  pdf.setAuthor(brand.name);
  pdf.setCreator(brand.name);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(Buffer.from(LOGO_PNG_BASE64, 'base64'));

  const W = 595.28, H = 841.89, M = 48;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H;

  const text = (s: string, x: number, yy: number, size = 10, font = sans, color = BLACK) => page.drawText(safe(s), { x, y: yy, size, font, color });
  const right = (s: string, xr: number, yy: number, size = 10, font = sans, color = BLACK) => text(s, xr - font.widthOfTextAtSize(safe(s), size), yy, size, font, color);

  const header = () => {
    page.drawRectangle({ x: 0, y: H - 118, width: W, height: 118, color: BLACK });
    page.drawRectangle({ x: 0, y: H - 120, width: W, height: 2, color: GOLD });
    page.drawImage(logo, { x: M, y: H - 102, width: 84, height: 84 });
    text(brand.name.toUpperCase(), M + 100, H - 52, 20, serifBold, GOLD);
    text(brand.tagline.toUpperCase(), M + 100, H - 70, 8.5, sans, rgb(0.906, 0.796, 0.545));
    text('Catering & Event Planning · Karachi, Pakistan', M + 100, H - 86, 8.5, sans, rgb(0.8, 0.78, 0.74));
    right(TITLES[d.kind], W - M, H - 52, 13, sansBold, GOLD);
    right(d.number, W - M, H - 70, 10, sans, rgb(0.95, 0.94, 0.9));
    right(`Date: ${formatDate(d.issuedAt)}`, W - M, H - 86, 9, sans, rgb(0.8, 0.78, 0.74));
    y = H - 150;
  };
  const ensure = (need: number) => {
    if (y - need < 90) { footer(); page = pdf.addPage([W, H]); header(); }
  };
  const footer = () => {
    page.drawLine({ start: { x: M, y: 62 }, end: { x: W - M, y: 62 }, thickness: 0.6, color: LINE });
    const c = brand.contacts.map((x) => `${x.name}: ${x.phone}`).join('    ');
    text(c, M, 48, 8.5, sans, MUTED);
    text(`${brand.email}   ·   ${brand.siteUrl.replace(/^https?:\/\//, '')}`, M, 36, 8.5, sans, MUTED);
  };

  header();

  // Bill to / event boxes
  const colW = (W - 2 * M - 16) / 2;
  const box = (x: number, title: string, lines: string[]) => {
    const h = 22 + lines.length * 14 + 10;
    page.drawRectangle({ x, y: y - h, width: colW, height: h, color: IVORY, borderColor: LINE, borderWidth: 0.6 });
    text(title, x + 12, y - 16, 8, sansBold, MUTED);
    lines.forEach((l, i) => text(l, x + 12, y - 32 - i * 14, 10, i === 0 ? sansBold : sans));
    return h;
  };
  const left = [d.customer.name, displayPkPhone(d.customer.phone), d.customer.email ?? ''].filter(Boolean);
  const ev = [
    d.event.type ?? 'Event',
    d.event.date ? `${formatDate(d.event.date)}${d.event.time ? `, ${d.event.time}` : ''}` : 'Date to be confirmed',
    d.event.venue ? `Venue: ${d.event.venue}` : '', d.event.address ? d.event.address : '', `Guests: ${d.event.guests}`,
  ].filter(Boolean).map((l) => safe(l).slice(0, 60));
  const h1 = box(M, d.kind === 'receipt' ? 'RECEIVED FROM' : 'PREPARED FOR', left);
  const h2 = box(M + colW + 16, 'EVENT', ev);
  y -= Math.max(h1, h2) + 26;

  if (d.kind === 'receipt' && d.payment) {
    text('Payment received', M, y, 14, serifBold); y -= 22;
    const rowsR: [string, string][] = [
      ['Receipt number', d.payment.reference], ['Date received', formatDate(d.payment.date)], ['Method', d.payment.method],
      ['Amount received', formatPKR(d.payment.amount)], ['Booking total', formatPKR(d.total)], ['Total paid to date', formatPKR(d.amountPaid)], ['Remaining balance', formatPKR(d.balance)],
    ];
    for (const [k, v] of rowsR) {
      text(k, M, y, 10.5, sans, MUTED); right(v, W - M, y, 10.5, k === 'Amount received' ? sansBold : sans);
      page.drawLine({ start: { x: M, y: y - 7 }, end: { x: W - M, y: y - 7 }, thickness: 0.5, color: LINE }); y -= 24;
    }
  } else {
    // Menu
    text(d.menu.packageName ? `Menu: ${d.menu.packageName}` : 'Menu', M, y, 14, serifBold); y -= 20;
    const half = Math.ceil(d.menu.items.length / 2);
    const colItems = [d.menu.items.slice(0, half), d.menu.items.slice(half)];
    const startY = y;
    colItems.forEach((list, ci) => {
      let yy = startY;
      list.forEach((it) => { page.drawRectangle({ x: M + ci * (colW + 16), y: yy + 2.5, width: 3, height: 3, color: GOLD }); text(it, M + ci * (colW + 16) + 10, yy, 10.5, serif); yy -= 16; });
    });
    y = startY - half * 16 - 18;

    // Charges table
    ensure(160);
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 22, color: BLACK });
    text('DESCRIPTION', M + 10, y + 1, 8.5, sansBold, GOLD); right('AMOUNT (PKR)', W - M - 10, y + 1, 8.5, sansBold, GOLD);
    y -= 26;
    const line = (label: string, amount: string, bold = false) => {
      ensure(30);
      text(label, M + 10, y, 10.5, bold ? sansBold : sans); right(amount, W - M - 10, y, 10.5, bold ? sansBold : sans);
      page.drawLine({ start: { x: M, y: y - 8 }, end: { x: W - M, y: y - 8 }, thickness: 0.5, color: LINE }); y -= 24;
    };
    line(`Catering: ${d.event.guests} guests x ${formatPKR(d.pricePerHead)} per head`, formatPKR(d.event.guests * d.pricePerHead));
    d.additionalCharges.forEach((c) => line(c.label, formatPKR(c.amount)));
    if (d.discount) line('Discount', `- ${formatPKR(d.discount)}`);
    line('Total', formatPKR(d.total), true);
    if (d.kind !== 'quotation') {
      line('Paid to date', formatPKR(d.amountPaid));
      line('Remaining balance', formatPKR(d.balance), true);
    }

    if (d.kind === 'invoice' && d.payments?.length) {
      y -= 8; ensure(40 + d.payments.length * 18);
      text('Payments received', M, y, 12, serifBold); y -= 18;
      d.payments.forEach((p) => {
        text(`${formatDate(p.date)}  ·  ${p.method}  ·  ${p.reference}`, M, y, 9.5, sans, MUTED); right(formatPKR(p.amount), W - M, y, 9.5); y -= 16;
      });
    }
  }

  // Notes
  y -= 10;
  const notes: string[] = [];
  if (d.kind === 'quotation') {
    notes.push('This quotation is based on the menu and guest count shown. All amounts are in Pakistani Rupees (PKR).');
    notes.push('Your booking is confirmed only after our team confirms the date and menu with you.');
    if (d.validDays) notes.push(`Prices in this quotation are held for ${d.validDays} days from the date above.`);
  }
  if (d.notes) notes.push(d.notes);
  if (notes.length) {
    const lines = notes.flatMap((n) => wrap(n, sans, 9.5, W - 2 * M - 24));
    ensure(lines.length * 14 + 30);
    const h = lines.length * 14 + 20;
    page.drawRectangle({ x: M, y: y - h, width: W - 2 * M, height: h, color: IVORY });
    page.drawRectangle({ x: M, y: y - h, width: 3, height: h, color: GOLD });
    lines.forEach((l, i) => text(l, M + 14, y - 16 - i * 14, 9.5, sans, MUTED));
    y -= h + 16;
  }
  ensure(40);
  text('Thank you for choosing us for your celebration.', M, y, 12, serif, BLACK);
  footer();
  return pdf.save();
}
