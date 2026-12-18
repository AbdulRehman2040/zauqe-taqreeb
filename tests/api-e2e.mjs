// End-to-end checks against a running server (default http://127.0.0.1:4321) backed by a test database.
// Needs: the server, MongoDB, and an SMTP sink on 127.0.0.1:2525 that saves mail to MAIL_DIR.
// Usage: ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api-e2e.mjs
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import mongoose from 'mongoose';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const MAIL_DIR = process.env.MAIL_DIR ?? '/tmp/zet-test/mail';
const FAIL_FLAG = process.env.SMTP_FAIL_FLAG ?? '/tmp/zet-test/smtp-fail';
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ipN = 10;
const freshIp = () => `203.0.113.${ipN++}`;
const key = () => `test-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
const mails = () => fs.readdirSync(MAIL_DIR).map((f) => fs.readFileSync(`${MAIL_DIR}/${f}`, 'utf8'));
const decodeSubject = (raw) => {
  const m = raw.match(/^Subject: (.*(?:\r\n[ \t].*)*)/m); if (!m) return '';
  return m[1].replace(/\r\n[ \t]/g, ' ').replace(/=\?utf-8\?([BQ])\?([^?]*)\?=/gi, (_, enc, t) => enc.toUpperCase() === 'B' ? Buffer.from(t, 'base64').toString() : t.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (__, h) => String.fromCharCode(parseInt(h, 16)))).replace(/\?=\s+=\?/g, '');
};

async function inquiry(body, { ip = freshIp(), base = BASE } = {}) {
  const res = await fetch(`${base}/api/inquiries`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, origin: base }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const sample = (over = {}) => ({ name: 'Ayesha Khan', phone: '0323 1234567', eventType: 'Valima', guests: 250, email: 'ayesha@example.test', eventDate: '2027-02-14', eventTime: '19:30', venue: 'Test Marquee', area: 'DHA', packageSlug: 'signature', preferredContact: 'WhatsApp', idempotencyKey: key(), startedAt: Date.now() - 60_000, utmSource: 'instagram', utmCampaign: 'winter-test', ...over });

class Admin {
  cookie = ''; csrf = '';
  async login(email, password, ip = '198.51.100.1') {
    const r = await fetch(`${BASE}/api/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': ip }, body: JSON.stringify({ email, password }) });
    this.cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    const page = await fetch(`${BASE}/admin`, { headers: { cookie: this.cookie } }).then((x) => x.text());
    this.csrf = page.match(/name="csrf-token" content="([^"]+)"/)?.[1] ?? '';
    return r.status;
  }
  async call(path, { method = 'GET', body, csrf = true } = {}) {
    const headers = { cookie: this.cookie, origin: BASE };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (csrf && method !== 'GET') headers['x-csrf-token'] = this.csrf;
    const r = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const type = r.headers.get('content-type') ?? '';
    return { status: r.status, type, body: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  }
}

