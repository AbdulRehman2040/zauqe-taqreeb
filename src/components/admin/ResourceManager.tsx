import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, ImagePlus, Pencil, Plus, Search, Star, Trash2, Archive, RotateCcw } from 'lucide-react';
import { api, errText, toast, inputDate, formatShortDate } from './lib';
import { Empty, Field, LinesInput, Modal, PageHead, Spinner } from './ui';
import ImageInput, { uploadToCloudinary } from './ImageInput';
import { RESOURCE_CONFIG, type FieldDef } from './resources';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Props { resource: string; title: string; sub?: string; galleryCategories?: string[]; embedded?: boolean; onChanged?: () => void }

export default function ResourceManager({ resource, title, sub, galleryCategories = [], embedded = false, onChanged }: Props) {
  const cfg = RESOURCE_CONFIG[resource];
  const [items, setItems] = useState<Any[] | null>(null);
  const [categories, setCategories] = useState<Any[]>([]);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<Any | null>(null);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const dragId = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        api<{ items: Any[] }>(`/api/admin/catalog/${resource}`),
        resource === 'dishes' ? api<{ items: Any[] }>('/api/admin/catalog/categories') : Promise.resolve({ items: [] }),
      ]);
      setItems(r.items); setCategories(c.items);
    } catch (e) { setError(errText(e)); }
  }, [resource]);
  useEffect(() => { void load(); }, [load]);

  const catName = useMemo(() => new Map(categories.map((c) => [c.slug, c.name])), [categories]);
  const filtered = useMemo(() => (items ?? []).filter((i) => {
    if (resource === 'packages' && !!i.archived !== showArchived) return false;
    if (catFilter && (i.category !== catFilter)) return false;
    if (q && !JSON.stringify([i.name, i.title, i.caption, i.alt, i.description, i.text]).toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }).map((i) => ({ ...i, categoryName: catName.get(i.category) })), [items, q, catFilter, showArchived, resource, catName]);
  const canReorder = cfg.reorder && !q && !catFilter;

  async function saveOrder(next: Any[]) {
    // Keep items hidden by the archive toggle in their place at the end.
    const ids = [...next.map((i) => i.id), ...(items ?? []).filter((i) => !next.some((n) => n.id === i.id)).map((i) => i.id)];
    setItems(ids.map((id) => items!.find((i) => i.id === id)));
    try { await api(`/api/admin/catalog/${resource}/reorder`, { body: { ids } }); toast('Order saved.'); onChanged?.(); }
    catch (e) { toast(errText(e), 'error'); void load(); }
  }
  const move = (idx: number, dir: -1 | 1) => {
    const next = [...filtered]; const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    void saveOrder(next);
  };
  async function patch(i: Any, body: Record<string, unknown>, msg: string) {
    try { await api(`/api/admin/catalog/${resource}/${i.id}`, { method: 'PATCH', body }); toast(msg); await load(); onChanged?.(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  async function remove(i: Any) {
    const extra = resource === 'categories' ? ' Dishes in this category will stop showing in the menu builder until you move them.' : '';
    if (!confirm(`Delete “${cfg.title(i)}”? This cannot be undone.${extra}`)) return;
    try { await api(`/api/admin/catalog/${resource}/${i.id}`, { method: 'DELETE' }); toast('Deleted.'); await load(); onChanged?.(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  async function duplicate(i: Any) {
    try { await api('/api/admin/catalog/packages-duplicate', { body: { id: i.id } }); toast('Copy created as a hidden draft.'); await load(); }
    catch (e) { toast(errText(e), 'error'); }
  }

  const header = (
    <PageHead title={title} sub={sub} actions={<>
      {resource === 'gallery' && <button type="button" className="adm-btn-dark" onClick={() => setAdding(true)}><ImagePlus size={15} />Add photos</button>}
      {resource !== 'gallery' && <button type="button" className="adm-btn-dark" onClick={() => setEdit({ ...cfg.defaults })}><Plus size={15} />Add {cfg.label}</button>}
    </>} />
  );

  return (
    <div>
      {embedded ? <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-2xl font-semibold text-ink">{title}</h2>
        <button type="button" className="adm-btn" onClick={() => setEdit({ ...cfg.defaults })}><Plus size={15} />Add {cfg.label}</button></div> : header}
      {cfg.note && <p className="mb-4 rounded-md border border-gold/30 bg-[#fffaf0] px-4 py-2.5 text-sm text-umber">{cfg.note}</p>}

      {(items?.length ?? 0) > 8 || resource === 'dishes' || resource === 'packages' ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1"><Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone" />
            <input className="adm-input pl-9" type="search" placeholder={`Search ${cfg.plural}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${cfg.plural}`} /></div>
          {resource === 'dishes' && <select className="adm-input w-auto" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category">
            <option value="">All categories</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>}
          {resource === 'packages' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Show archived</label>}
          {!canReorder && cfg.reorder && <span className="text-xs text-stone">Clear the search to reorder.</span>}
        </div>
      ) : null}

      {error ? <p className="adm-card p-6 text-red-800">{error}</p> : !items ? <Spinner /> : filtered.length === 0 ? (
        <div className="adm-card"><Empty title={items.length ? 'Nothing matches' : `No ${cfg.plural} yet`}>
          {resource === 'gallery' && !items.length ? 'Add photos from your own events. Until then the website shows a short note with links to your Instagram, Facebook and TikTok.' :
            resource === 'testimonials' && !items.length ? 'When customers send you feedback, add it here with their permission. The reviews section stays hidden until one is published.' : null}
        </Empty></div>
      ) : cfg.layout === 'grid' ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {filtered.map((i, idx) => (
            <li key={i.id} draggable={canReorder} onDragStart={() => { dragId.current = i.id; }} onDragOver={(e) => e.preventDefault()}
              onDrop={() => { const from = filtered.findIndex((x) => x.id === dragId.current); if (from < 0 || from === idx) return; const next = [...filtered]; const [m] = next.splice(from, 1); next.splice(idx, 0, m); void saveOrder(next); }}
              className={`adm-card group overflow-hidden ${canReorder ? 'cursor-grab' : ''}`}>
              <div className="relative aspect-[4/3] bg-[#f5f3ee]">
                <img src={i[cfg.image!]} alt={i.alt ?? ''} className="size-full object-cover" loading="lazy" />
                <div className="absolute top-2 left-2 flex gap-1">
                  {!i.published && <span className="adm-badge bg-black/70 text-white">Hidden</span>}
                  {i.featured && <span className="adm-badge bg-gold text-ink">Home page</span>}
                </div>
              </div>
              <div className="p-2.5">
                <p className="truncate text-sm font-semibold">{cfg.title(i)}</p>
                <p className="truncate text-xs text-stone">{cfg.subtitle?.(i)}</p>
                <div className="mt-2 flex items-center gap-0.5">
                  <IconBtn label="Edit" onClick={() => setEdit(i)}><Pencil size={14} /></IconBtn>
                  <IconBtn label={i.published ? 'Hide' : 'Publish'} onClick={() => void patch(i, { published: !i.published }, i.published ? 'Hidden.' : 'Published.')}>{i.published ? <EyeOff size={14} /> : <Eye size={14} />}</IconBtn>
                  <IconBtn label="Move earlier" disabled={!canReorder || idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={14} className="-rotate-90" /></IconBtn>
                  <IconBtn label="Move later" disabled={!canReorder || idx === filtered.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={14} className="-rotate-90" /></IconBtn>
                  <span className="flex-1" />
                  <IconBtn label="Delete" onClick={() => void remove(i)}><Trash2 size={14} /></IconBtn>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="adm-card divide-y divide-[#f0ebe1]">
          {filtered.map((i, idx) => {
            const live = cfg.publishKey ? !!i[cfg.publishKey] : true;
            return (
              <li key={i.id} draggable={canReorder} onDragStart={() => { dragId.current = i.id; }} onDragOver={(e) => e.preventDefault()}
                onDrop={() => { const from = filtered.findIndex((x) => x.id === dragId.current); if (from < 0 || from === idx) return; const next = [...filtered]; const [m] = next.splice(from, 1); next.splice(idx, 0, m); void saveOrder(next); }}
                className="flex items-center gap-3 px-3 py-2.5">
                {canReorder && <GripVertical size={16} className="shrink-0 cursor-grab text-stone/60" aria-hidden />}
                {cfg.image && <div className="size-12 shrink-0 overflow-hidden rounded bg-[#f5f3ee]">{i[cfg.image] && <img src={i[cfg.image]} alt="" className="size-full object-cover" loading="lazy" />}</div>}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                    <button type="button" className="text-left hover:text-gold-deep" onClick={() => setEdit(i)}>{cfg.title(i)}</button>
                    {!live && <span className="adm-badge bg-stone-200 text-stone-700">{resource === 'dishes' ? 'Unavailable' : 'Hidden'}</span>}
                    {i.featured && <span className="adm-badge bg-gold/25 text-gold-deep"><Star size={11} className="mr-0.5" />Featured</span>}
                    {i.archived && <span className="adm-badge bg-stone-200 text-stone-700">Archived</span>}
                  </p>
                  <p className="truncate text-xs text-stone">{cfg.subtitle?.(i)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {canReorder && <>
                    <IconBtn label="Move up" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={14} /></IconBtn>
                    <IconBtn label="Move down" disabled={idx === filtered.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={14} /></IconBtn>
                  </>}
                  {cfg.publishKey && <IconBtn label={live ? 'Hide' : 'Show'} onClick={() => void patch(i, { [cfg.publishKey!]: !live }, live ? 'Hidden from the website.' : 'Now on the website.')}>{live ? <EyeOff size={14} /> : <Eye size={14} />}</IconBtn>}
                  <IconBtn label="Edit" onClick={() => setEdit(i)}><Pencil size={14} /></IconBtn>
                  {resource === 'packages' && <IconBtn label="Duplicate" onClick={() => void duplicate(i)}><Copy size={14} /></IconBtn>}
                  {resource === 'packages' && (i.archived
                    ? <IconBtn label="Restore" onClick={() => void patch(i, { archived: false }, 'Package restored. It is hidden until you show it.')}><RotateCcw size={14} /></IconBtn>
                    : <IconBtn label="Archive" onClick={() => { if (confirm(`Archive ${i.name}? It disappears from the website and forms. Bookings that used it keep their menu and price.`)) void patch(i, { archived: true, published: false }, 'Package archived.'); }}><Archive size={14} /></IconBtn>)}
                  {cfg.canDelete && <IconBtn label="Delete" onClick={() => void remove(i)}><Trash2 size={14} /></IconBtn>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${cfg.label}` : `Add ${cfg.label}`} wide={cfg.fields.some((f) => f.wide)}>
        {edit && <ItemForm key={edit.id ?? 'new'} item={edit} resource={resource} categories={categories} galleryCategories={galleryCategories}
          onCancel={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); onChanged?.(); }} />}
      </Modal>
      {resource === 'gallery' && <AddPhotos open={adding} onClose={() => setAdding(false)} categories={galleryCategories} onDone={() => { setAdding(false); void load(); }} />}
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <button type="button" className="adm-btn-ghost size-8 px-0 disabled:opacity-25" aria-label={label} title={label} disabled={disabled} onClick={onClick}>{children}</button>;
}

function ItemForm({ item, resource, categories, galleryCategories, onCancel, onSaved }: { item: Any; resource: string; categories: Any[]; galleryCategories: string[]; onCancel: () => void; onSaved: () => void }) {
  const cfg = RESOURCE_CONFIG[resource];
  const [v, setV] = useState<Any>(() => {
    const o: Any = { ...cfg.defaults, ...item };
    for (const f of cfg.fields) {
      if (f.type === 'date') o[f.key] = inputDate(o[f.key]);
      if (f.type === 'number' || f.nullable) o[f.key] = o[f.key] ?? '';
      if (f.type === 'select' && f.nullable) o[f.key] = o[f.key] === null || o[f.key] === undefined ? '' : String(o[f.key]);
    }
    return o;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string, val: unknown) => setV((x: Any) => ({ ...x, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = {};
    for (const f of cfg.fields) {
      if (f.createOnly && item.id) continue;
      let val = v[f.key];
      if (f.type === 'lines') val = (val as string[]).map((s) => s.trim()).filter(Boolean);
      if (f.type === 'number' || (f.type === 'select' && f.nullable && f.key === 'rating')) val = val === '' || val === null ? (f.nullable ? null : undefined) : Number(val);
      if (f.key === 'slug' && !val) continue;
      if (val === undefined) continue;
      body[f.key] = val;
    }
    if (resource === 'gallery' && v.publicId && v.publicId !== item.publicId) body.publicId = v.publicId;
    setBusy(true); setErrors({});
    try {
      if (item.id) await api(`/api/admin/catalog/${resource}/${item.id}`, { method: 'PATCH', body });
      else await api(`/api/admin/catalog/${resource}`, { body });
      toast(item.id ? 'Saved. The website shows the change within a minute.' : `${cfg.label[0].toUpperCase()}${cfg.label.slice(1)} added.`);
      onSaved();
    } catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }

  const options = (f: FieldDef) => f.options ?? (f.optionsFrom === 'categories' ? categories.map((c) => ({ value: c.slug, label: c.name })) : galleryCategories.map((c) => ({ value: c, label: c })));
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
      {cfg.fields.map((f) => {
        if (f.createOnly && item.id) return null;
        const err = errors[f.key];
        const cls = f.wide || f.type === 'textarea' || f.type === 'lines' || f.type === 'image' ? 'sm:col-span-2' : '';
        if (f.type === 'checkbox') return (
          <label key={f.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} />{f.label}</label>
        );
        return (
          <Field key={f.key} group={f.type === 'image'} label={`${f.label}${f.required ? ' *' : ''}`} error={err} hint={f.hint} className={cls}>
            {f.type === 'textarea' ? <textarea className="adm-input" rows={f.rows ?? 3} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />
              : f.type === 'lines' ? <LinesInput value={v[f.key] ?? []} onChange={(x) => set(f.key, x)} rows={f.rows} />
              : f.type === 'select' ? <select className="adm-input" value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err}>
                  {!f.nullable && !f.options && <option value="" disabled>Choose…</option>}
                  {options(f).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              : f.type === 'image' ? <ImageInput value={v[f.key] ?? ''} folder={cfg.folder ?? 'site'} required={f.required}
                  onChange={(url, up) => setV((x: Any) => ({ ...x, [f.key]: url, ...(resource === 'gallery' ? { publicId: up?.publicId ?? undefined } : {}) }))} />
              : <input className="adm-input" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} min={f.type === 'number' ? 0 : undefined}
                  placeholder={f.placeholder} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />}
          </Field>
        );
      })}
      {resource === 'packages' && item.priceHistory?.length > 0 && (
        <div className="text-xs text-stone sm:col-span-2"><span className="adm-label">Earlier prices</span>
          {item.priceHistory.slice(-5).reverse().map((h: Any, i: number) => <span key={i} className="mr-3 inline-block">Rs. {h.price?.toLocaleString('en-PK')} until {formatShortDate(h.changedAt)}{h.by ? ` (${h.by})` : ''}</span>)}
        </div>
      )}
      <div className="flex justify-end gap-2 border-t border-[#f0ebe1] pt-3 sm:col-span-2">
        <button type="button" className="adm-btn" onClick={onCancel}>Cancel</button>
        <button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

interface Pending { key: string; file?: File; url: string; preview: string; alt: string; caption: string; state: 'ready' | 'saving' | 'done' | 'error'; error?: string }

function AddPhotos({ open, onClose, categories, onDone }: { open: boolean; onClose: () => void; categories: string[]; onDone: () => void }) {
  const [list, setList] = useState<Pending[]>([]);
  const [category, setCategory] = useState(categories[1] ?? categories[0] ?? '');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { list.forEach((p) => p.file && URL.revokeObjectURL(p.preview)); setList([]); setUrl(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const altFrom = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/\b(img|dsc|photo)\s*\d+\b/gi, '').trim();
  const addFiles = (files: FileList | null) => files && setList((l) => [...l, ...Array.from(files).map((f) => ({ key: `${f.name}-${f.size}-${Math.random()}`, file: f, url: '', preview: URL.createObjectURL(f), alt: altFrom(f.name), caption: '', state: 'ready' as const }))]);
  const upd = (key: string, p: Partial<Pending>) => setList((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function saveAll() {
    if (list.some((p) => p.alt.trim().length < 3 && p.state !== 'done')) { toast('Describe each photo in a few words first.', 'error'); return; }
    setBusy(true);
    let ok = 0;
    for (const p of list) {
      if (p.state === 'done') continue;
      upd(p.key, { state: 'saving', error: undefined });
      try {
        let body: Record<string, unknown> = { alt: p.alt.trim(), caption: p.caption.trim(), category, published: true, featured: false };
        if (p.file) { const u = await uploadToCloudinary(p.file, 'gallery'); body = { ...body, url: u.url, publicId: u.publicId }; }
        else body.url = p.url;
        await api('/api/admin/catalog/gallery', { body });
        upd(p.key, { state: 'done' }); ok++;
      } catch (e) { upd(p.key, { state: 'error', error: errText(e) }); }
    }
    setBusy(false);
    if (ok) toast(`${ok} ${ok === 1 ? 'photo' : 'photos'} added.`);
    setList((l) => { if (l.every((p) => p.state === 'done')) { setTimeout(onDone, 300); } return l; });
  }

  return (
    <Modal open={open} onClose={onClose} title="Add photos" wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="adm-btn-dark cursor-pointer"><ImagePlus size={15} />Choose photos<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} /></label>
          <form className="flex min-w-[260px] flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (!/^https:\/\//.test(url)) { toast('Use a full https:// image address.', 'error'); return; } setList((l) => [...l, { key: url + Math.random(), url, preview: url, alt: '', caption: '', state: 'ready' }]); setUrl(''); }}>
            <input className="adm-input" placeholder="…or paste an image address (https://)" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Image address" />
            <button className="adm-btn">Add</button>
          </form>
          <Field label="Category"><select className="adm-input" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        {list.length === 0 ? <p className="rounded border border-dashed border-[#ddd5c4] px-4 py-10 text-center text-sm text-stone">Choose one or more photos from your events. You can describe each one before saving.</p> : (
          <ul className="space-y-3">{list.map((p) => (
            <li key={p.key} className="flex gap-3 rounded border border-[#ece6da] p-2">
              <img src={p.preview} alt="" className="size-20 shrink-0 rounded object-cover" />
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <input className="adm-input" placeholder="Describe the photo *" value={p.alt} onChange={(e) => upd(p.key, { alt: e.target.value })} aria-label="Photo description" disabled={p.state === 'done'} />
                <input className="adm-input" placeholder="Caption (optional)" value={p.caption} onChange={(e) => upd(p.key, { caption: e.target.value })} aria-label="Caption" disabled={p.state === 'done'} />
                <p className={`text-xs sm:col-span-2 ${p.state === 'error' ? 'text-red-800' : 'text-stone'}`}>
                  {p.state === 'saving' ? 'Uploading…' : p.state === 'done' ? 'Added' : p.state === 'error' ? p.error : p.file ? `${p.file.name} · ${(p.file.size / 1048576).toFixed(1)} MB` : 'From an image address'}
                </p>
              </div>
              {p.state !== 'done' && <button type="button" className="adm-btn-ghost size-8 px-0" aria-label="Remove" onClick={() => setList((l) => l.filter((x) => x.key !== p.key))}><Trash2 size={14} /></button>}
            </li>
          ))}</ul>
        )}
        <div className="flex justify-end gap-2 border-t border-[#f0ebe1] pt-3">
          <button type="button" className="adm-btn" onClick={onClose}>Close</button>
          <button type="button" className="adm-btn-dark" disabled={busy || !list.some((p) => p.state !== 'done')} onClick={() => void saveAll()}>{busy ? 'Saving…' : 'Save photos'}</button>
        </div>
      </div>
    </Modal>
  );
}
