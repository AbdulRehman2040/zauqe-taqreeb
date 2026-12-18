# Zauq-e-Taqreeb catering website and admin panel

> **Setting it up for the first time?** Follow [SETUP.md](SETUP.md): database, every Vercel variable, email, uploads, team roles and the domain, step by step.

The public website for Zauq-e-Taqreeb (Pakistani catering in Karachi) and the private `/admin` panel that runs the business behind it: leads, bookings, customers, packages, menus, gallery, reviews, website text, emails and analytics.

- **Website:** Astro (server rendered), TypeScript, Tailwind CSS, React for the interactive parts (package calculator, menu builder, multi-step quote form).
- **Data:** MongoDB Atlas through Mongoose. Packages, prices, dishes, services, gallery, reviews and website text are all read from the database, so changes made in the admin panel appear on the site without a redeploy.
- **Email:** [Resend](https://resend.com) over its HTTPS API, with a retry queue. Gmail SMTP still works as a fallback when no Resend key is set.
- **Images:** Cloudinary signed uploads from the admin panel (or any https image address).
- **Hosting:** Vercel (serverless functions plus a daily cron job). A plain Node server also works.

---

## 1. Requirements

- Node.js 22 or newer (`node --version`)
- A MongoDB Atlas cluster (the free M0 tier is enough to start)
- A Resend account with the sending domain verified (see below)
- A Cloudinary account (free tier is fine) for photo uploads
- A Vercel account linked to this GitHub repository

## 2. Environment variables

Copy `.env.example` to `.env` for local work. On Vercel, add the same names under **Project Settings → Environment Variables** (Production and Preview). Never commit `.env`; it is in `.gitignore`.

| Name | Required | What it is |
| --- | --- | --- |
| `MONGODB_URI` | yes | Atlas connection string, `mongodb+srv://USER:PASSWORD@cluster.../?retryWrites=true&w=majority` |
| `MONGODB_DB_NAME` | yes | Database name, e.g. `zauq_taqreeb` |
| `SESSION_SECRET` | yes | Long random string (`openssl rand -hex 32`). Changing it signs everyone out. |
| `PUBLIC_SITE_URL` | yes | The live address, e.g. `https://zauqetaqreeb.com`. Used for canonical links, the sitemap, email links and the same-site check on forms. Set it before building. |
| `RESEND_API_KEY` | yes | Resend API key (starts with `re_`). A "Sending access" key is enough. |
| `EMAIL_FROM` | yes | Sender address on a domain verified in Resend, e.g. `bookings@zauqetaqreeb.com` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | no | Only if you'd rather send through Gmail. Used when `RESEND_API_KEY` is empty. |
| `ADMIN_NOTIFICATION_EMAIL` | yes | Where new-inquiry alerts go. Extra recipients can be added in the admin panel. |
| `CLOUDINARY_CLOUD_NAME` | for uploads | From the Cloudinary dashboard |
| `CLOUDINARY_API_KEY` | for uploads | From the Cloudinary dashboard |
| `CLOUDINARY_API_SECRET` | for uploads | From the Cloudinary dashboard. Stays on the server; the browser only receives a short-lived signature. |
| `CRON_SECRET` | on Vercel | Random string. Vercel Cron sends it to `/api/cron/email`; requests without it are refused. |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_NAME`, `ADMIN_SEED_PASSWORD` | optional | Only for a non-interactive `npm run create-admin`. Remove them afterwards. |

Google Analytics 4 and the Meta Pixel are not environment variables: paste their IDs in **Admin → Website Settings**. Leave them empty to keep them off.

Secrets are read from `process.env` when the server runs. They are never written into the built files or sent to the browser, and the admin panel only ever shows the sender address with the key hidden.

### Resend

1. Create an account at resend.com and open **Domains → Add domain**. Add `zauqetaqreeb.com` (or the domain you send from) and copy the DNS records it shows into the domain's DNS. Wait until it says **Verified**.
2. Open **API Keys → Create API key**, choose **Sending access**, and copy the key.
3. On Vercel set `RESEND_API_KEY` to that key and `EMAIL_FROM` to an address on the verified domain, e.g. `bookings@zauqetaqreeb.com`. Set `ADMIN_NOTIFICATION_EMAIL` to the inbox that should get new-inquiry alerts; customer replies go there too.
4. Redeploy, then use **Admin → Email Settings → Check connection** and **Send test**.

Until a domain is verified, Resend only delivers to the account owner's own address. If the key ever leaks, delete it in Resend and create a new one.

### MongoDB Atlas

1. Create a project and a cluster (M0 is fine), region close to Pakistan (e.g. Mumbai or Bahrain).
2. **Database Access:** add a database user with a strong generated password and the "Read and write to any database" role.
3. **Network Access:** Vercel functions do not have fixed addresses, so allow `0.0.0.0/0`. The database is still protected by the user name and password.
4. **Connect → Drivers:** copy the connection string into `MONGODB_URI` and put the password in place of `<password>`.

### Cloudinary

Copy the cloud name, API key and API secret from the Cloudinary dashboard into the three `CLOUDINARY_*` variables. Uploaded photos go into a `zauq-e-taqreeb/` folder. Without Cloudinary the admin panel still accepts any `https://` image address.

## 3. First run

```bash
npm install
cp .env.example .env        # then fill it in
npm run seed                # six packages, dishes, categories, services and default website text
npm run create-admin        # asks for email, name and password of the owner account
npm run dev                 # http://localhost:4321 and http://localhost:4321/admin
```

- `npm run seed` is safe to run again: it only adds what is missing. `npm run seed -- --reset-catalogue` puts the packages, dishes and services back to the original menu (it asks no questions, so use it with care).
- There is no public sign-up. The first Owner account is made with `npm run create-admin`; everyone else is added in **Admin → Team and roles** with a role (Owner, Admin, Manager or Staff), or with `npm run create-admin -- --role=manager` and so on. Running `create-admin` for an existing email resets that account's password and signs it out everywhere.
- Passwords need at least 10 characters with letters and numbers.

## 4. Deploying to Vercel

1. Import the GitHub repository in Vercel. Framework preset: **Astro**. Build command `npm run build`, output is handled by the Vercel adapter.
2. Add every variable from section 2, including `PUBLIC_SITE_URL` and `CRON_SECRET`.
3. Deploy, then run `npm run seed` and `npm run create-admin` once from your computer with `.env` pointing at the production database.
4. Add the domain under **Project Settings → Domains**, then update `PUBLIC_SITE_URL` and redeploy.
5. In Google Search Console, add the domain and submit `https://YOUR-DOMAIN/sitemap.xml`.

`vercel.json` schedules `/api/cron/email` once a day (the limit on Vercel's free plan). It retries emails that failed and queues event reminders. On a paid Vercel plan you can change the schedule to every 15 minutes (`*/15 * * * *`). Waiting emails can also be sent at any time from **Admin → Emails → Run queue now**.

### Running on your own server instead

```bash
npm run build:node
PORT=4321 HOST=0.0.0.0 node --env-file=.env dist/server/entry.mjs
npm run email-worker        # separate process: sends queued emails every minute
```

Put it behind HTTPS (e.g. Nginx or Caddy) and keep `PUBLIC_SITE_URL` set to the public https address.

## 5. How an inquiry flows

1. The customer fills the quote form (or the package calculator / menu builder hands them to it).
2. The server checks every field, cleans the text, normalises Pakistani phone numbers to `92XXXXXXXXXX`, looks up the package and dish prices in the database and works out the estimate itself. Prices sent by the browser are ignored.
3. Spam protection: hidden honeypot field, minimum fill time, same-site check, and limits of 5 inquiries per 10 minutes and 20 per day from one connection. A double click or resend of the same form is recognised and returns the same reference.
4. The lead is saved with a reference like `ZET-2026-00001`. If the database cannot be reached, the customer sees an error and the WhatsApp numbers, never a false "thank you".
5. The business alert ("New Catering Inquiry | Zauq-e-Taqreeb | ZET-…") and, if the customer gave an email, their confirmation are sent. A failed email does not lose the lead: it is kept in the email queue and retried later (after 1, 5, 15, 60 and 180 minutes, whenever the queue next runs), and it can be retried by hand from the admin panel.
6. The customer sees their reference and a WhatsApp button that opens a chat with the reference already typed in.
7. The lead appears in **Admin → Leads** straight away.

## 6. The admin panel

Sign in at `/admin/login`. Sessions use an HTTP-only, secure cookie and end after 2 hours without activity or 12 hours in total. Every change is protected with a CSRF token and a same-site check, sign-in attempts are rate-limited, and role permissions (Owner, Admin, Manager, Staff) are enforced on the server for every action.

- **Today (dashboard):** what needs doing now, this month against last month with trend lines, and business reports drawn from live data: requests per day, where requests come from, the home page quick quote funnel (unfinished quotes included), requests by form and event type, the status pipeline, booked and collected money for 12 months, events and requests per month, and popular packages. Empty data shows as zero; nothing is invented. Money figures are hidden from roles that cannot see them.
- **Leads:** search and filters, status (New, Contacted, Follow-up Required, Quotation Sent, Negotiating, Confirmed, Lost, Cancelled), notes, assignment, follow-up dates, WhatsApp and call buttons, quotation PDF and email, convert to booking, CSV export, archive, full history.
- **Bookings:** table and calendar, automatic totals and balance in PKR, payments with receipts, quotation, invoice and confirmation PDFs and emails.
- **Customers:** built automatically from inquiries and bookings by phone number.
- **Packages:** add, edit, rename, re-price, change dishes and image, minimum guests, order (drag or arrows), featured, publish/hide, duplicate, archive. Old leads, quotations and bookings keep the price they were made with, and each package keeps a price history.
- **Custom Menu** and **Dishes:** dish list by course with optional prices; custom menu inquiries are listed separately. Dishes without prices are shown on the site as "Request a quote".
- **Services, Gallery, Testimonials:** full editing, ordering and publish switches. Gallery and testimonials stay hidden on the website until real photos and reviews are published.
- **Website Content:** business details, home page, about page, questions, footer and search-engine text, saved as a draft with a private preview link before publishing. Every image on the site can be replaced by upload or https address.
- **Email Settings:** connection check, test email, history with search, failed emails with retry, template previews and recipients. The Resend key is never shown.
- **Analytics:** page views, WhatsApp clicks (by button and number), inquiries, sources, campaigns (UTM tags), packages and pages for any date range, with CSV export. WhatsApp clicks are counted separately from leads.
- **Team and roles:** add, edit and turn off accounts with a role (Owner, Admin, Manager, Staff), plus a table of what each role can do.
- **Settings:** notification recipients, customer confirmation email on/off, reminder timing, GA4 and Meta Pixel IDs, search engine codes, change password, activity log.

Password reset: **Forgot password** on the sign-in page emails a link that works once and expires after 30 minutes.

## 7. Images

Every stock photo used on the site is listed with its source, photographer and licence in [`IMAGE-SOURCES.md`](IMAGE-SOURCES.md). They are used only to show dishes and service types; none is presented as a past Zauq-e-Taqreeb event. Replace them with your own photos in the admin panel whenever you have them. `scripts/optimize-images.mjs` regenerates the resized WebP/AVIF files in `public/images` from the originals.

### Link previews, service pages and area pages

- Each package has its own share link (`/packages/<slug>`) and its own 1200x630 preview picture made from its menu card, in `public/og/menus/`. After adding or replacing a menu card in `public/menus/`, run `node scripts/make-share-images.mjs` to make its preview. A package with a Cloudinary menu card gets its preview from Cloudinary, so no script is needed.
- Service pages (`/services/<slug>`) take their title, summary and photo from the admin panel. The longer text on each page (what is included, dishes to consider, FAQs) is in `src/data/service-pages.ts`.
- Area pages (`/areas/<slug>`) come from `src/data/areas.ts`. To add an area, add an entry there with only facts you are sure of.
- `node scripts/make-page-images.mjs` makes the preview pictures for service and area pages in `public/og/services/` and `public/og/areas/`. Run it after adding a service or an area.
- The sitemap, `llms.txt`, the header menu and the footer pick up new services and areas by themselves.

## 8. Backups

- **Atlas automatic backups** are included on paid clusters (M10 and up). On M0, take your own:
  ```bash
  mongodump --uri="$MONGODB_URI" --db=zauq_taqreeb --out=backup-$(date +%F)
  # restore:  mongorestore --uri="$MONGODB_URI" --nsInclude='zauq_taqreeb.*' backup-YYYY-MM-DD/
  ```
- Keep at least one weekly copy somewhere other than Atlas (for example an encrypted drive).
- Leads and bookings can also be exported as CSV from the admin panel at any time.
- Photos uploaded through Cloudinary stay in your Cloudinary account.

## 9. Tests

The test scripts run against a running server and a **test** database (never production). They create test leads, bookings and accounts.

```bash
npm run build:node
PORT=4321 node --env-file=.env dist/server/entry.mjs &
ADMIN_EMAIL=owner@example.test ADMIN_PASSWORD='…' node --env-file=.env tests/api-e2e.mjs
ADMIN_EMAIL=owner@example.test ADMIN_PASSWORD='…' SHOTS=/tmp/shots node --env-file=.env tests/ui-e2e.mjs
```

`api-e2e.mjs` covers the inquiry journey, emails, duplicates, forged prices, spam checks, database and email failures, sign-in security, CSRF, roles, leads, bookings, payments, PDFs, content drafts and analytics. It expects a local SMTP sink on `SMTP_PORT` so no real email is sent. `ui-e2e.mjs` fills the quote form on a phone-sized browser and opens every admin page on desktop and phone, failing on script errors or sideways scrolling. Both need Chrome; `tests/browser.mjs` finds it.

## 10. Privacy and security notes

- The privacy policy is at `/privacy` and lists analytics only when GA4 or the Pixel is switched on.
- Customer details are never sent to analytics tools.
- Server logs never include passwords, session tokens or email keys.
- Uploads accept only JPEG, PNG, WebP and AVIF images up to 10 MB; image addresses must be `https://`.
- All database queries use validated values, so query operators sent by a browser (NoSQL injection) are rejected.
