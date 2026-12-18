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
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource: the server responded with a status of 40[134]/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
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

// ---------- home page quick quote quiz: full flow on a phone, drop-off on desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.211' } });
  const page = await ctx.newPage(); watch(page, 'home-quiz-phone');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.locator('#quick-quote').scrollIntoViewIfNeeded();
  await page.locator('#qq-name').waitFor({ timeout: 10000 });
  const overflowH = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Home page with the quiz fits a phone screen', overflowH <= 1, `overflow ${overflowH}`);
  await page.screenshot({ path: `${SHOTS}/m-home-quiz-1.png`, fullPage: false });
  await page.getByRole('button', { name: /Next: your event/ }).click();
  check('Step 1 asks for the name and number first', await page.locator('#qq-name-err').isVisible());
  await page.fill('#qq-name', 'Hamza Siddiqui');
  await page.fill('#qq-phone', '0333-4445556');
  await page.waitForTimeout(1700);
  await page.getByRole('button', { name: /Next: your event/ }).click();
  await page.getByRole('form', { name: /Step 2 of 3/ }).waitFor({ timeout: 10000 });
  check('Step 1 moves on to the event step', true);
  await page.getByRole('form', { name: /Step 2 of 3/ }).getByRole('button', { name: 'Valima' }).click();
  await page.getByRole('button', { name: '300', exact: true }).click();
  await page.fill('#qq-area', 'Clifton');
  await page.screenshot({ path: `${SHOTS}/m-home-quiz-2.png`, fullPage: false });
  await page.getByRole('button', { name: /Next: choose a menu/ }).click();
  await page.getByRole('form', { name: /Step 3 of 3/ }).waitFor({ timeout: 10000 });
  await page.locator('label').filter({ hasText: /Royal/ }).first().click();
  await page.screenshot({ path: `${SHOTS}/m-home-quiz-3.png`, fullPage: false });
  await page.getByRole('button', { name: /Get my quote/ }).click();
  await page.waitForURL(/\/thank-you\?ref=/, { timeout: 15000 });
  await page.getByText(/Thank you, Hamza/).waitFor({ timeout: 10000 });
  const main = await page.textContent('main') ?? '';
  check('Finishing the quiz lands on the thank-you page with the 2 to 3 hour call back', /within 2 to 3 hours/.test(main) && /ZET-\d{4}-\d{5}/.test(main));
  await page.screenshot({ path: `${SHOTS}/m-home-quiz-thank-you.png`, fullPage: false });
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.212' } });
  const page = await ctx.newPage(); watch(page, 'home-quiz-desktop');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.locator('#quick-quote').scrollIntoViewIfNeeded();
  await page.locator('#qq-name').waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/d-home-quiz-1.png`, fullPage: false });
  await page.fill('#qq-name', 'Leaving Visitor');
  await page.fill('#qq-phone', '0345-1112223');
  await page.waitForTimeout(1700);
  await page.getByRole('button', { name: /Next: your event/ }).click();
  await page.getByRole('form', { name: /Step 2 of 3/ }).waitFor({ timeout: 10000 });
  await page.screenshot({ path: `${SHOTS}/d-home-quiz-2.png`, fullPage: false });
  await page.locator('[data-tiktok-wrap]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/d-home-tiktok.png`, fullPage: false });
  check('Home page shows the TikTok section with the follow button', await page.getByRole('link', { name: /Follow on TikTok/ }).first().isVisible());
  await ctx.close();
  process.env.LEAVER = '923451112223';
}

