import type { APIRoute } from 'astro';
import { handler, json, HttpError, todayKarachi, requirePermission } from '../../../lib/server/api';
import { analyticsReport } from '../../../lib/server/stats';
import { toCsv, csvResponse } from '../../../lib/server/csv';
import { isoDate } from '../../../lib/server/admin';
import { isoDay } from '../../../lib/shared/format';
import { logActivity } from '../../../lib/server/auth';

export const prerender = false;

export const GET: APIRoute = handler(async ({ url, locals }) => {
  const s = requirePermission(locals, 'analytics.view');
  const to = url.searchParams.get('to') ?? todayKarachi();
  const from = url.searchParams.get('from') ?? isoDay(new Date(Date.now() - 29 * 86400_000));
  if (!isoDate.safeParse(from).success || !isoDate.safeParse(to).success || from > to) throw new HttpError(400, 'Choose a valid date range.');
  if ((Date.parse(to) - Date.parse(from)) / 86400_000 > 731) throw new HttpError(400, 'Choose a range of two years or less.');
  const r = await analyticsReport(from, to);
  if (url.searchParams.get('format') === 'csv') {
    await logActivity(s.user, 'export', { kind: 'analytics' }, `${from} to ${to}`);
    return csvResponse(`analytics-${from}-to-${to}.csv`, toCsv(['Date', 'Page views', 'WhatsApp clicks', 'Call clicks', 'Inquiries'], r.daily.map((d) => [d.day, d.views, d.whatsapp, d.calls, d.leads])));
  }
  return json(r);
});
