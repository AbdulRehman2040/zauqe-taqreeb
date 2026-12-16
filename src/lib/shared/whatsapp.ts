import { formatPKR } from './format';

export interface WhatsAppDetails {
  eventType?: string;
  date?: string; // YYYY-MM-DD or readable
  guests?: number | string;
  location?: string;
  packageName?: string;
  pricePerHead?: number;
  estimatedTotal?: number;
  dishes?: string[];
  notes?: string;
  reference?: string;
  name?: string;
}

const readableDate = (v?: string) => {
  if (!v) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00+05:00`) : new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' });
};

/** Builds the WhatsApp message text from whatever details are known. */
export function buildWhatsAppMessage(d: WhatsAppDetails = {}, businessName = 'Zauq-e-Taqreeb'): string {
  const lines = [`Assalam-o-Alaikum ${businessName},`];
  if (d.reference) lines.push(`I have just sent an inquiry (Ref: ${d.reference}).`);
  lines.push(d.dishes?.length ? 'I would like a quotation for a custom menu.' : 'I would like to get a quotation for my event.');
  if (d.name) lines.push(`Name — ${d.name}`);
  if (d.eventType) lines.push(`Event Type — ${d.eventType}`);
  if (d.date) lines.push(`Date — ${readableDate(d.date)}`);
  if (d.guests) lines.push(`Guests — ${d.guests}`);
  if (d.location) lines.push(`Location — ${d.location}`);
  if (d.packageName) lines.push(`Package — ${d.packageName}`);
  if (d.pricePerHead) lines.push(`Price Per Head — ${formatPKR(d.pricePerHead)}`);
  if (d.estimatedTotal) lines.push(`Estimated Total — ${formatPKR(d.estimatedTotal)}`);
  if (d.dishes?.length) {
    lines.push('', 'Selected dishes:');
    d.dishes.forEach((x) => lines.push(`• ${x}`));
  }
  if (d.notes) lines.push('', `Notes — ${d.notes}`);
  lines.push('', 'Please confirm availability and share further details.', 'Thank you.');
  return lines.join('\n');
}

export const whatsappUrl = (number: string, message?: string) =>
  `https://wa.me/${number.replace(/\D/g, '')}${message ? `?text=${encodeURIComponent(message)}` : ''}`;

export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '').replace(/^0/, '+92')}`;
