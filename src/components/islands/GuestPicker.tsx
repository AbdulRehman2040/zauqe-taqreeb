import { useId, useState, useEffect } from 'react';
import { GUEST_PRESETS } from '../../lib/shared/pricing';

interface Props { value: number | undefined; onChange: (n: number | undefined) => void; tone?: 'light' | 'dark'; label?: string }

/** 200 | 300 | 400 | 500 | 1000 | Custom. Whatever the visitor types is kept exactly. */
export default function GuestPicker({ value, onChange, tone = 'light', label = 'Number of guests' }: Props) {
  const id = useId();
  const isPreset = value !== undefined && GUEST_PRESETS.includes(value);
  const [custom, setCustom] = useState(!isPreset && value !== undefined);
  useEffect(() => { if (value !== undefined && !GUEST_PRESETS.includes(value)) setCustom(true); }, [value]);
  const dark = tone === 'dark';
  const chip = (active: boolean) =>
    `min-h-11 rounded-full px-4 text-sm font-semibold tnum transition border ${active
      ? dark ? 'border-gold bg-gold text-ink' : 'border-ink bg-ink text-ivory'
      : dark ? 'border-white/20 text-ivory hover:border-gold' : 'border-line bg-white text-umber hover:border-gold'}`;
  return (
    <fieldset>
      <legend className={`field-label ${dark ? '!text-ivory/60' : ''}`}>{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="group">
        {GUEST_PRESETS.map((n) => (
          <button key={n} type="button" aria-pressed={!custom && value === n} className={chip(!custom && value === n)}
            onClick={() => { setCustom(false); onChange(n); }}>{n}</button>
        ))}
        <button type="button" aria-pressed={custom} className={chip(custom)} onClick={() => { setCustom(true); if (isPreset) onChange(undefined); }}>Custom</button>
      </div>
      {custom && (
        <div className="mt-2.5">
          <label htmlFor={id} className="sr-only">Exact number of guests</label>
          <input id={id} type="number" inputMode="numeric" min={1} max={20000} placeholder="Enter number of guests" autoFocus
            className={`field tnum ${dark ? 'field-dark' : ''}`} value={value ?? ''}
            onChange={(e) => { const n = parseInt(e.target.value, 10); onChange(Number.isFinite(n) && n > 0 ? n : undefined); }} />
        </div>
      )}
    </fieldset>
  );
}
