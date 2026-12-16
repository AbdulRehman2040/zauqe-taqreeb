import { useRef, useState } from 'react';
import { ImagePlus, Link2, X } from 'lucide-react';
import { api, errText, toast } from './lib';

export interface Uploaded { url: string; publicId: string; width?: number; height?: number }

/** Uploads one file straight from the browser to Cloudinary, using a signature from our server. */
export async function uploadToCloudinary(file: File, folder: string): Promise<Uploaded> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error(`${file.name}: use a JPG, PNG, WebP or AVIF image.`);
  const sig = await api<{ timestamp: number; folder: string; allowed_formats: string; signature: string; apiKey: string; cloudName: string; maxBytes: number }>('/api/admin/uploads/sign', { body: { folder } });
  if (file.size > sig.maxBytes) throw new Error(`${file.name} is larger than ${Math.round(sig.maxBytes / 1048576)} MB.`);
  const fd = new FormData();
  fd.append('file', file);
  fd.append('api_key', sig.apiKey);
  fd.append('timestamp', String(sig.timestamp));
  fd.append('signature', sig.signature);
  fd.append('folder', sig.folder);
  fd.append('allowed_formats', sig.allowed_formats);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/image/upload`, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ? `Upload failed: ${data.error.message}` : 'Upload failed. Try again.');
  return { url: data.secure_url, publicId: data.public_id, width: data.width, height: data.height };
}

interface Props { value: string; onChange: (url: string, uploaded?: Uploaded) => void; folder: string; label?: string; required?: boolean }

export default function ImageInput({ value, onChange, folder, required }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  async function pick(f?: File) {
    if (!f) return;
    setBusy(true);
    try { const u = await uploadToCloudinary(f, folder); onChange(u.url, u); toast('Image uploaded.'); }
    catch (e) { toast(errText(e), 'error'); }
    finally { setBusy(false); if (file.current) file.current.value = ''; }
  }
  return (
    <div className="flex gap-3">
      <div className="relative size-24 shrink-0 overflow-hidden rounded border border-[#ddd5c4] bg-[#f5f3ee]">
        {value ? <img src={value} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-xs text-stone">No image</span>}
        {value && !required && <button type="button" className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white" aria-label="Remove image" onClick={() => onChange('')}><X size={13} /></button>}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex gap-1.5 text-xs">
          <button type="button" className={`rounded px-2 py-1 font-semibold ${mode === 'upload' ? 'bg-ink text-ivory' : 'text-stone hover:bg-black/5'}`} onClick={() => setMode('upload')}>Upload</button>
          <button type="button" className={`rounded px-2 py-1 font-semibold ${mode === 'url' ? 'bg-ink text-ivory' : 'text-stone hover:bg-black/5'}`} onClick={() => setMode('url')}>Image address</button>
        </div>
        {mode === 'upload' ? (
          <>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
            <button type="button" className="adm-btn" disabled={busy} onClick={() => file.current?.click()}><ImagePlus size={15} />{busy ? 'Uploading…' : value ? 'Replace image' : 'Choose image'}</button>
            <p className="text-xs text-stone">JPG, PNG or WebP, up to 10 MB. Stored in your Cloudinary account.</p>
          </>
        ) : (
          <div className="flex gap-2">
            <span className="grid size-9 shrink-0 place-items-center text-stone"><Link2 size={16} /></span>
            <input className="adm-input" placeholder="https://… or /images/…" value={value} onChange={(e) => onChange(e.target.value.trim())} aria-label="Image address" />
          </div>
        )}
      </div>
    </div>
  );
}
