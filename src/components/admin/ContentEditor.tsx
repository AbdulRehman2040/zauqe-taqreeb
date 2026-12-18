import { useEffect, useState } from 'react';
import { ExternalLink, Plus, RefreshCw, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { api, errText, toast, formatDate } from './lib';
import { Field, PageHead, Spinner } from './ui';
import ImageInput from './ImageInput';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface State { draft: Any; published: Any; hasUnpublished: boolean; publishedAt?: string; updatedBy?: string; previewToken: string | null }

const TABS = [
  ['business', 'Business & contacts'], ['hero', 'Home: top'], ['home', 'Home: sections'], ['about', 'About us'],
  ['faqs', 'Questions'], ['footer', 'Footer'], ['seo', 'Search engines'],
] as const;
const SEO_PAGES: [string, string, string][] = [
  ['home', 'Home', '/'], ['packages', 'Packages', '/packages'], ['customMenu', 'Custom menu', '/custom-menu'], ['services', 'Services', '/services'],
  ['gallery', 'Gallery', '/gallery'], ['about', 'About us', '/about'], ['quote', 'Get a quote', '/quote'], ['contact', 'Contact', '/contact'], ['privacy', 'Privacy policy', '/privacy'],
];

const getAt = (o: Any, path: string) => path.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
function setAt(o: Any, path: string, v: unknown): Any {
  const [k, ...rest] = path.split('.');
  const copy = Array.isArray(o) ? [...o] : { ...o };
  copy[k] = rest.length ? setAt(o?.[k] ?? {}, rest.join('.'), v) : v;
  return copy;
}

export default function ContentEditor() {
  const [s, setS] = useState<State | null>(null);
  const [draft, setDraft] = useState<Any>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('business');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState('');

  async function load() {
    try { const r = await api<State>('/api/admin/content'); setS(r); setDraft(r.draft); setDirty(false); } catch (e) { setLoadError(errText(e)); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loadError) return <p className="adm-card p-6 text-red-800">{loadError}</p>;
  if (!s || !draft) return <Spinner />;

  const set = (path: string, v: unknown) => { setDraft((d: Any) => setAt(d, path, v)); setDirty(true); };
  const err = (path: string) => errors[path];
  const text = (path: string, label: string, opts: { rows?: number; hint?: string; max?: number } = {}) => {
    const v = getAt(draft, path) ?? '';
    return (
      <Field label={label} error={err(path)} hint={opts.hint ?? (opts.max ? `${String(v).length}/${opts.max}` : undefined)} className={opts.rows ? 'sm:col-span-2' : ''}>
        {opts.rows ? <textarea className="adm-input" rows={opts.rows} value={v} onChange={(e) => set(path, e.target.value)} aria-invalid={!!err(path)} />
          : <input className="adm-input" value={v} onChange={(e) => set(path, e.target.value)} aria-invalid={!!err(path)} />}
      </Field>
    );
  };
  const image = (path: string, label: string, folder = 'site') => (
    <Field group label={label} error={err(path)} className="sm:col-span-2"><ImageInput value={getAt(draft, path) ?? ''} folder={folder} onChange={(url) => set(path, url)} /></Field>
  );

  async function save(thenPublish = false) {
    setBusy(thenPublish ? 'publish' : 'save'); setErrors({});
    try {
      const r = await api<{ previewToken: string }>('/api/admin/content', { method: 'PUT', body: draft });
      setDirty(false);
      if (thenPublish) {
        await api('/api/admin/content', { body: { action: 'publish' } });
        toast('Published. The website now shows these changes.');
      } else toast('Draft saved. Open the preview to check it before publishing.');
      await load();
      if (!thenPublish) setS((x) => (x ? { ...x, previewToken: r.previewToken } : x));
    } catch (e) {
      const fe = (e as { fieldErrors?: Record<string, string> }).fieldErrors ?? {};
      setErrors(fe);
      const first = Object.keys(fe)[0];
      if (first) { const t = TABS.find(([k]) => first.startsWith(k)); if (t) setTab(t[0]); }
      toast(errText(e), 'error');
    } finally { setBusy(''); }
  }
  async function action(a: 'discard' | 'rotate-preview') {
    if (a === 'discard' && !confirm('Throw away all unpublished changes and go back to what the website shows now?')) return;
    setBusy(a);
    try { await api('/api/admin/content', { body: { action: a } }); toast(a === 'discard' ? 'Draft reset to the live website.' : 'New preview link made. Old preview links no longer work.'); await load(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  const unpublished = s.hasUnpublished || dirty;
  const preview = (path = '/') => (s.previewToken ? `${path}?preview=${s.previewToken}` : null);
  const listOf = (path: string) => (getAt(draft, path) as Any[]) ?? [];
  const moveIn = (path: string, i: number, d: -1 | 1) => { const l = [...listOf(path)]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; set(path, l); };

  return (
    <div>
      <PageHead title="Website content" sub="Change the words and photos on the website. Save a draft, check the preview, then publish." />
      <div className={`adm-card mb-5 flex flex-wrap items-center gap-3 p-4 ${unpublished ? 'border-gold/60 bg-[#fffaf0]' : ''}`}>
        <div className="min-w-0 flex-1 text-sm">
          {dirty ? <strong>You have changes that are not saved yet.</strong> : s.hasUnpublished ? <strong>The saved draft has changes that are not on the website yet.</strong> : <strong>The website shows the latest version.</strong>}
          <p className="text-xs text-stone">{s.publishedAt ? `Last published ${formatDate(s.publishedAt)}${s.updatedBy ? `, last edited by ${s.updatedBy}` : ''}.` : 'Showing the starting content. Nothing has been published from here yet.'}</p>
        </div>
        {preview() && !dirty && <a className="adm-btn" href={preview()!} target="_blank" rel="noopener"><ExternalLink size={14} />Preview draft</a>}
        <button type="button" className="adm-btn" disabled={!!busy || !dirty} onClick={() => void save(false)}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
        <button type="button" className="adm-btn-primary" disabled={!!busy || !unpublished} onClick={() => { if (confirm('Publish these changes to the live website?')) void save(true); }}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</button>
        {s.hasUnpublished && !dirty && <button type="button" className="adm-btn-ghost text-red-800" disabled={!!busy} onClick={() => void action('discard')}>Discard draft</button>}
      </div>

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-[#ece6da]" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="adm-tab whitespace-nowrap" onClick={() => setTab(k)}>
            {label}{Object.keys(errors).some((e) => e.startsWith(k)) && <span className="ml-1 text-red-700">•</span>}
          </button>
        ))}
      </div>

      <div className="adm-card adm-card-pad">
        {tab === 'business' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {text('business.name', 'Business name')}{text('business.city', 'City')}
            {text('business.tagline', 'Tagline')}{text('business.secondaryTagline', 'Second tagline')}
            {text('business.email', 'Public email')}{text('business.country', 'Country')}
            <div className="sm:col-span-2">
              <p className="adm-label">Phone and WhatsApp contacts</p>
              <div className="space-y-2">
                {listOf('business.contacts').map((_, i) => (
                  <div key={i} className="grid gap-2 rounded border border-[#ece6da] p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    {text(`business.contacts.${i}.name`, 'Name')}{text(`business.contacts.${i}.phone`, 'Phone as shown', { hint: '0323-8234457' })}
                    {text(`business.contacts.${i}.whatsapp`, 'WhatsApp number', { hint: '923238234457' })}
                    <button type="button" className="adm-btn-ghost self-end text-red-800" disabled={listOf('business.contacts').length < 2} onClick={() => set('business.contacts', listOf('business.contacts').filter((__, j) => j !== i))} aria-label="Remove contact"><Trash2 size={14} /></button>
                    <div className="sm:col-span-4">{image(`business.contacts.${i}.photo`, 'Photo (head and shoulders, upright)', 'team')}</div>
                  </div>
                ))}
                {listOf('business.contacts').length < 4 && <button type="button" className="adm-btn" onClick={() => set('business.contacts', [...listOf('business.contacts'), { name: '', phone: '', whatsapp: '', photo: '' }])}><Plus size={14} />Add contact</button>}
              </div>
              <p className="mt-1 text-xs text-stone">The first contact is used for the main WhatsApp buttons.</p>
            </div>
            {text('business.social.instagram', 'Instagram link')}{text('business.social.facebook', 'Facebook link')}{text('business.social.tiktok', 'TikTok link')}
            <span />
            {image('business.logo', 'Logo')}{image('business.favicon', 'Browser tab icon')}
          </div>
        )}
        {tab === 'hero' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {text('hero.eyebrow', 'Small line above the heading')}{text('hero.priceNote', 'Price note')}
            {text('hero.heading', 'Heading', { rows: 2, max: 120 })}{text('hero.subheading', 'Text under the heading', { rows: 3, max: 400 })}
            {image('hero.image', 'Hero background photo (wide, with a darker left side for the text). Also used when the page is shared', 'site')}{text('hero.imageAlt', 'Describe the photo', { rows: 1 })}
          </div>
        )}
        {tab === 'home' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <h3 className="adm-h2 sm:col-span-2">Four cards under the top section</h3>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid gap-2 rounded border border-[#ece6da] p-3">{text(`home.features.${i}.title`, `Card ${i + 1} title`)}{text(`home.features.${i}.text`, 'Text')}</div>
            ))}
            <h3 className="adm-h2 sm:col-span-2">Packages</h3>{text('home.packagesHeading', 'Heading')}{text('home.packagesIntro', 'Intro', { rows: 2 })}
            <h3 className="adm-h2 sm:col-span-2">Services</h3>{text('home.servicesHeading', 'Heading')}{text('home.servicesIntro', 'Intro', { rows: 2 })}
            <h3 className="adm-h2 sm:col-span-2">Popular dishes</h3>{text('home.dishesHeading', 'Heading')}{text('home.dishesIntro', 'Intro', { rows: 2 })}
            <h3 className="adm-h2 sm:col-span-2">Custom menu</h3>{text('home.menuTeaserHeading', 'Heading')}{text('home.menuTeaserText', 'Text', { rows: 2 })}{image('home.menuTeaserImage', 'Photo')}
            <h3 className="adm-h2 sm:col-span-2">Why choose us (the gold band; three or four points look best)</h3>{text('home.whyHeading', 'Heading')}<span />
            <div className="space-y-2 sm:col-span-2">
              {listOf('home.whyItems').map((_, i) => (
                <div key={i} className="grid gap-2 rounded border border-[#ece6da] p-3 sm:grid-cols-[1fr_2fr_auto]">
                  {text(`home.whyItems.${i}.title`, 'Title')}{text(`home.whyItems.${i}.text`, 'Text')}
                  <div className="flex items-end gap-0.5">
                    <button type="button" className="adm-btn-ghost size-8 px-0" onClick={() => moveIn('home.whyItems', i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
                    <button type="button" className="adm-btn-ghost size-8 px-0" onClick={() => moveIn('home.whyItems', i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
                    <button type="button" className="adm-btn-ghost size-8 px-0 text-red-800" onClick={() => set('home.whyItems', listOf('home.whyItems').filter((__, j) => j !== i))} aria-label="Remove"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
              {listOf('home.whyItems').length < 8 && <button type="button" className="adm-btn" onClick={() => set('home.whyItems', [...listOf('home.whyItems'), { title: '', text: '' }])}><Plus size={14} />Add point</button>}
            </div>
            <h3 className="adm-h2 sm:col-span-2">Gallery and reviews</h3>{text('home.galleryHeading', 'Gallery heading')}{text('home.reviewsHeading', 'Reviews heading')}{text('home.galleryIntro', 'Gallery intro', { rows: 2 })}
            <h3 className="adm-h2 sm:col-span-2">Closing call to action</h3>{text('home.ctaHeading', 'Heading')}{text('home.ctaText', 'Text', { rows: 2 })}{image('home.ctaImage', 'Background photo')}
          </div>
        )}
        {tab === 'about' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {text('about.heading', 'Heading')}<span />{text('about.intro', 'Intro', { rows: 3 })}
            {text('about.body', 'Story', { rows: 10, hint: 'Leave an empty line between paragraphs.' })}
            {image('about.image', 'Photo')}{text('about.imageAlt', 'Describe the photo', { rows: 1 })}
            <h3 className="adm-h2 sm:col-span-2">Four rounded photos (Home and About pages)</h3>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid gap-2 rounded border border-[#ece6da] p-3 sm:col-span-2">{image(`about.collage.${i}.image`, `Photo ${i + 1}`)}{text(`about.collage.${i}.alt`, 'Describe the photo')}</div>
            ))}
          </div>
        )}
        {tab === 'faqs' && (
          <div className="space-y-3">
            <p className="text-sm text-stone">Shown on the Contact page and given to Google as frequently asked questions.</p>
            {listOf('faqs').map((_, i) => (
              <div key={i} className="grid gap-2 rounded border border-[#ece6da] p-3 sm:grid-cols-[1fr_auto]">
                <div className="grid gap-2">{text(`faqs.${i}.question`, `Question ${i + 1}`)}{text(`faqs.${i}.answer`, 'Answer', { rows: 3 })}</div>
                <div className="flex gap-0.5 sm:flex-col">
                  <button type="button" className="adm-btn-ghost size-8 px-0" onClick={() => moveIn('faqs', i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
                  <button type="button" className="adm-btn-ghost size-8 px-0" onClick={() => moveIn('faqs', i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
                  <button type="button" className="adm-btn-ghost size-8 px-0 text-red-800" onClick={() => set('faqs', listOf('faqs').filter((__, j) => j !== i))} aria-label="Remove question"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
            <button type="button" className="adm-btn" onClick={() => set('faqs', [...listOf('faqs'), { question: '', answer: '' }])}><Plus size={14} />Add question</button>
          </div>
        )}
        {tab === 'footer' && <div className="grid gap-4 sm:grid-cols-2">{text('footer.text', 'Footer text', { rows: 3 })}</div>}
        {tab === 'seo' && (
          <div className="space-y-4">
            <p className="text-sm text-stone">The title and description Google shows for each page. Keep titles under 60 characters and descriptions under 160.</p>
            {SEO_PAGES.map(([k, label, path]) => (
              <div key={k} className="grid gap-3 rounded border border-[#ece6da] p-3 sm:grid-cols-2">
                <p className="text-sm font-semibold sm:col-span-2">{label} <span className="font-normal text-stone">{path}</span></p>
                {text(`seo.${k}.title`, 'Title', { max: 70 })}{text(`seo.${k}.description`, 'Description', { rows: 2, max: 170 })}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-stone">
        Preview links work for anyone who has them, without signing in.
        <button type="button" className="inline-flex items-center gap-1 underline" disabled={!!busy} onClick={() => void action('rotate-preview')}><RefreshCw size={11} />Make a new preview link</button>
      </p>
    </div>
  );
}
