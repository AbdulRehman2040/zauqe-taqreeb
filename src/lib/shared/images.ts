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

/** A sized version of a package menu card: our own /menus/*.jpg files have -640/-960 webp copies; Cloudinary uploads are resized on the fly. */
export function menuCardSrc(url: string | undefined | null, width: 640 | 960 = 640) {
  if (!url) return '';
  const m = url.match(/^(\/menus\/[a-z0-9-]+)\.jpg$/);
  if (m) return `${m[1]}-${width}.webp`;
  return optimizedUrl(url, width);
}

export function menuCardSrcset(url: string | undefined | null) {
  if (!url) return undefined;
  if (/^\/menus\/[a-z0-9-]+\.jpg$/.test(url)) return `${menuCardSrc(url, 640)} 640w, ${menuCardSrc(url, 960)} 960w`;
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) return [480, 800, 1100].map((w) => `${optimizedUrl(url, w)} ${w}w`).join(', ');
  return undefined;
}

/** Full-size menu card for the tap-to-enlarge view. */
export function menuCardFull(url: string | undefined | null) {
  if (!url) return '';
  return url.includes('res.cloudinary.com') ? optimizedUrl(url, 1400) : url;
}
