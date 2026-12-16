/** Adds automatic format/quality (and an optional width) to Cloudinary delivery URLs. Other URLs pass through unchanged. */
export function optimizedUrl(url: string | undefined | null, width?: number) {
  if (!url) return '';
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  const t = ['f_auto', 'q_auto', width ? `w_${width}` : '', width ? 'c_limit' : ''].filter(Boolean).join(',');
  return url.replace('/upload/', `/upload/${t}/`);
}

/** For our own optimized stock files (name-640/1200/1600.webp) returns a srcset; otherwise undefined. */
export function stockSrcset(url: string | undefined | null) {
  if (!url) return undefined;
  const m = url.match(/^(\/images\/stock\/[a-z0-9-]+)-(640|1200|1600)\.webp$/);
  if (!m) {
    if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
      return [480, 800, 1200, 1600].map((w) => `${optimizedUrl(url, w)} ${w}w`).join(', ');
    }
    return undefined;
  }
  return [640, 1200, 1600].map((w) => `${m[1]}-${w}.webp ${w}w`).join(', ');
}
