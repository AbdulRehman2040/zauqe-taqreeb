// Browser walkthrough: a customer sends an inquiry, then an owner works it in the admin panel.
// Every admin page is opened on desktop and phone sizes, checked for script errors, and saved as a screenshot.
// Usage: ADMIN_EMAIL=… ADMIN_PASSWORD=… SHOTS=/path node tests/ui-e2e.mjs
import fs from 'node:fs';
import { launch } from './browser.mjs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const SHOTS = process.env.SHOTS ?? '/tmp/zet-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`); };

const browser = await launch();
const errors = [];
function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource: the server responded with a status of 40[134]/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
}

// ---------- customer journey: quote on a phone ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.201' } });
  const page = await ctx.newPage(); watch(page, 'quote');
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${SHOTS}/m-quote-step1.png`, fullPage: false });
  await page.locator('label:has(input[name=qf-menu])').nth(2).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.locator('#qf-name').waitFor();
  await page.fill('#qf-name', 'Bilal Ahmed');
  await page.fill('#qf-phone', '0300-1234567');
  await page.fill('#qf-email', 'bilal@example.test');
  await page.selectOption('#qf-eventType', 'Wedding');
  await page.getByRole('button', { name: '300', exact: true }).click();
  await page.fill('#qf-eventDate', '2027-03-20');
  await page.fill('#qf-area', 'DHA Phase 6');
  const overflowQ = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Quote form fits a phone screen', overflowQ <= 1, `overflow ${overflowQ}`);
  await page.screenshot({ path: `${SHOTS}/m-quote-step2.png`, fullPage: false });
  await page.waitForTimeout(2600);
  await page.getByRole('button', { name: /Get my quote/ }).click();
  await page.waitForURL(/\/thank-you\?ref=/, { timeout: 15000 });
  const ref = new URL(page.url()).searchParams.get('ref');
  check('Customer sends a quote from a phone and lands on the thank-you page', /^ZET-\d{4}-\d{5}$/.test(ref ?? ''), ref);
  await page.getByText(/Thank you, Bilal/).waitFor({ timeout: 10000 });
  check('Thank-you page shows the reference', (await page.textContent('main'))?.includes(ref ?? '§'));
  const wa = await page.locator('main a.btn-wa').first().getAttribute('href');
  check('WhatsApp follow-up carries the reference', decodeURIComponent(wa ?? '').includes(ref ?? '§'));
  await page.screenshot({ path: `${SHOTS}/m-thank-you.png`, fullPage: false });
  process.env.REF = ref;
  await ctx.close();
}

// ---------- customer journey: short contact form on desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.202' } });
  const page = await ctx.newPage(); watch(page, 'contact');
  await page.goto(`${BASE}/contact`, { waitUntil: 'networkidle' });
  await page.fill('#cf-name', 'Sana Raza');
  await page.fill('#cf-phone', '0321-5550000');
  await page.selectOption('#cf-eventType', { index: 2 });
  await page.fill('#cf-guests', '80');
  await page.waitForTimeout(2600);
  await page.getByRole('button', { name: /Send message/ }).click();
  await page.waitForURL(/\/thank-you\?ref=/, { timeout: 15000 });
  await page.getByText(/Thank you, Sana/).waitFor({ timeout: 10000 });
  check('Contact form without email saves and lands on the thank-you page', /We have your message/.test(await page.textContent('main') ?? ''));
  await page.screenshot({ path: `${SHOTS}/d-thank-you-contact.png`, fullPage: false });
  await ctx.close();
}

