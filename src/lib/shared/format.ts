export const formatPKR = (n: number | null | undefined, opts: { suffix?: boolean } = {}) => {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const v = Math.round(n).toLocaleString('en-PK');
  return `Rs. ${v}${opts.suffix ? '/-' : ''}`;
};

export const formatDate = (d: Date | string | null | undefined, withTime = false) => {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

export const formatShortDate = (d: Date | string | null | undefined) => {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });
};

/** YYYY-MM-DD for a Date, in Karachi time. */
export const isoDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