async function main() {
  const db = await mongoose.connect(`${process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017'}/${process.env.MONGODB_DB_NAME ?? 'zauq_taqreeb_test'}`);
  const col = (n) => db.connection.db.collection(n);
  await col('rateLimits').deleteMany({});
  fs.mkdirSync(MAIL_DIR, { recursive: true });
  for (const f of fs.readdirSync(MAIL_DIR)) fs.unlinkSync(`${MAIL_DIR}/${f}`);
  if (fs.existsSync(FAIL_FLAG)) fs.unlinkSync(FAIL_FLAG);

  // ---------- customer journey ----------
  const a = sample();
  const r1 = await inquiry(a);
  check('Inquiry is saved and gets a reference', r1.status === 201 && /^ZET-\d{4}-\d{5}$/.test(r1.body.reference ?? ''), `${r1.status} ${r1.body.reference}`);
  const lead = await col('leads').findOne({ reference: r1.body.reference });
  check('Phone number is normalised to 92…', lead?.phone === '923231234567', lead?.phone);
  check('Package price comes from the database', lead?.packageSnapshot?.pricePerHead > 0 && lead?.estimatedAmount === lead.packageSnapshot.pricePerHead * 250, `${lead?.packageSnapshot?.pricePerHead} x 250 = ${lead?.estimatedAmount}`);
  check('City defaults to Karachi and UTM source is kept', lead?.city === 'Karachi' && /instagram/i.test(lead?.source ?? lead?.utm?.source ?? ''), `${lead?.city} / ${lead?.source}`);
  check('Quote form is stored as a quote', lead?.formType === 'quote', lead?.formType);
  const c1 = await inquiry({ name: 'Hamza Ali', phone: '0333 7654321', eventType: 'Birthday', guests: 60, formType: 'contact', idempotencyKey: key(), startedAt: Date.now() - 20_000 });
  const cLead = c1.body.reference ? await col('leads').findOne({ reference: c1.body.reference }) : null;
  check('Short contact form is saved with only name, phone, event and guests', c1.status === 201 && cLead?.formType === 'contact' && cLead?.guests === 60 && !cLead?.email, `${c1.status} ${JSON.stringify(c1.body).slice(0, 160)}`);
  await sleep(1500);
  const subjects = mails().map(decodeSubject);
  check('Business gets the new inquiry email', subjects.some((s) => s === `New Quote Request | Zauq-e-Taqreeb | ${r1.body.reference}`), subjects.join(' || '));
  check('Customer gets the confirmation email', subjects.some((s) => s.startsWith("We've Received Your Inquiry | Zauq-e-Taqreeb")));
  check('Customer email goes to the customer address', mails().some((m) => m.startsWith('X-Rcpt: ayesha@example.test')));

  const dup = await inquiry({ ...a });
  check('Sending the same form twice does not make a second lead', dup.body.duplicate === true && dup.body.reference === r1.body.reference && (await col('leads').countDocuments({ idempotencyKey: a.idempotencyKey })) === 1);
  const forged = await inquiry(sample({ pricePerHead: 1, estimatedAmount: 5, packageSlug: 'signature' }));
  const fl = await col('leads').findOne({ reference: forged.body.reference });
  check('Prices sent by the browser are ignored', fl && fl.estimatedAmount === fl.packageSnapshot.pricePerHead * 250, String(fl?.estimatedAmount));
  const bad = await inquiry(sample({ name: '', phone: '12345' }));
  check('Missing name and bad phone are refused with field messages', bad.status === 422 && bad.body.fieldErrors?.name && bad.body.fieldErrors?.phone);
  const bot = await inquiry(sample({ website: 'http://spam.example' }));
  check('Honeypot field blocks bots', bot.status === 400 && !bot.body.ok);
  const fast = await inquiry(sample({ startedAt: Date.now() }));
  check('Forms sent too fast are refused', fast.status === 400);
  const inj = await inquiry(sample({ packageSlug: { $ne: null } }));
  check('Objects in place of text are refused (NoSQL injection)', inj.status === 422);
  const goneDish = await inquiry(sample({ packageSlug: undefined, customDishes: ['Mutton Biryani', 'Made Up Dish <script>'] }));
  const gl = await col('leads').findOne({ reference: goneDish.body.reference });
  check('Custom menu keeps only real dishes', gl && !gl.customDishes.some((d) => /Made Up/.test(d)), JSON.stringify(gl?.customDishes));
  const ip = freshIp(); let last;
  for (let i = 0; i < 6; i++) last = await inquiry(sample(), { ip });
  check('Rate limit stops floods from one connection', last.status === 429);

  // ---------- email failure and retry ----------
  fs.writeFileSync(FAIL_FLAG, '1');
  const ef = await inquiry(sample({ email: 'retry@example.test' }));
  check('Lead is still saved when email fails', ef.status === 201 && !!(await col('leads').findOne({ reference: ef.body.reference })));
  const failedJobs = await col('emailLogs').find({ 'related.reference': ef.body.reference }).toArray();
  check('Failed emails are kept for retry with the error', failedJobs.length >= 1 && failedJobs.every((j) => j.status !== 'sent' && j.lastError), failedJobs.map((j) => `${j.status}:${j.lastError}`).join(' | '));
  fs.unlinkSync(FAIL_FLAG);

  // ---------- database failure ----------
  const dead = spawn(process.execPath, ['--env-file=.env', 'dist/server/entry.mjs'], { env: { ...process.env, PORT: '4399', HOST: '127.0.0.1', MONGODB_URI: 'mongodb://127.0.0.1:27999' }, stdio: 'ignore' });
  await sleep(2500);
  const dbFail = await inquiry(sample(), { base: 'http://127.0.0.1:4399' });
  check('When the database is down the form does not report success', dbFail.status >= 500 && dbFail.body.ok === false, `${dbFail.status} ${dbFail.body.error}`);
  dead.kill();

  // ---------- admin security ----------
  const anon = await fetch(`${BASE}/api/admin/leads`);
  check('Admin API refuses requests without sign-in', anon.status === 401);
  const anonPage = await fetch(`${BASE}/admin/leads`, { redirect: 'manual' });
  check('Admin pages redirect to sign-in', anonPage.status === 302 && /\/admin\/login/.test(anonPage.headers.get('location') ?? ''));
  const reg = await fetch(`${BASE}/api/admin/staff`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: '{"name":"x","email":"x@x.x","password":"abc123456789"}' });
  check('No public registration', reg.status === 401);
  const wrong = new Admin();
  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push(await fetch(`${BASE}/api/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': `192.0.2.${i}` }, body: JSON.stringify({ email: 'nobody@example.test', password: 'wrong-password-1' }) }).then((x) => x.status));
  check('Sign-in is rate limited', statuses.slice(0, 6).every((s) => s === 401) && statuses[6] === 429, statuses.join(','));
  void wrong;

  const ad = new Admin();
  check('Owner can sign in', (await ad.login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)) === 200 && ad.csrf.length > 10);
  const cookieFlags = await fetch(`${BASE}/api/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '198.51.100.2' }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) }).then((x) => x.headers.getSetCookie().join(';'));
  check('Session cookie is HttpOnly and SameSite', /HttpOnly/i.test(cookieFlags) && /SameSite=(Lax|Strict)/i.test(cookieFlags), cookieFlags.replace(/=[^;]{20,}/, '=…'));
  const noCsrf = await ad.call('/api/admin/leads', { method: 'POST', body: { name: 'x' }, csrf: false });
  check('Changes without the security token are refused (CSRF)', noCsrf.status === 403);
  const cross = await fetch(`${BASE}/api/admin/leads`, { method: 'POST', headers: { cookie: ad.cookie, origin: 'https://evil.example', 'x-csrf-token': ad.csrf, 'content-type': 'application/json' }, body: '{}' });
  check('Requests from other websites are refused', cross.status === 403);

  // ---------- admin: leads ----------
  const list = await ad.call(`/api/admin/leads?q=${r1.body.reference}`);
  check('New inquiry appears in the leads list', list.body.items?.[0]?.reference === r1.body.reference);
  const leadId = list.body.items[0].id;
  const st = await ad.call(`/api/admin/leads/${leadId}`, { method: 'PATCH', body: { status: 'Contacted', followUpAt: new Date(Date.now() - 86400_000).toISOString() } });
  check('Lead status and follow-up date can be changed', st.status === 200);
  const note = await ad.call(`/api/admin/leads/${leadId}/notes`, { method: 'POST', body: { text: 'Called, wants a tasting.' } });
  check('Notes can be added', note.status === 200 || note.status === 201);
  const detail = await ad.call(`/api/admin/leads/${leadId}`);
  const tl = detail.body.lead?.timeline ?? detail.body.timeline ?? [];
  check('Timeline records the changes', tl.some((t) => t.type === 'status') && tl.some((t) => t.type === 'note'), tl.map((t) => t.type).join(','));
  const overdue = await ad.call('/api/admin/leads?followUp=overdue');
  check('Overdue follow-ups can be filtered', overdue.body.items?.some((l) => l.id === leadId));
  const q = await ad.call(`/api/admin/leads/${leadId}/quotation`, { method: 'PUT', body: { pricePerHead: 1100, guests: 250, items: ['Chicken Biryani', 'Qorma', 'Naan'], additionalCharges: [{ label: 'Live BBQ', amount: 15000 }], discount: 5000, validDays: 7, notes: 'Test quotation' } });
  check('Quotation can be saved', q.status === 200, JSON.stringify(q.body).slice(0, 200));
  const qpdf = await ad.call(`/api/admin/leads/${leadId}/quotation`);
  check('Quotation PDF downloads', qpdf.type.includes('pdf') && qpdf.body.slice(0, 4).toString() === '%PDF');
  const qmail = await ad.call(`/api/admin/leads/${leadId}/quotation`, { method: 'POST', body: {} });
  check('Quotation can be emailed', qmail.status === 200, JSON.stringify(qmail.body).slice(0, 200));
  const csv = await fetch(`${BASE}/api/admin/leads?q=${r1.body.reference}&format=csv`, { headers: { cookie: ad.cookie } });
  const csvText = await csv.text();
  check('Leads export as CSV', csv.headers.get('content-type')?.includes('csv') && csvText.includes(r1.body.reference), `${csv.status} ${csv.headers.get('content-type')} ${csvText.slice(0, 120)}`);
  check('CSV export guards against formula injection', !/\n[=+\-@]/.test(csvText.replace(/\r/g, '')));

  // ---------- home page quick quote quiz (step 1 saves the lead) ----------
  const step = async (path, body, ip = freshIp()) => {
    const res = await fetch(`${BASE}/api/inquiries/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, origin: BASE }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  // Leftovers from an earlier run would change the counts below.
  await col('leads').deleteMany({ phone: '923007654321' }); await col('customers').deleteMany({ phone: '923007654321' });
  const qip = freshIp();
  const qkey = key();
  const s1 = await step('start', { name: 'Quiz Finisher', phone: '0300 7654321', email: 'finisher@example.test', idempotencyKey: qkey, startedAt: Date.now() - 20_000, formPage: '/' }, qip);
  check('Quiz step 1 saves a lead at once and returns a reference', s1.status === 201 && /^ZET-/.test(s1.body.reference ?? '') && (s1.body.token ?? '').length >= 20, `${s1.status} ${s1.body.reference}`);
  const p1 = await col('leads').findOne({ reference: s1.body.reference });
  check('The step 1 lead is marked unfinished, with name and number', p1?.completed === false && p1?.stage === 'contact' && p1?.formType === 'quick' && p1?.phone === '923007654321' && p1?.guests === 0, JSON.stringify({ c: p1?.completed, st: p1?.stage }));
  const qlist = await ad.call(`/api/admin/leads?q=${s1.body.reference}`);
  check('The unfinished lead shows in admin with its unfinished mark', qlist.body.items?.[0]?.completed === false && qlist.body.items?.[0]?.formType === 'quick');
  const s1again = await step('start', { name: 'Quiz Finisher', phone: '0300 7654321', idempotencyKey: qkey, startedAt: Date.now() - 20_000 }, qip);
  check('Pressing Next twice keeps one lead', s1again.status === 200 && s1again.body.reference === s1.body.reference && (await col('leads').countDocuments({ phone: '923007654321' })) === 1);
  const qtoken = s1again.body.token;
  const badStep = await step('progress', { leadToken: 'x'.repeat(30), eventType: 'Mehndi', guests: 150 });
  check('Step 2 with an unknown token asks to start again', badStep.status === 410);
  const s2 = await step('progress', { leadToken: qtoken, eventType: 'Mehndi', guests: 180, eventDate: '2027-03-10', area: 'Gulshan' }, qip);
  const p2 = await col('leads').findOne({ reference: s1.body.reference });
  check('Quiz step 2 adds the event to the same lead', s2.status === 200 && p2?.stage === 'event' && p2?.guests === 180 && p2?.eventType === 'Mehndi' && p2?.completed === false, `${s2.status} ${p2?.stage}`);
  const fin = await inquiry({ ...sample({ name: 'Quiz Finisher', phone: '0300 7654321', email: 'finisher@example.test', eventType: 'Mehndi', guests: 180, eventDate: '2027-03-10', area: 'Gulshan', packageSlug: 'royal', formType: 'quick', preferredContact: 'Phone call', utmSource: undefined, utmCampaign: undefined }), leadToken: qtoken }, { ip: qip });
  const p3 = await col('leads').find({ phone: '923007654321' }).toArray();
  check('Finishing the quiz completes the same lead with the same reference', fin.status === 201 && fin.body.reference === s1.body.reference && p3.length === 1 && p3[0].completed === true && p3[0].stage === 'complete' && p3[0].packageSnapshot?.slug === 'royal', `${fin.status} ${fin.body.reference} leads=${p3.length}`);
  check('The finished lead keeps no step token', !(await col('leads').findOne({ reference: s1.body.reference }, { projection: { progressTokenHash: 1 } }))?.progressTokenHash);
  const cust = await col('customers').findOne({ phone: '923007654321' });
  check('One customer record, counted once', cust?.leadCount === 1, `leadCount=${cust?.leadCount}`);
  await sleep(1500);
  check('Finishing the quiz sends the normal new-lead email', mails().some((m) => m.includes(s1.body.reference) && /New/i.test(decodeSubject(m))));
  const again = await inquiry({ ...sample({ formType: 'quick' }), leadToken: qtoken }, { ip: qip });
  check('Sending the finished quiz again makes no new lead', (again.status === 200 || again.status === 410) && (await col('leads').countDocuments({ phone: '923007654321' })) === 1, `${again.status}`);

  // drop-off: someone stops after step 1, and the team is emailed after 20 minutes
  const dkey = key();
  const d1 = await step('start', { name: 'Quiz Leaver', phone: '0311 2223334', idempotencyKey: dkey, startedAt: Date.now() - 20_000 });
  check('A visitor who leaves after step 1 is still saved as a lead', d1.status === 201 && (await col('leads').findOne({ reference: d1.body.reference }))?.completed === false);
  await col('leads').updateOne({ reference: d1.body.reference }, { $set: { createdAt: new Date(Date.now() - 25 * 60_000) } });
  await step('start', { name: 'Quiz Trigger', phone: '0312 5556667', idempotencyKey: key(), startedAt: Date.now() - 20_000 });
  await sleep(1500);
  const unfinishedMail = mails().find((m) => m.includes(d1.body.reference) && /Unfinished/i.test(decodeSubject(m)));
  check('The team gets an "unfinished quote, please call" email for the leaver', !!unfinishedMail, decodeSubject(unfinishedMail ?? ''));
  const leaver = await col('leads').findOne({ reference: d1.body.reference });
  check('The leaver is emailed about once only', !!leaver?.partialNotifiedAt);
  await step('start', { name: 'Quiz Trigger 2', phone: '0312 5556668', idempotencyKey: key(), startedAt: Date.now() - 20_000 });
  await sleep(800);
  check('No second email for the same leaver', mails().filter((m) => m.includes(d1.body.reference) && /Unfinished/i.test(decodeSubject(m))).length === 1);
  const leaverDetail = await ad.call(`/api/admin/leads/${leaver?._id}`);
  check('Admin can open the unfinished lead', leaverDetail.status === 200 && leaverDetail.body.lead?.completed === false);

  // ---------- admin: convert to booking, payments ----------
  const pk = (await ad.call('/api/admin/catalog/packages')).body.items.find((p) => p.slug === 'signature');
  const conv = await ad.call(`/api/admin/leads/${leadId}/convert`, { method: 'POST', body: { customerName: 'Ayesha Khan', phone: '03231234567', email: 'ayesha@example.test', eventType: 'Valima', eventDate: '2027-02-14', eventTime: '19:30', venue: 'Test Marquee', guests: 250, packageSlug: pk.slug, packageName: pk.name, pricePerHead: pk.pricePerHead, items: pk.items, additionalCharges: [{ label: 'Live BBQ', amount: 15000 }], discount: 5000, status: 'Confirmed', sendConfirmation: true } });
  check('Lead converts to a booking', conv.status === 201 || conv.status === 200, JSON.stringify(conv.body).slice(0, 240));
  const bookingId = conv.body.id ?? conv.body.booking?.id;
  const b = await ad.call(`/api/admin/bookings/${bookingId}`);
  const bk = b.body.booking ?? b.body;
  check('Booking total is worked out on the server', bk.total === pk.pricePerHead * 250 + 15000 - 5000, `${bk.total}`);
  const after = await ad.call(`/api/admin/leads/${leadId}`);
  check('Lead is marked Confirmed after conversion', (after.body.lead ?? after.body).status === 'Confirmed');
  const pay = await ad.call(`/api/admin/bookings/${bookingId}/payments`, { method: 'POST', body: { amount: 100000, method: 'Bank Transfer', receivedAt: new Date().toISOString().slice(0, 10), note: 'Advance', sendReceipt: true } });
  check('Payment can be recorded', pay.status === 201 || pay.status === 200, JSON.stringify(pay.body).slice(0, 200));
  const b2 = (await ad.call(`/api/admin/bookings/${bookingId}`)).body;
  const bk2 = b2.booking ?? b2;
  check('Balance and payment status update', bk2.amountPaid === 100000 && bk2.balance === bk2.total - 100000 && bk2.paymentStatus === 'Partially Paid', `${bk2.amountPaid}/${bk2.balance}/${bk2.paymentStatus}`);
  for (const kind of ['quotation', 'confirmation', 'invoice']) {
    const pdf = await ad.call(`/api/admin/bookings/${bookingId}/pdf?kind=${kind}`);
    check(`Booking ${kind} PDF downloads`, pdf.type.includes('pdf') && pdf.body.slice(0, 4).toString() === '%PDF');
  }
  const pk2 = await ad.call(`/api/admin/catalog/packages/${pk.id}`, { method: 'PATCH', body: { pricePerHead: pk.pricePerHead + 100 } });
  const bk3 = (await ad.call(`/api/admin/bookings/${bookingId}`)).body;
  check('Changing a package price keeps the booking price', pk2.status === 200 && (bk3.booking ?? bk3).pricePerHead === pk.pricePerHead);
  await ad.call(`/api/admin/catalog/packages/${pk.id}`, { method: 'PATCH', body: { pricePerHead: pk.pricePerHead } });
  const pubPage = await fetch(`${BASE}/packages/signature`).then((x) => x.text());
  check('Website reads package prices from the database', pubPage.includes(pk.pricePerHead.toLocaleString('en-PK')) || pubPage.includes(String(pk.pricePerHead)));

  // ---------- email retry from admin ----------
  const fjs = await col('emailLogs').find({ 'related.reference': ef.body.reference, status: { $ne: 'sent' } }).toArray();
  const rts = [];
  for (const fj of fjs) rts.push(await ad.call(`/api/admin/email/${fj._id}/retry`, { method: 'POST' }));
  check('Failed emails send when retried', rts.length > 0 && rts.every((rt) => rt.body.ok === true), JSON.stringify(rts.map((r) => r.body)));
  const proc = await ad.call('/api/admin/email/process', { method: 'POST' });
  check('Email queue can be run from the panel', proc.status === 200);
  const pending = await col('emailLogs').countDocuments({ status: { $in: ['pending', 'failed'] }, 'related.reference': ef.body.reference });
  check('No emails for the failed inquiry are left unsent', pending === 0, String(pending));
  const em = await ad.call('/api/admin/email');
  check('Email history hides the SMTP password', !JSON.stringify(em.body).includes(process.env.SMTP_PASS ?? '§§none§§') && /•••/.test(em.body.smtp?.from ?? '') && em.body.smtp?.provider === 'smtp');
  const prev = await ad.call('/api/admin/email/preview?template=quotation');
  check('Email templates can be previewed', prev.body.templates?.length >= 7 && prev.body.html?.includes('Zauq'));

  // ---------- catalogue, content, settings ----------
  const dish = await ad.call('/api/admin/catalog/dishes', { method: 'POST', body: { name: `Test Kheer ${Date.now()}`, category: 'desserts', pricePerPerson: null, available: true } });
  check('Dish can be added', dish.status === 201, JSON.stringify(dish.body).slice(0, 200));
  const dishGone = await ad.call(`/api/admin/catalog/dishes/${dish.body.id ?? dish.body.item?.id}`, { method: 'DELETE' });
  check('Dish can be deleted', dishGone.status === 200);
  const dupPkg = await ad.call('/api/admin/catalog/packages-duplicate', { method: 'POST', body: { id: pk.id } });
  check('Package can be duplicated', dupPkg.status === 201 || dupPkg.status === 200);
  const gal = await ad.call('/api/admin/catalog/gallery', { method: 'POST', body: { url: 'javascript:alert(1)', alt: 'x' } });
  check('Gallery refuses unsafe image addresses', gal.status === 422);
  const content = (await ad.call('/api/admin/content')).body;
  const draft = { ...content.draft, hero: { ...content.draft.hero, heading: 'Test heading for preview' } };
  const saveDraft = await ad.call('/api/admin/content', { method: 'PUT', body: draft });
  // The hero styles its last words in gold, so compare the visible text with tags removed.
  const pageText = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const live = await fetch(`${BASE}/`).then((x) => x.text()).then(pageText);
  const prevPage = await fetch(`${BASE}/?preview=${saveDraft.body.previewToken}`).then((x) => x.text()).then(pageText);
  check('Draft shows in preview but not on the live site', saveDraft.status === 200 && prevPage.includes('Test heading for preview') && !live.includes('Test heading for preview'), `${saveDraft.status} ${JSON.stringify(saveDraft.body).slice(0, 300)} preview:${prevPage.includes('Test heading')} live:${live.includes('Test heading')}`);
  const disc = await ad.call('/api/admin/content', { method: 'POST', body: { action: 'discard' } });
  check('Draft can be discarded', disc.status === 200);
  const set = (await ad.call('/api/admin/settings')).body;
  const badSet = await ad.call('/api/admin/settings', { method: 'PUT', body: { ...set.config, analytics: { ga4Id: 'bad', metaPixelId: '' } } });
  check('Settings check tracking IDs', badSet.status === 422);
  const an = await ad.call(`/api/admin/analytics?from=${new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`);
  check('Analytics report loads and counts inquiries', an.status === 200 && an.body.totals.leads >= 1, `leads ${an.body.totals?.leads}`);
  const act = await ad.call('/api/admin/activity');
  check('Activity log records admin actions', act.body.items?.some((i) => i.action === 'lead_updated'));
  // ---------- staff accounts, roles and password reset ----------
  const staffEmail = `staff-${Date.now()}@example.test`;
  const mk = await ad.call('/api/admin/staff', { method: 'POST', body: { name: 'Test Staff', email: staffEmail, role: 'staff', password: `Start${Date.now()}x` } });
  check('Owner can add a staff account', mk.status === 201);
  const weak = await ad.call('/api/admin/staff', { method: 'POST', body: { name: 'Weak', email: `weak-${Date.now()}@example.test`, role: 'staff', password: 'short' } });
  check('Weak passwords are refused', weak.status === 422);
  for (const f of fs.readdirSync(MAIL_DIR)) fs.unlinkSync(`${MAIL_DIR}/${f}`);
  const forgotReal = await fetch(`${BASE}/api/admin/auth/forgot`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '198.51.100.9' }, body: JSON.stringify({ email: staffEmail }) });
  const forgotFake = await fetch(`${BASE}/api/admin/auth/forgot`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'x-forwarded-for': '198.51.100.9' }, body: JSON.stringify({ email: 'nobody@example.test' }) });
  const [fr, ff] = [await forgotReal.json(), await forgotFake.json()];
  check('Password reset gives the same answer for unknown emails', forgotReal.status === forgotFake.status && JSON.stringify(fr) === JSON.stringify(ff));
  await sleep(800);
  const resetMail = mails().find((m) => m.includes(staffEmail.split('@')[0]) || /reset-password\?token=/.test(m.replace(/=\r\n/g, '')));
  const token = resetMail?.replace(/=\r\n/g, '').replace(/=3D/g, '=').match(/reset-password\?token=([A-Za-z0-9_-]+)/)?.[1];
  check('Password reset email is sent with a link', !!token);
  const newPw = `Reset${Date.now()}y`;
  const rs = await fetch(`${BASE}/api/admin/auth/reset`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ token, password: newPw }) });
  check('Password can be reset with the link', rs.status === 200);
  const rs2 = await fetch(`${BASE}/api/admin/auth/reset`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ token, password: newPw + 'z' }) });
  check('A reset link works only once', rs2.status >= 400);
  const st2 = new Admin();
  check('Staff can sign in with the new password', (await st2.login(staffEmail, newPw)) === 200);
  const stSet = await st2.call('/api/admin/settings', { method: 'PUT', body: set.config });
  const stStaff = await st2.call('/api/admin/staff', { method: 'POST', body: { name: 'X', email: 'x2@example.test', role: 'owner', password: 'abcdefghij12' } });
  const stAct = await st2.call('/api/admin/activity');
  check('Staff cannot change settings, add accounts or read the activity log', stSet.status === 403 && stStaff.status === 403 && stAct.status === 403, `${stSet.status} ${stStaff.status} ${stAct.status}`);
  const stLeads = await st2.call('/api/admin/leads');
  check('Staff can work on leads', stLeads.status === 200);
  const staffId = (await ad.call('/api/admin/staff')).body.items.find((x) => x.email === staffEmail).id;
  await ad.call(`/api/admin/staff/${staffId}`, { method: 'PATCH', body: { active: false } });
  check('Turning off an account signs it out at once', (await st2.call('/api/admin/leads')).status === 401);
  // ---------- roles: Owner, Admin, Manager, Staff, each checked on the server ----------
  const stamp = Date.now();
  const pw = `Role${stamp}pass`;
  const mkRole = async (role) => {
    const email = `${role}-${stamp}@example.test`;
    const r = await ad.call('/api/admin/staff', { method: 'POST', body: { name: `Test ${role}`, email, role, title: `${role} title`, phone: '0300 1112233', password: pw } });
    return { email, status: r.status, id: r.body.id };
  };
  const [rAdmin, rManager, rStaff] = [await mkRole('admin'), await mkRole('manager'), await mkRole('staff')];
  check('Owner can add Admin, Manager and Staff accounts', [rAdmin, rManager, rStaff].every((x) => x.status === 201), [rAdmin, rManager, rStaff].map((x) => x.status).join(' '));
  const stored = await col('admins').find({ email: { $in: [rAdmin.email, rManager.email, rStaff.email] } }).toArray();
  check('Passwords are stored hashed, never as typed', stored.length === 3 && stored.every((a) => /^\$2[aby]\$12\$/.test(a.passwordHash) && !JSON.stringify(a).includes(pw)));
  const asRole = async (email, ip) => { const a = new Admin(); const st = await a.login(email, pw, ip); return { a, st }; };
  const { a: aAdm, st: s1st } = await asRole(rAdmin.email, '198.51.100.21');
  const { a: aMgr, st: s2st } = await asRole(rManager.email, '198.51.100.22');
  const { a: aStf, st: s3st } = await asRole(rStaff.email, '198.51.100.23');
  check('Each role can sign in', s1st === 200 && s2st === 200 && s3st === 200, `${s1st} ${s2st} ${s3st}`);
  const pkgList = (await ad.call('/api/admin/catalog/packages')).body.items ?? [];
  const somePkg = pkgList[0];
  const probe = async (a) => {
    const r = {};
    r.leadsGet = (await a.call('/api/admin/leads')).status;
    r.leadPatch = (await a.call(`/api/admin/leads/${leadId}`, { method: 'PATCH', body: { followUpAt: null } })).status;
    r.note = (await a.call(`/api/admin/leads/${leadId}/notes`, { method: 'POST', body: { text: 'Role check note' } })).status;
    r.csv = (await a.call('/api/admin/leads?format=csv')).status;
    r.bookingGet = (await a.call(`/api/admin/bookings/${bookingId}`)).status;
    r.bookingPatch = (await a.call(`/api/admin/bookings/${bookingId}`, { method: 'PATCH', body: { venue: 'Test Marquee' } })).status;
    r.pdf = (await a.call(`/api/admin/bookings/${bookingId}/pdf?kind=invoice`)).status;
    r.pay = (await a.call(`/api/admin/bookings/${bookingId}/payments`, { method: 'POST', body: { amount: 1, method: 'Cash', receivedAt: new Date().toISOString().slice(0, 10), note: 'role check' } })).status;
    r.catalog = somePkg ? (await a.call(`/api/admin/catalog/packages/${somePkg.id ?? somePkg._id}`, { method: 'PATCH', body: { tagline: somePkg.tagline ?? '' } })).status : 0;
    r.content = (await a.call('/api/admin/content', { method: 'PUT', body: {} })).status;
    r.settings = (await a.call('/api/admin/settings', { method: 'PUT', body: set.config })).status;
    r.staffAdd = (await a.call('/api/admin/staff', { method: 'POST', body: { name: 'Probe', email: `probe-${Math.random().toString(36).slice(2)}@example.test`, role: 'staff', password: pw } })).status;
    r.analytics = (await a.call('/api/admin/analytics')).status;
    r.activity = (await a.call('/api/admin/activity')).status;
    r.emailRetry = (await a.call('/api/admin/email/process', { method: 'POST' })).status;
    return r;
  };
  const pS = await probe(aStf), pM = await probe(aMgr), pA = await probe(aAdm);
  const ok = (v) => v >= 200 && v < 300, no = (v) => v === 403;
  check('Staff can see and update requests and add notes', ok(pS.leadsGet) && ok(pS.leadPatch) && ok(pS.note), JSON.stringify(pS));
  check('Staff are refused on money, CSV, bookings edits, menus, website text, settings, accounts and reports',
    [pS.csv, pS.bookingPatch, pS.pdf, pS.pay, pS.catalog, pS.content, pS.settings, pS.staffAdd, pS.analytics, pS.activity, pS.emailRetry].every(no), JSON.stringify(pS));
  const stBk = (await aStf.call(`/api/admin/bookings/${bookingId}`)).body;
  check('Staff see a booking without any prices or payments', ok(pS.bookingGet) && stBk.booking && !('total' in stBk.booking) && !('pricePerHead' in stBk.booking) && stBk.payments.length === 0 && stBk.money === false);
  const stCust = (await aStf.call('/api/admin/customers')).body;
  check('Staff see customers without booking values', stCust.items?.length > 0 && stCust.items.every((c) => !('value' in c) && !('paid' in c)));
  check('Managers can work requests, bookings, payments, menus, CSV and reports', [pM.leadsGet, pM.leadPatch, pM.note, pM.csv, pM.bookingGet, pM.bookingPatch, pM.pdf, pM.pay, pM.catalog, pM.analytics].every(ok), JSON.stringify(pM));
  check('Managers are refused on website text, settings, accounts, activity log and email tools', [pM.content, pM.settings, pM.staffAdd, pM.activity, pM.emailRetry].every(no), JSON.stringify(pM));
  check('Admins can do everything the owner does in daily use', [pA.leadsGet, pA.csv, pA.bookingPatch, pA.pay, pA.catalog, pA.settings, pA.staffAdd, pA.analytics, pA.activity].every(ok) && pA.content !== 403, JSON.stringify(pA));
  const admOwner = await aAdm.call('/api/admin/staff', { method: 'POST', body: { name: 'Sneaky', email: `sneaky-${stamp}@example.test`, role: 'owner', password: pw } });
  const admAdmin = await aAdm.call('/api/admin/staff', { method: 'POST', body: { name: 'Sneaky2', email: `sneaky2-${stamp}@example.test`, role: 'admin', password: pw } });
  const ownerId = (await ad.call('/api/admin/staff')).body.items.find((x) => x.role === 'owner')?.id;
  const admEditOwner = await aAdm.call(`/api/admin/staff/${ownerId}`, { method: 'PATCH', body: { active: false } });
  const admPromote = await aAdm.call(`/api/admin/staff/${rStaff.id}`, { method: 'PATCH', body: { role: 'admin' } });
  check('An Admin cannot create Owners or Admins, touch the Owner, or promote anyone to Admin', [admOwner.status, admAdmin.status, admEditOwner.status, admPromote.status].every(no), `${admOwner.status} ${admAdmin.status} ${admEditOwner.status} ${admPromote.status}`);
  const admToManager = await aAdm.call(`/api/admin/staff/${rStaff.id}`, { method: 'PATCH', body: { role: 'manager', title: 'Promoted' } });
  const nowRole = (await col('admins').findOne({ email: rStaff.email }))?.role;
  check('An Admin can change Staff to Manager, and it applies at once', ok(admToManager.status) && nowRole === 'manager' && ok((await aStf.call('/api/admin/analytics')).status));
  await ad.call(`/api/admin/staff/${rStaff.id}`, { method: 'PATCH', body: { role: 'staff' } });
  const selfRole = await aAdm.call(`/api/admin/staff/${rAdmin.id}`, { method: 'PATCH', body: { role: 'owner' } });
  const selfOff = await aAdm.call(`/api/admin/staff/${rAdmin.id}`, { method: 'PATCH', body: { active: false } });
  check('Nobody can raise their own role or turn themselves off', selfRole.status >= 400 && selfOff.status >= 400, `${selfRole.status} ${selfOff.status}`);
  const lastOwner = await ad.call(`/api/admin/staff/${ownerId}`, { method: 'PATCH', body: { role: 'admin' } });
  check('The last Owner is protected', lastOwner.status >= 400);
  const pageGet = async (a, path) => (await fetch(`${BASE}${path}`, { headers: { cookie: a.cookie }, redirect: 'manual' }));
  const stContent = await pageGet(aStf, '/admin/content'), stTeam = await pageGet(aStf, '/admin/team'), stLeadsPage = await pageGet(aStf, '/admin/leads');
  const mgTeam = await pageGet(aMgr, '/admin/team'), mgPackages = await pageGet(aMgr, '/admin/packages'), adTeam = await pageGet(aAdm, '/admin/team');
  check('Pages a role cannot use send it back to the dashboard', stContent.status === 302 && /denied=1/.test(stContent.headers.get('location') ?? '') && stTeam.status === 302 && mgTeam.status === 302, `${stContent.status} ${stTeam.status} ${mgTeam.status}`);
  check('Pages a role can use open normally', stLeadsPage.status === 200 && mgPackages.status === 200 && adTeam.status === 200, `${stLeadsPage.status} ${mgPackages.status} ${adTeam.status}`);
  const stDash = await (await pageGet(aStf, '/admin')).text();
  check('The Staff menu hides what Staff cannot open', stDash.includes('My account') && !stDash.includes('href="/admin/content"') && !stDash.includes('href="/admin/team"') && !stDash.includes('href="/admin/packages"') && stDash.includes('href="/admin/leads"'));
  check('The Staff dashboard shows no money', !/Payments received|Booked value|Still to collect/.test(stDash));
  await ad.call(`/api/admin/staff/${rManager.id}`, { method: 'PATCH', body: { active: false } });
  check('A turned-off Manager is signed out at once', (await aMgr.call('/api/admin/leads')).status === 401);

  const sign = await ad.call('/api/admin/uploads/sign', { method: 'POST', body: { folder: 'gallery' } });
  check('Upload signing answers clearly when Cloudinary is not set up', sign.status === 503 || sign.status === 200, `${sign.status} ${sign.body.error ?? ''}`);

  const out = await ad.call('/api/admin/auth/logout', { method: 'POST' });
  const afterOut = await ad.call('/api/admin/leads');
  check('Logout ends the session', out.status === 200 && afterOut.status === 401);

  await mongoose.disconnect();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
