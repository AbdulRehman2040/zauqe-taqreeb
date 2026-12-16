import { v2 as cloudinary } from 'cloudinary';
import { env, cloudinaryConfigured } from './env';

export const UPLOAD_FOLDER = 'zauq-e-taqreeb';
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'avif'];

function configure() {
  cloudinary.config({ cloud_name: env.cloudName, api_key: env.cloudKey, api_secret: env.cloudSecret, secure: true });
}

/** Signature for a direct browser upload. The secret never leaves the server. */
export function signUpload(subfolder: string) {
  if (!cloudinaryConfigured()) return null;
  configure();
  const timestamp = Math.round(Date.now() / 1000);
  const params = {
    timestamp,
    folder: `${UPLOAD_FOLDER}/${subfolder.replace(/[^a-z0-9-]/gi, '')}`,
    allowed_formats: ALLOWED_FORMATS.join(','),
  };
  const signature = cloudinary.utils.api_sign_request(params, env.cloudSecret!);
  return { ...params, signature, apiKey: env.cloudKey!, cloudName: env.cloudName!, maxBytes: MAX_UPLOAD_BYTES };
}

/** Confirms an uploaded asset really exists in our Cloudinary account and returns its metadata. */
export async function verifyAsset(publicId: string) {
  if (!cloudinaryConfigured()) return null;
  if (!publicId.startsWith(`${UPLOAD_FOLDER}/`)) return null;
  configure();
  try {
    const r = await cloudinary.api.resource(publicId);
    if (!ALLOWED_FORMATS.includes(String(r.format).toLowerCase())) return null;
    if (r.bytes > MAX_UPLOAD_BYTES) return null;
    return { url: r.secure_url as string, width: r.width as number, height: r.height as number, bytes: r.bytes as number, format: r.format as string, publicId: r.public_id as string };
  } catch {
    return null;
  }
}

export async function deleteAsset(publicId?: string | null) {
  if (!publicId || !cloudinaryConfigured()) return;
  configure();
  try { await cloudinary.uploader.destroy(publicId); } catch (err) { console.error('[cloudinary] delete failed', (err as Error).message); }
}

export { optimizedUrl } from '../shared/images';
