// Dashboard and analytics numbers. Everything is computed from real records; nothing is estimated or invented.
import { Lead, Booking, Customer, Payment, AnalyticsEvent } from './models';
import { karachiDayStart, karachiDayEnd, todayKarachi } from './api';
import { isoDay } from '../shared/format';

const TZ = 'Asia/Karachi';
const OPEN: ('Confirmed' | 'Lost' | 'Cancelled')[] = ['Confirmed', 'Lost', 'Cancelled'];

export async function dashboardStats() {
  const today = todayKarachi();
  const start = karachiDayStart(today);
  const now = new Date();
  const yearAgo = new Date(now.getTime() - 365 * 86400_000);
  const in60 = new Date(now.getTime() + 60 * 86400_000);

  const [
    totalLeads, newToday, pendingFollowUps, overdueCount, confirmedBookings, upcomingCount, totalCustomers,
    money, received, convertedLeads, monthlyLeads, monthlyBookings, popularPackages, sources, recent, upcoming, overdue, newOpen,
  ] = await Promise.all([
    Lead.countDocuments({ archived: false }),
    Lead.countDocuments({ archived: false, createdAt: { $gte: start } }),
    Lead.countDocuments({ archived: false, status: { $nin: OPEN }, $or: [{ followUpAt: { $ne: null } }, { status: 'Follow-up Required' }] }),
    Lead.countDocuments({ archived: false, status: { $nin: OPEN }, followUpAt: { $lt: now } }),
    Booking.countDocuments({ status: 'Confirmed' }),
    Booking.countDocuments({ status: { $in: ['Confirmed', 'Tentative'] }, eventDate: { $gte: start } }),
    Customer.countDocuments(),
    Booking.aggregate([{ $match: { status: { $ne: 'Cancelled' } } }, { $group: { _id: null, value: { $sum: '$total' }, outstanding: { $sum: '$balance' } } }]),
    Payment.aggregate([{ $group: { _id: null, sum: { $sum: { $cond: [{ $eq: ['$kind', 'Refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } }]),
    Lead.countDocuments({ booking: { $ne: null } }),
    Lead.aggregate([{ $match: { createdAt: { $gte: yearAgo } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Booking.aggregate([{ $match: { status: { $ne: 'Cancelled' }, eventDate: { $gte: new Date(Date.now() - 200 * 86400_000), $lte: new Date(Date.now() + 200 * 86400_000) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$eventDate', timezone: TZ } }, n: { $sum: 1 }, value: { $sum: '$total' } } }, { $sort: { _id: 1 } }]),
    Lead.aggregate([{ $match: { 'packageSnapshot.name': { $exists: true } } }, { $group: { _id: '$packageSnapshot.name', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Lead.aggregate([{ $group: { _id: '$source', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Lead.find({ archived: false }).sort({ createdAt: -1 }).limit(8).select('reference name phone eventType guests status createdAt packageSnapshot.name isCustomMenu formType completed').lean(),
    Booking.find({ status: { $in: ['Confirmed', 'Tentative'] }, eventDate: { $gte: start, $lte: in60 } }).sort({ eventDate: 1 }).limit(40).select('reference customerName eventType eventDate eventTime guests venue status balance').lean(),
    Lead.find({ archived: false, status: { $nin: OPEN }, followUpAt: { $lt: now } }).sort({ followUpAt: 1 }).limit(10).select('reference name phone followUpAt status eventType').lean(),
    Lead.countDocuments({ archived: false, status: 'New' }),
  ]);

  // Fill in all 12 months so the chart shows gaps as zero rather than skipping them.
  const months: string[] = [];
  const d = new Date(`${today.slice(0, 7)}-15T12:00:00+05:00`);
  for (let i = 11; i >= 0; i--) {
    const m = new Date(d); m.setMonth(d.getMonth() - i);
    months.push(isoDay(m).slice(0, 7));
  }
  // Bookings are shown by event date: the last six months and the next five.
  const bookingMonths: string[] = [];
  for (let i = -6; i <= 5; i++) {
    const m = new Date(d); m.setMonth(d.getMonth() + i);
    bookingMonths.push(isoDay(m).slice(0, 7));
  }
  const leadMap = new Map(monthlyLeads.map((x) => [x._id, x.n]));
  const bookMap = new Map(monthlyBookings.map((x) => [x._id, x]));
  return {
    totals: {
      totalLeads, newToday, newOpen, pendingFollowUps, overdueCount, confirmedBookings, upcomingCount, totalCustomers,
      bookingValue: money[0]?.value ?? 0, outstanding: money[0]?.outstanding ?? 0, received: received[0]?.sum ?? 0,
      conversionRate: totalLeads ? convertedLeads / totalLeads : null, convertedLeads,
    },
    monthly: months.map((m) => ({ month: m, leads: leadMap.get(m) ?? 0 })),
    bookingMonthly: bookingMonths.map((m) => ({ month: m, bookings: bookMap.get(m)?.n ?? 0, value: bookMap.get(m)?.value ?? 0, upcoming: m > today.slice(0, 7) })),
    popularPackages: popularPackages.map((p) => ({ name: p._id as string, n: p.n as number })),
    sources: sources.map((s) => ({ name: (s._id as string) || 'Direct', n: s.n as number })),
    recent: recent.map((l) => ({ ...l, id: String(l._id) })),
    upcoming: upcoming.map((b) => ({ ...b, id: String(b._id) })),
    overdue: overdue.map((l) => ({ ...l, id: String(l._id) })),
  };
}

export async function analyticsReport(fromIso: string, toIso: string) {
  const from = karachiDayStart(fromIso), to = karachiDayEnd(toIso);
  const range = { createdAt: { $gte: from, $lte: to } };
  const [byName, daily, leadsDaily, pkgViews, leadPkgs, sessionsBySource, leadsBySource, campaigns, leadCampaigns, waTargets, pages, sessions, leadsTotal, bookingsFromLeads] = await Promise.all([
    AnalyticsEvent.aggregate([{ $match: range }, { $group: { _id: '$name', n: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: { $in: ['page_view', 'whatsapp_click', 'phone_click'] } } }, { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, name: '$name' }, n: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: range }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: 'package_view', packageSlug: { $ne: null } } }, { $group: { _id: '$packageSlug', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Lead.aggregate([{ $match: { ...range, 'packageSnapshot.slug': { $exists: true } } }, { $group: { _id: '$packageSnapshot.slug', n: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: 'page_view', sessionId: { $ne: null } } }, { $group: { _id: { s: '$sessionId', src: '$source' } } }, { $group: { _id: '$_id.src', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Lead.aggregate([{ $match: range }, { $group: { _id: '$source', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: 'page_view', 'utm.campaign': { $nin: [null, ''] } } }, { $group: { _id: '$utm.campaign', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 20 }]),
    Lead.aggregate([{ $match: { ...range, 'utm.campaign': { $nin: [null, ''] } } }, { $group: { _id: '$utm.campaign', n: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: 'whatsapp_click' } }, { $group: { _id: '$meta.target', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 15 }]),
    AnalyticsEvent.aggregate([{ $match: { ...range, name: 'page_view' } }, { $group: { _id: '$page', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 15 }]),
    AnalyticsEvent.distinct('sessionId', { ...range, sessionId: { $ne: null } }),
    Lead.countDocuments(range),
    Lead.countDocuments({ ...range, booking: { $ne: null } }),
  ]);
  const count = Object.fromEntries(byName.map((x) => [x._id, x.n])) as Record<string, number>;
  const days: string[] = [];
  for (let t = from.getTime() + 12 * 3600_000; t <= to.getTime(); t += 86400_000) days.push(isoDay(new Date(t)));
  const dmap = new Map<string, Record<string, number>>();
  for (const x of daily) { const k = x._id.day as string; dmap.set(k, { ...(dmap.get(k) ?? {}), [x._id.name]: x.n }); }
  const lmap = new Map(leadsDaily.map((x) => [x._id as string, x.n as number]));
  const leadPkgMap = new Map(leadPkgs.map((x) => [x._id as string, x.n as number]));
  const leadCampMap = new Map(leadCampaigns.map((x) => [x._id as string, x.n as number]));
  const leadSrcMap = new Map(leadsBySource.map((x) => [x._id as string, x.n as number]));
  const srcNames = new Set([...sessionsBySource.map((x) => x._id as string), ...leadsBySource.map((x) => x._id as string)]);
  return {
    from: fromIso, to: toIso,
    totals: {
      sessions: sessions.length, pageViews: count.page_view ?? 0, packageViews: count.package_view ?? 0, compares: count.package_compare ?? 0,
      calculator: count.calculator_used ?? 0, menuStarted: count.custom_menu_started ?? 0, menuCompleted: count.custom_menu_completed ?? 0,
      whatsapp: count.whatsapp_click ?? 0, phone: count.phone_click ?? 0, inquiryStarted: count.inquiry_started ?? 0, downloads: count.package_download ?? 0,
      shares: count.package_share ?? 0, leads: leadsTotal, bookings: bookingsFromLeads,
      conversion: sessions.length ? leadsTotal / sessions.length : null,
    },
    daily: days.map((day) => ({ day, views: dmap.get(day)?.page_view ?? 0, whatsapp: dmap.get(day)?.whatsapp_click ?? 0, calls: dmap.get(day)?.phone_click ?? 0, leads: lmap.get(day) ?? 0 })),
    packages: [...new Set([...pkgViews.map((x) => x._id as string), ...leadPkgs.map((x) => x._id as string)])].map((slug) => ({ slug, views: pkgViews.find((x) => x._id === slug)?.n ?? 0, leads: leadPkgMap.get(slug) ?? 0 })).sort((a, b) => b.views - a.views),
    sources: [...srcNames].map((name) => ({ name: name || 'Direct', sessions: sessionsBySource.find((x) => x._id === name)?.n ?? 0, leads: leadSrcMap.get(name) ?? 0 })).sort((a, b) => b.sessions + b.leads - a.sessions - a.leads),
    campaigns: [...new Set([...campaigns.map((x) => x._id as string), ...leadCampaigns.map((x) => x._id as string)])].map((name) => ({ name, views: campaigns.find((x) => x._id === name)?.n ?? 0, leads: leadCampMap.get(name) ?? 0 })),
    whatsappTargets: waTargets.map((x) => ({ name: (x._id as string) || 'other', n: x.n as number })),
    pages: pages.map((x) => ({ page: (x._id as string) || '/', n: x.n as number })),
  };
}

const monthKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);

/** Extra numbers for the dashboard charts: month-on-month, funnels, sources and money. Real records only. */
export async function dashboardInsights() {
  const today = todayKarachi();
  const thisMonth = today.slice(0, 7);
  const mStart = new Date(`${thisMonth}-01T00:00:00+05:00`);
  const prev = new Date(mStart.getTime() - 86400_000);
  const lastMonth = monthKey(prev);
  const lmStart = new Date(`${lastMonth}-01T00:00:00+05:00`);
  const days30 = new Date(karachiDayStart(today).getTime() - 29 * 86400_000);
  const yearAgo = new Date(mStart); yearAgo.setMonth(yearAgo.getMonth() - 11);

  const [
    leadsThis, leadsLast, bookingsThis, bookingsLast, valueThis, valueLast, paidThis, paidLast,
    daily, byEvent, byForm, byStatus, quick, payMonthly, bookedMonthly, sourcesMonth, guestsAvg,
  ] = await Promise.all([
    Lead.countDocuments({ createdAt: { $gte: mStart } }),
    Lead.countDocuments({ createdAt: { $gte: lmStart, $lt: mStart } }),
    Booking.countDocuments({ status: { $ne: 'Cancelled' }, createdAt: { $gte: mStart } }),
    Booking.countDocuments({ status: { $ne: 'Cancelled' }, createdAt: { $gte: lmStart, $lt: mStart } }),
    Booking.aggregate([{ $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: mStart } } }, { $group: { _id: null, v: { $sum: '$total' } } }]),
    Booking.aggregate([{ $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: lmStart, $lt: mStart } } }, { $group: { _id: null, v: { $sum: '$total' } } }]),
    Payment.aggregate([{ $match: { receivedAt: { $gte: mStart } } }, { $group: { _id: null, v: { $sum: { $cond: [{ $eq: ['$kind', 'Refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } }]),
    Payment.aggregate([{ $match: { receivedAt: { $gte: lmStart, $lt: mStart } } }, { $group: { _id: null, v: { $sum: { $cond: [{ $eq: ['$kind', 'Refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } }]),
    Lead.aggregate([{ $match: { createdAt: { $gte: days30 } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: { archived: false, completed: { $ne: false } } }, { $group: { _id: '$eventType', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]),
    Lead.aggregate([{ $group: { _id: '$formType', n: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: { archived: false, completed: { $ne: false } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: { formType: 'quick' } }, { $group: { _id: null, started: { $sum: 1 }, event: { $sum: { $cond: [{ $in: ['$stage', ['event', 'complete']] }, 1, 0] } }, done: { $sum: { $cond: [{ $ne: ['$completed', false] }, 1, 0] } }, booked: { $sum: { $cond: [{ $ifNull: ['$booking', false] }, 1, 0] } } } }]),
    Payment.aggregate([{ $match: { receivedAt: { $gte: yearAgo } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$receivedAt', timezone: TZ } }, v: { $sum: { $cond: [{ $eq: ['$kind', 'Refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } }]),
    Booking.aggregate([{ $match: { status: { $ne: 'Cancelled' }, createdAt: { $gte: yearAgo } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, v: { $sum: '$total' } } }]),
    Lead.aggregate([{ $match: { createdAt: { $gte: days30 } } }, { $group: { _id: '$source', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Lead.aggregate([{ $match: { guests: { $gt: 0 } } }, { $group: { _id: null, avg: { $avg: '$guests' } } }]),
  ]);

  const dayList: string[] = [];
  for (let i = 29; i >= 0; i--) dayList.push(isoDay(new Date(karachiDayStart(today).getTime() - i * 86400_000 + 12 * 3600_000)));
  const dmap = new Map(daily.map((x) => [x._id as string, x.n as number]));
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) { const m = new Date(`${thisMonth}-15T12:00:00+05:00`); m.setMonth(m.getMonth() - i); months.push(isoDay(m).slice(0, 7)); }
  const pay = new Map(payMonthly.map((x) => [x._id as string, x.v as number]));
  const booked = new Map(bookedMonthly.map((x) => [x._id as string, x.v as number]));
  const formNames: Record<string, string> = { quote: 'Full quote', quick: 'Quick quote', contact: 'Contact' };
  const q = quick[0] ?? { started: 0, event: 0, done: 0, booked: 0 };
  return {
    month: { thisMonth, lastMonth },
    compare: {
      leads: [leadsThis, leadsLast], bookings: [bookingsThis, bookingsLast],
      value: [valueThis[0]?.v ?? 0, valueLast[0]?.v ?? 0], received: [paidThis[0]?.v ?? 0, paidLast[0]?.v ?? 0],
    } as Record<string, [number, number]>,
    daily: dayList.map((day) => ({ day, n: dmap.get(day) ?? 0 })),
    byEvent: byEvent.map((x) => ({ name: (x._id as string) || 'Not given', n: x.n as number })),
    byForm: ['quote', 'quick', 'contact'].map((k) => ({ name: formNames[k], n: byForm.find((x) => x._id === k)?.n ?? 0 })),
    byStatus: byStatus.map((x) => ({ name: x._id as string, n: x.n as number })),
    quick: { started: q.started as number, event: q.event as number, done: q.done as number, booked: q.booked as number, unfinished: (q.started as number) - (q.done as number) },
    revenue: months.map((m) => ({ month: m, received: pay.get(m) ?? 0, booked: booked.get(m) ?? 0 })),
    sourcesMonth: sourcesMonth.map((s) => ({ name: (s._id as string) || 'Direct', n: s.n as number })),
    avgGuests: guestsAvg[0]?.avg ? Math.round(guestsAvg[0].avg as number) : null,
  };
}
