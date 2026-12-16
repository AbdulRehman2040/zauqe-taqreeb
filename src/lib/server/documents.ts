import { Booking, Lead, Payment } from './models';
import { getPublicData } from './content';
import { env } from './env';
import type { BrandInfo, BookingEmailData } from './email/templates';
import type { PdfData, PdfKind } from './pdf';

export async function brandInfo(): Promise<BrandInfo> {
  const { content } = await getPublicData();
  const b = content.business;
  return { name: b.name, tagline: b.tagline, email: b.email, contacts: b.contacts, siteUrl: env.siteUrl };
}

type BookingLike = {
  reference: string; customerName: string; phone: string; email?: string | null; eventType?: string | null; eventDate: Date;
  eventTime?: string | null; venue?: string | null; address?: string | null; guests: number; menu?: { packageName?: string | null; items?: string[] } | null;
  pricePerHead: number; additionalCharges?: { label?: string | null; amount?: number | null }[]; discount?: number | null; total?: number | null;
  amountPaid?: number | null; balance?: number | null; notes?: string | null;
};

/** Recalculates booking money fields. Total = guests × price per head + extras − discount. */
export function computeBookingTotals(b: { guests: number; pricePerHead: number; additionalCharges?: { amount?: number | null }[]; discount?: number | null }, amountPaid: number) {
  const subtotal = Math.round(b.guests * b.pricePerHead);
  const extras = (b.additionalCharges ?? []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const total = Math.max(0, subtotal + extras - (Number(b.discount) || 0));
  const balance = Math.max(0, total - amountPaid);
  const paymentStatus: 'Unpaid' | 'Paid' | 'Partially Paid' = amountPaid <= 0 ? 'Unpaid' : amountPaid >= total ? 'Paid' : 'Partially Paid';
  return { subtotal, total, balance, amountPaid, paymentStatus };
}

export function bookingEmailData(b: BookingLike): BookingEmailData {
  return {
    reference: b.reference, customerName: b.customerName, eventType: b.eventType ?? undefined, eventDate: b.eventDate,
    eventTime: b.eventTime ?? undefined, venue: [b.venue, b.address].filter(Boolean).join(', ') || undefined, guests: b.guests,
    packageName: b.menu?.packageName ?? undefined, items: b.menu?.items ?? [], pricePerHead: b.pricePerHead, total: b.total ?? 0,
    amountPaid: b.amountPaid ?? 0, balance: b.balance ?? 0,
    additionalCharges: (b.additionalCharges ?? []).map((c) => ({ label: c.label ?? 'Additional charge', amount: c.amount ?? 0 })),
    discount: b.discount ?? 0,
  };
}

export async function bookingPdfData(bookingId: string, kind: Exclude<PdfKind, 'receipt'>): Promise<PdfData | null> {
  const b = await Booking.findById(bookingId).lean();
  if (!b) return null;
  const payments = await Payment.find({ booking: b._id }).sort({ receivedAt: 1 }).lean();
  return {
    kind,
    number: kind === 'quotation' ? b.reference.replace('ZET-BK', 'ZET-Q') : kind === 'invoice' ? b.reference.replace('ZET-BK', 'ZET-INV') : b.reference,
    issuedAt: new Date(),
    customer: { name: b.customerName, phone: b.phone, email: b.email ?? undefined },
    event: { type: b.eventType ?? undefined, date: b.eventDate, time: b.eventTime ?? undefined, venue: b.venue ?? undefined, address: b.address ?? undefined, guests: b.guests },
    menu: { packageName: b.menu?.packageName ?? undefined, items: b.menu?.items ?? [] },
    pricePerHead: b.pricePerHead,
    additionalCharges: (b.additionalCharges ?? []).map((c) => ({ label: c.label ?? 'Additional charge', amount: c.amount ?? 0 })),
    discount: b.discount ?? 0,
    total: b.total ?? 0,
    amountPaid: b.amountPaid ?? 0,
    balance: b.balance ?? 0,
    payments: payments.map((p) => ({ reference: p.reference, date: p.receivedAt, method: p.method ?? 'Cash', amount: p.amount })),
    validDays: kind === 'quotation' ? 7 : undefined,
  };
}

/** Quotation straight from an inquiry (before a booking exists). */
export async function leadQuotationPdfData(leadId: string, overrides?: { pricePerHead?: number; additionalCharges?: { label: string; amount: number }[]; discount?: number; items?: string[]; notes?: string }): Promise<PdfData | null> {
  const l = await Lead.findById(leadId).lean();
  if (!l) return null;
  // Without explicit overrides, use the quotation the team saved on the lead (so emailed PDFs match).
  const q = l.quotation;
  if (!overrides && q?.updatedAt) {
    overrides = {
      pricePerHead: q.pricePerHead ?? undefined, discount: q.discount ?? 0, notes: q.notes ?? undefined,
      items: q.items?.length ? q.items : undefined,
      additionalCharges: (q.additionalCharges ?? []).map((c) => ({ label: c.label ?? 'Additional charge', amount: c.amount ?? 0 })),
    };
  }
  const pricePerHead = overrides?.pricePerHead ?? l.packageSnapshot?.pricePerHead ?? 0;
  const additionalCharges = overrides?.additionalCharges ?? [];
  const discount = overrides?.discount ?? 0;
  const totals = computeBookingTotals({ guests: l.guests, pricePerHead, additionalCharges, discount }, 0);
  return {
    kind: 'quotation',
    number: l.reference.replace(/^ZET-/, 'ZET-Q-'),
    issuedAt: new Date(),
    customer: { name: l.name, phone: l.phone, email: l.email ?? undefined },
    event: { type: l.eventType, date: l.eventDate ?? null, time: l.eventTime ?? undefined, venue: [l.venue, l.area].filter(Boolean).join(', ') || undefined, guests: l.guests },
    menu: { packageName: l.packageSnapshot?.name ?? (l.isCustomMenu ? 'Custom menu' : undefined), items: overrides?.items ?? (l.customDishes?.length ? l.customDishes : l.packageSnapshot?.items ?? []) },
    pricePerHead, additionalCharges, discount, total: totals.total, amountPaid: 0, balance: totals.total,
    notes: overrides?.notes, validDays: 7,
  };
}

export async function receiptPdfData(paymentId: string): Promise<PdfData | null> {
  const p = await Payment.findById(paymentId).lean();
  if (!p) return null;
  const base = await bookingPdfData(String(p.booking), 'invoice');
  if (!base) return null;
  return { ...base, kind: 'receipt', number: p.reference, payment: { reference: p.reference, date: p.receivedAt, method: p.method ?? 'Cash', amount: p.amount } };
}