// ---------- package share sheet on a phone, services menu, service and area pages ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); watch(page, 'share-phone');
  await page.goto(`${BASE}/packages`, { waitUntil: 'networkidle' });
  const pill = page.locator('button.share-pill').first();
  await pill.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await pill.boundingBox(); const card = await page.locator('a[data-menu-zoom]').first().boundingBox();
  check('Share button sits at the top left of the menu card', box && card && box.x - card.x < 40 && box.y - card.y < 40, JSON.stringify(box));
  await page.screenshot({ path: `${SHOTS}/m-packages-share-button.png`, fullPage: false });
  await pill.click();
  const sheet = page.locator('#share-sheet');
  await sheet.waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/m-share-sheet.png`, fullPage: false });
  const waHref = await page.locator('#share-wa').getAttribute('href') ?? '';
  const fbHref = await page.locator('#share-fb').getAttribute('href') ?? '';
  check('Share sheet opens with WhatsApp, Facebook, Telegram, copy link and menu card', await page.locator('#share-tg').isVisible() && await page.locator('#share-copy').isVisible() && await page.locator('#share-dl').isVisible());
  check('WhatsApp share carries the package link and price', /packages%2F[a-z0-9-]+/.test(waHref) && /per%20guest/.test(waHref), waHref.slice(0, 90));
  check('Facebook share uses the package page link', /sharer\.php\?u=http/.test(fbHref) && /packages%2F/.test(fbHref));
  await page.locator('[data-share-close]').click();
  check('Share sheet closes', !(await sheet.isVisible()));
  // the shared page's own preview
  const slug = decodeURIComponent(fbHref).match(/packages\/([a-z0-9-]+)/)?.[1];
  await page.goto(`${BASE}/packages/${slug}`, { waitUntil: 'networkidle' });
  const ogImg = await page.locator('meta[property="og:image"]').getAttribute('content');
  check('Package page link preview is its own menu card', /\/og\/menus\/menu-[a-z0-9-]+\.jpg$/.test(ogImg ?? ''), ogImg);
  await page.screenshot({ path: `${SHOTS}/m-package-detail-share.png`, fullPage: false });
  // phone menu: services and areas as lists
  await page.locator('[data-menu-open]').click();
  await page.locator('#mobile-menu summary', { hasText: 'Services' }).click();
  await page.waitForTimeout(300);
  check('Phone menu lists every service', await page.locator('#mobile-menu a[href="/services/wedding-catering"]').isVisible() && await page.locator('#mobile-menu a[href="/services/event-planning"]').isVisible());
  await page.screenshot({ path: `${SHOTS}/m-menu-services.png`, fullPage: false });
  for (const [path, label] of [['/services/wedding-catering', 'service'], ['/areas/gulshan-e-iqbal', 'area']]) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`The ${label} page fits a phone screen`, overflow <= 1 && await page.locator('h1').count() === 1, `overflow ${overflow}`);
    await page.screenshot({ path: `${SHOTS}/m-${label}-page.png`, fullPage: true });
  }
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); watch(page, 'services-dropdown');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const panel = page.locator('#services-menu');
  await page.locator('[data-dd] > div > a').hover();
  await page.waitForTimeout(350);
  check('Hovering Services opens the dropdown', await panel.isVisible());
  await page.screenshot({ path: `${SHOTS}/d-services-dropdown.png`, fullPage: false });
  await page.mouse.move(700, 600); await page.waitForTimeout(350);
  check('Dropdown closes when the mouse leaves', !(await panel.isVisible()));
  await page.locator('[data-dd-btn]').focus();
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('Keyboard opens the dropdown', await panel.isVisible() && (await page.locator('[data-dd-btn]').getAttribute('aria-expanded')) === 'true');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Escape closes it', !(await panel.isVisible()));
  for (const p of ['/services/corporate-catering', '/areas/dha', '/areas']) {
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${SHOTS}/d${p.replace(/\//g, '-')}.png`, fullPage: true });
  }
  check('Footer lists the areas we serve', await page.locator('footer a[href="/areas/clifton"]').count() === 1);
  await ctx.close();
}

// ---------- admin on desktop and phone ----------
const PAGES = [
  ['dashboard', '/admin'], ['leads', '/admin/leads'], ['bookings', '/admin/bookings'], ['bookings-calendar', '/admin/bookings?view=calendar'],
  ['customers', '/admin/customers'], ['packages', '/admin/packages'], ['custom-menu', '/admin/custom-menu'], ['dishes', '/admin/dishes'],
  ['services', '/admin/services'], ['gallery', '/admin/gallery'], ['testimonials', '/admin/testimonials'], ['content', '/admin/content'],
  ['email', '/admin/email'], ['analytics', '/admin/analytics'], ['settings', '/admin/settings'], ['team', '/admin/team'], ['new-booking', '/admin/bookings/new'],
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
    await page.goto(`${BASE}/admin/leads?q=Leaving%20Visitor`, { waitUntil: 'networkidle' });
    check('A visitor who left the quiz after step 1 shows in admin as Unfinished', await page.locator('text=Leaving Visitor >> visible=true').count() > 0 && await page.locator('text=Unfinished >> visible=true').count() > 0);
    await page.screenshot({ path: `${SHOTS}/d-admin-unfinished-lead.png`, fullPage: false });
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
