import type { PublicData } from './content';
import { areas } from '../../data/areas';
import { formatPKR } from '../shared/format';

/**
 * Plain Markdown summaries of the site for AI assistants (the llms.txt convention).
 * Built from the same published content as the pages, so prices and menus never drift.
 */
const socialNames: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };

export function buildLlmsText(data: PublicData, origin: string, full: boolean): string {
  const c = data.content;
  const b = c.business;
  const pkgs = data.packages;
  const min = pkgs.length ? Math.min(...pkgs.map((p) => p.pricePerHead)) : 0;
  const max = pkgs.length ? Math.max(...pkgs.map((p) => p.pricePerHead)) : 0;
  const minGuests = pkgs.length ? Math.min(...pkgs.map((p) => p.minGuests)) : 0;
  const link = (path: string) => `${origin}${path}`;
  const line = (s: string) => s.replace(/\s+/g, ' ').trim();
  const out: string[] = [];

  out.push(`# ${b.name}`, '');
  out.push(`> ${b.name} is a Pakistani catering and event planning service in ${b.city}, ${b.country}. It caters weddings, valimas, mehndis, birthdays, corporate events and family dawats at venues and homes across ${b.city}.${pkgs.length ? ` Set packages cost ${formatPKR(min)} to ${formatPKR(max)} per person, for a minimum of ${minGuests} guests,` : ''} and customers can also build their own menu dish by dish.`, '');

  out.push('## Key facts', '');
  out.push(`- Business: ${b.name} (also written Zauq e Taqreeb), catering and event planning`);
  out.push(`- Tagline: ${b.tagline}`);
  out.push(`- Location and service area: ${b.city}, ${b.country}. Events at marquees, banquet halls, homes and offices across ${b.city}`);
  out.push('- Cuisine: Pakistani, including biryani, karahi, BBQ and grill, kunna, breads, desserts and chai');
  if (pkgs.length) out.push(`- Prices: ${pkgs.length} set packages from ${formatPKR(min)} to ${formatPKR(max)} per person, minimum ${minGuests} guests`);
  out.push(`- How to book: request a quotation at ${link('/quote')}, or call or WhatsApp the team. The team confirms the date and sends a written quotation`);
  for (const p of b.contacts) out.push(`- Contact: ${p.name}, phone and WhatsApp ${p.phone} (+${p.whatsapp})`);
  if (b.email) out.push(`- Email: ${b.email}`);
  const socials = Object.entries(b.social).filter(([, v]) => v);
  if (socials.length) out.push(`- Social: ${socials.map(([k, v]) => `${socialNames[k] ?? k} ${v}`).join(', ')}`);
  out.push(`- Website: ${link('/')}`, '');

  if (pkgs.length) {
    out.push('## Catering packages (price per person)', '');
    for (const p of pkgs) {
      out.push(full
        ? `### ${p.name}: ${formatPKR(p.pricePerHead)} per person, minimum ${p.minGuests} guests\n\nMenu: ${p.items.join(', ')}.${p.summary ? `\n\n${line(p.summary)}` : ''}\n\nPage: ${link(`/packages/${p.slug}`)}\n`
        : `- [${p.name} package](${link(`/packages/${p.slug}`)}): ${formatPKR(p.pricePerHead)} per person, minimum ${p.minGuests} guests. Menu: ${p.items.join(', ')}`);
    }
    out.push('');
  }

  if (data.services.length) {
    out.push('## Services', '');
    for (const s of data.services) out.push(`- [${s.title}](${link(`/services/${s.slug}`)}): ${line(s.summary)}${full && s.body ? ` ${line(s.body)}` : ''}`);
    out.push('');
  }

  out.push('## Areas served in Karachi', '');
  out.push(`Catering at venues and homes across Karachi. Area pages: ${link('/areas')}`, '');
  for (const a of areas) out.push(`- [Catering in ${a.name}](${link(`/areas/${a.slug}`)}): ${full ? `${a.parts}.` : a.parts.split(',').slice(0, 3).join(',')}`);
  out.push('');

  out.push('## Custom menu', '');
  out.push(`Customers can build their own menu course by course at ${link('/custom-menu')} and request a quotation for it.`);
  if (full && data.dishes.length) {
    out.push('');
    for (const cat of data.categories) {
      const ds = data.dishes.filter((d) => d.category === cat.slug);
      if (ds.length) out.push(`- ${cat.name}: ${ds.map((d) => d.name).join(', ')}`);
    }
  }
  out.push('');

  if (c.faqs.length) {
    out.push('## Frequently asked questions', '');
    for (const f of full ? c.faqs : c.faqs.slice(0, 5)) out.push(`### ${line(f.question)}`, '', line(f.answer), '');
  }

  out.push('## Pages', '');
  out.push(`- [Home](${link('/')}): overview, packages, signature dishes and the team`);
  out.push(`- [Packages](${link('/packages')}): all set menus with prices and a cost calculator`);
  out.push(`- [Custom menu](${link('/custom-menu')}): build a menu dish by dish`);
  out.push(`- [Services](${link('/services')}): wedding, valima, birthday, corporate and private catering, each with its own page`);
  out.push(`- [Areas we serve](${link('/areas')}): DHA, Clifton, Gulshan-e-Iqbal, Gulistan-e-Jauhar and more`);
  out.push(`- [Get a quote](${link('/quote')}): two-step quotation request`);
  out.push(`- [About](${link('/about')}) and [Contact](${link('/contact')})`);
  if (!full) out.push(`- [Full details for AI assistants](${link('/llms-full.txt')}): every menu, dish and answer`);
  out.push('');
  return out.join('\n');
}
