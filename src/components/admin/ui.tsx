import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { LEAD_STATUS_TONE } from './lib';

export function Badge({ value, className = '' }: { value?: string | null; className?: string }) {
  if (!value) return null;
  return <span className={`adm-badge ${LEAD_STATUS_TONE[value] ?? 'bg-stone-100 text-stone-800'} ${className}`}>{value}</span>;
}

export function Field({ label, error, hint, children, className = '', group = false }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const Wrap = group ? 'fieldset' : 'label';
  const Title = group ? 'legend' : 'span';
  return (
    <div className={className}>
      <Wrap className="block">
        <Title className="adm-label">{label}</Title>
        {children}
      </Wrap>
      {hint && !error && <span className="mt-1 block text-xs text-stone">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-800" role="alert">{error}</span>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} className={`adm-dialog m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-4xl' : 'max-w-xl'} rounded-lg bg-white p-0 text-umber shadow-2xl`}>
      {open && (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between border-b border-[#ece6da] px-5 py-3.5">
            <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
            <button type="button" onClick={onClose} className="adm-btn-ghost size-9 px-0" aria-label="Close"><X size={18} /></button>
          </div>
          <div className="overflow-y-auto px-5 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="font-display text-xl text-ink">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-stone">{children}</div>}
    </div>
  );
}

export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total <= size) return <p className="px-1 py-3 text-xs text-stone">{total} {total === 1 ? 'record' : 'records'}</p>;
  return (
    <div className="flex items-center justify-between gap-3 px-1 py-3 text-sm">
      <span className="text-stone">{(page - 1) * size + 1}–{Math.min(page * size, total)} of {total}</span>
      <div className="flex gap-2">
        <button type="button" className="adm-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button type="button" className="adm-btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="adm-h1">{title}</h1>
        {sub && <p className="mt-1 text-sm text-stone">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <p className="px-4 py-10 text-center text-sm text-stone" role="status">{label}</p>;
}

/** Plain lines editor: one entry per line. */
export function LinesInput({ value, onChange, rows = 6, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; placeholder?: string }) {
  return (
    <textarea className="adm-input font-normal" rows={rows} placeholder={placeholder} value={value.join('\n')}
      onChange={(e) => onChange(e.target.value.split('\n'))}
      onBlur={(e) => onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))} />
  );
}