// ---------- admin on desktop and phone ----------
const PAGES = [
  ['dashboard', '/admin'], ['leads', '/admin/leads'], ['bookings', '/admin/bookings'], ['bookings-calendar', '/admin/bookings?view=calendar'],
  ['customers', '/admin/customers'], ['packages', '/admin/packages'], ['custom-menu', '/admin/custom-menu'], ['dishes', '/admin/dishes'],
  ['services', '/admin/services'], ['gallery', '/admin/gallery'], ['testimonials', '/admin/testimonials'], ['content', '/admin/content'],
  ['email', '/admin/email'], ['analytics', '/admin/analytics'], ['settings', '/admin/settings'], ['new-booking', '/admin/bookings/new'],
];
for (const [size, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: size === 'm' ? 2 : 1, isMobile: size === 'm', hasTouch: size === 'm', extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${size === 'd' ? 30 : 31}` } });
  const page = await ctx.newPage(); watch(page, `admin-${size}`);
  await page.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
  if (size === 'd') await page.screenshot({ path: `${SHOTS}/d-admin-login.png` });
  await page.fill('input[type=email]', process.env.ADMIN_EMAIL);
  await page.fill('input[type=password]', process.env.ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await page.waitForURL(`${BASE}/admin`, { timeout: 15000 });
  check(`Owner signs in (${size === 'd' ? 'desktop' : 'phone'})`, true);
  for (const [name, path] of PAGES) {
    const before = errors.length;
    const res = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const bad = await page.locator('text=/Something went wrong|Unexpected error/').count();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${name} opens without errors (${size})`, res?.status() === 200 && errors.length === before && bad === 0 && overflow <= 1, `${res?.status()} overflow ${overflow}${errors.length > before ? ` ${errors.slice(before).join(' | ')}` : ''}`);
    await page.screenshot({ path: `${SHOTS}/${size}-admin-${name}.png`, fullPage: size === 'd' });
  }
  if (size === 'd') {
    // Work the inquiry the customer just sent.
    await page.goto(`${BASE}/admin/leads?q=${process.env.REF}`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Bilal Ahmed' }).first().click();
    await page.waitForLoadState('networkidle');
    check('Lead detail shows the inquiry', await page.getByText('Bilal Ahmed').first().isVisible());
    await page.screenshot({ path: `${SHOTS}/d-admin-lead-detail.png`, fullPage: true });
    const statusSel = page.locator('select').filter({ has: page.locator('option', { hasText: 'Quotation Sent' }) }).first();
    await statusSel.selectOption('Contacted');
    await page.waitForTimeout(800);
    await page.getByPlaceholder(/note/i).first().fill('Spoke on WhatsApp, sending a quotation.');
    await page.getByRole('button', { name: /Add note/ }).click();
    await page.waitForTimeout(800);
    check('Status change and note show in the timeline', await page.getByText('Spoke on WhatsApp, sending a quotation.').isVisible() && await page.getByText(/to Contacted/).first().isVisible());
    // Packages: open the editor.
    await page.goto(`${BASE}/admin/packages`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Edit' }).first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/d-admin-package-edit.png` });
    check('Package editor opens', await page.getByLabel(/Price per head/).isVisible());
    await page.keyboard.press('Escape');
    // Content: change a heading, save, check the preview, discard.
    await page.goto(`${BASE}/admin/content`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Home: top' }).click();
    const heading = page.getByRole('textbox', { name: /^Heading/ });
    await heading.fill('Preview test heading');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.getByRole('link', { name: /Preview draft/ }).waitFor({ timeout: 10000 });
    const href = await page.getByRole('link', { name: /Preview draft/ }).getAttribute('href');
    const prev = await ctx.newPage();
    await prev.goto(`${BASE}${href}`, { waitUntil: 'networkidle' });
    check('Website content preview shows the saved draft', await prev.getByText('Preview test heading').first().isVisible());
    await prev.close();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Discard draft' }).click();
    await page.waitForTimeout(800);
    // Email templates tab.
    await page.goto(`${BASE}/admin/email`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Templates' }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/d-admin-email-templates.png`, fullPage: true });
    // Booking detail, if any.
    await page.goto(`${BASE}/admin/bookings?from=2020-01-01`, { waitUntil: 'networkidle' });
    const first = page.locator('table a[href^="/admin/bookings/"]').first();
    if (await first.count()) { await first.click(); await page.waitForLoadState('networkidle'); await page.screenshot({ path: `${SHOTS}/d-admin-booking-detail.png`, fullPage: true }); check('Booking detail opens', page.url().includes('/admin/bookings/')); }
    // Logout.
    await page.getByRole('button', { name: /Log ?out/i }).first().click();
    await page.waitForURL(/\/admin\/login/, { timeout: 10000 });
    const back = await page.goto(`${BASE}/admin/leads`);
    check('Logging out locks the panel', back?.url().includes('/admin/login'));
  }
  await ctx.close();
}
await browser.close();
if (errors.length) console.log('Script errors:\n' + errors.join('\n'));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
