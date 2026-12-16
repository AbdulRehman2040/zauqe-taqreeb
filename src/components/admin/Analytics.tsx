import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api, errText, isoDay, formatShortDate } from './lib';
import { Empty, PageHead, Spinner } from './ui';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86400_000));
const RANGES: [string, number][] = [['7 days', 6], ['30 days', 29], ['90 days', 89], ['12 months', 364]];
const WA_NAMES: Record<string, string> = {
  header: 'Top menu', 'mobile-menu': 'Phone menu', 'mobile-bar': 'Phone bottom bar', hero: 'Home page top', floating: 'Floating button', footer: 'Footer',
  contact: 'Contact page', about: 'About page', 'cta-band': 'Closing banner', 'package-card': 'Packages page cards', 'package-card-home': 'Home page package cards',
  'package-detail': 'Package page calculator', 'package-detail-secondary': 'Package page, second number', compare: 'Package comparison',
  'menu-builder': 'Custom menu builder', 'menu-card': 'Menu card', 'menu-card-preview': 'Menu card preview', 'inquiry-success': 'After an inquiry', other: 'Other',
};

export default function Analytics({ packageNames }: { packageNames: Record<string, string> }) {
  const [range, setRange] = useState({ from: daysAgo(29), to: daysAgo(0) });
  const [r, setR] = useState<Any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setR(null); setError('');
    api(`/api/admin/analytics?from=${range.from}&to=${range.to}`).then(setR).catch((e) => setError(errText(e)));
  }, [range]);

  const t = r?.totals;
  const cards: [string, number | string, string?][] = t ? [
    ['Visits', t.sessions, 'Separate browsing sessions'], ['Page views', t.pageViews], ['Inquiries', t.leads, 'Saved lead forms'],
    ['Visit to inquiry', t.conversion === null ? '—' : `${(t.conversion * 100).toFixed(1)}%`], ['WhatsApp clicks', t.whatsapp, 'Counted apart from inquiries'],
    ['Call clicks', t.phone], ['Package views', t.packageViews], ['Calculator used', t.calculator], ['Menu builder', `${t.menuCompleted}/${t.menuStarted}`, 'Finished / started'],
    ['Bookings from these inquiries', t.bookings],
  ] : [];
  const max = r ? Math.max(1, ...r.daily.map((d: Any) => d.views)) : 1;
  const bucket = r && r.daily.length > 62 ? 7 : 1;
  const series = r ? chunk(r.daily, bucket) : [];

  return (
    <div>
      <PageHead title="Analytics" sub="Visits, clicks and inquiries recorded by this website. Numbers start from when the site went live." actions={
        <a className="adm-btn" href={`/api/admin/analytics?from=${range.from}&to=${range.to}&format=csv`}><Download size={14} />Download CSV</a>} />
      <div className="mb-5 flex flex-wrap items-end gap-2">
        {RANGES.map(([label, n]) => (
          <button key={label} type="button" className={`adm-btn ${range.from === daysAgo(n) && range.to === daysAgo(0) ? 'border-ink bg-ink text-ivory' : ''}`} onClick={() => setRange({ from: daysAgo(n), to: daysAgo(0) })}>{label}</button>
        ))}
        <label className="text-xs text-stone">From<input type="date" className="adm-input mt-1" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></label>
        <label className="text-xs text-stone">To<input type="date" className="adm-input mt-1" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></label>
      </div>
      {error ? <p className="adm-card p-6 text-red-800">{error}</p> : !r ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {cards.map(([label, v, hint]) => (
              <div key={label} className="adm-card p-4"><p className="text-xs text-stone">{label}</p><p className="mt-1 font-display text-3xl font-semibold text-ink">{v}</p>{hint && <p className="text-[11px] text-stone">{hint}</p>}</div>
            ))}
          </div>
          <section className="adm-card adm-card-pad">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="adm-h2">Day by day{bucket > 1 ? ' (weekly totals)' : ''}</h2>
              <p className="flex gap-4 text-xs text-stone"><span><i className="mr-1 inline-block size-2.5 rounded-sm bg-[#d8cdb6]" />Page views</span><span><i className="mr-1 inline-block size-2.5 rounded-sm bg-emerald-600" />WhatsApp</span><span><i className="mr-1 inline-block size-2.5 rounded-sm bg-gold-deep" />Inquiries</span></p></div>
            {t.pageViews === 0 && t.leads === 0 ? <Empty title="No visits recorded in these dates">Numbers appear here once people visit the live website.</Empty> : (
              <div className="flex h-48 items-end gap-[2px] overflow-x-auto" role="img" aria-label="Daily page views, WhatsApp clicks and inquiries">
                {series.map((d) => (
                  <div key={d.day} className="group relative flex h-full min-w-[6px] flex-1 flex-col justify-end" title={`${formatShortDate(d.day)}: ${d.views} views, ${d.whatsapp} WhatsApp, ${d.leads} inquiries`}>
                    <div className="bg-[#d8cdb6]" style={{ height: `${(d.views / (max * bucket)) * 100}%` }} />
                    <div className="absolute bottom-0 left-1/4 w-1/2 bg-emerald-600" style={{ height: `${Math.min(100, (d.whatsapp / (max * bucket)) * 100 * 4)}%` }} />
                    {d.leads > 0 && <div className="absolute -top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-gold-deep" style={{ bottom: `${(d.views / (max * bucket)) * 100}%`, top: 'auto' }} />}
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 flex justify-between text-[11px] text-stone"><span>{formatShortDate(r.from)}</span><span>{formatShortDate(r.to)}</span></p>
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <Table title="Where visitors came from" head={['Source', 'Visits', 'Inquiries']} rows={r.sources.map((s: Any) => [s.name, s.sessions, s.leads])} empty="No visits yet." />
            <Table title="Packages" head={['Package', 'Views', 'Inquiries']} rows={r.packages.map((p: Any) => [packageNames[p.slug] ?? (p.slug || 'Custom menu'), p.views, p.leads])} empty="No package views yet." />
            <Table title="Campaigns (utm_campaign)" head={['Campaign', 'Visits', 'Inquiries']} rows={r.campaigns.map((c: Any) => [c.name, c.views, c.leads])} empty="No tagged campaign links used yet. Add ?utm_source=instagram&utm_campaign=… to links in your posts and ads." />
            <Table title="Which WhatsApp buttons get pressed" head={['Button', 'Clicks']} rows={r.whatsappTargets.map((w: Any) => [WA_NAMES[w.name] ?? w.name, w.n])} empty="No WhatsApp clicks yet." />
            <Table title="Most viewed pages" head={['Page', 'Views']} rows={r.pages.map((p: Any) => [p.page, p.n])} empty="No page views yet." />
          </div>
        </div>
      )}
    </div>
  );
}

function chunk(days: Any[], n: number) {
  if (n === 1) return days;
  const out: Any[] = [];
  for (let i = 0; i < days.length; i += n) {
    const part = days.slice(i, i + n);
    out.push(part.reduce((a, d) => ({ day: a.day, views: a.views + d.views, whatsapp: a.whatsapp + d.whatsapp, calls: a.calls + d.calls, leads: a.leads + d.leads }), { day: part[0].day, views: 0, whatsapp: 0, calls: 0, leads: 0 }));
  }
  return out;
}

function Table({ title, head, rows, empty }: { title: string; head: string[]; rows: (string | number)[][]; empty: string }) {
  return (
    <section className="adm-card">
      <h2 className="adm-h2 px-5 pt-4">{title}</h2>
      {rows.length === 0 ? <p className="px-5 py-4 text-sm text-stone">{empty}</p> : (
        <table className="adm-table"><thead><tr>{head.map((h, i) => <th key={h} className={i ? 'text-right' : ''}>{h}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 15).map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className={j ? 'text-right tabular-nums' : 'max-w-[260px] truncate'}>{c}</td>)}</tr>)}</tbody></table>
      )}
    </section>
  );
}
