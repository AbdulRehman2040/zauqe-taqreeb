# Going live: step-by-step setup

This guide takes the site from this repository to a working website on Vercel with its own database, email, photo uploads and admin team. Do the steps in this order: each one needs what the step before it made.

**Keep every key and password out of GitHub.** This repository is public. Secrets go only into Vercel's Environment Variables and into a local `.env` file on your own computer (`.env` is already ignored by git). Nothing below should ever be pasted into a commit, an issue or a chat.

You will need about an hour, access to the domain's DNS (where `zauqetaqreeb.com` is registered), and a computer with Node.js 22 or newer.

---

## The variables at a glance

| Variable | Needed? | Where it comes from | Example (not a real value) |
| --- | --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas → Connect → Drivers (step 1) | `mongodb+srv://zet_app:PASSWORD@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority` |
| `MONGODB_DB_NAME` | Yes | You choose it | `zauq_taqreeb` |
| `SESSION_SECRET` | Yes | You generate it (step 2) | 64 random letters and numbers |
| `PUBLIC_SITE_URL` | Yes | The live address, no slash at the end | `https://zauqetaqreeb.com` |
| `RESEND_API_KEY` | Yes, for email | Resend → API Keys (step 4) | starts with `re_` |
| `EMAIL_FROM` | Yes, for email | An address on the domain you verified in Resend | `bookings@zauqetaqreeb.com` |
| `ADMIN_NOTIFICATION_EMAIL` | Yes, for email | The inbox that should get new-request alerts | `zauqetaqreeb@gmail.com` |
| `CLOUDINARY_CLOUD_NAME` | For photo uploads | Cloudinary dashboard (step 5) | `dzx1abcde` |
| `CLOUDINARY_API_KEY` | For photo uploads | Cloudinary dashboard | 15 digits |
| `CLOUDINARY_API_SECRET` | For photo uploads | Cloudinary dashboard | 27 characters |
| `CRON_SECRET` | Yes, on Vercel | You generate it (step 2) | 64 random letters and numbers |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | No | Only if you send through Gmail instead of Resend | `smtp.gmail.com`, `465`, `true`, your Gmail, an App Password |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_NAME`, `ADMIN_SEED_PASSWORD` | No | Only for a one-off non-interactive `create-admin` run (step 7) | remove after use |

Google Analytics 4, the Meta Pixel, and the Google Search Console and Bing codes are **not** environment variables. They are pasted in the admin panel later (step 9).

---

## Step 1. Create the database (MongoDB Atlas)

1. Sign up or sign in at [cloud.mongodb.com](https://cloud.mongodb.com) and create a **Project** (for example "Zauq-e-Taqreeb").
2. Click **Create** to make a cluster. The free **M0** tier is enough to start. Pick a region close to Karachi if one is offered (AWS Mumbai `ap-south-1` is usually the nearest). Name it anything, for example `Cluster0`.
3. **Database Access → Add New Database User.**
   - Method: Password.
   - User name: for example `zet_app`.
   - Click **Autogenerate Secure Password** and copy it somewhere safe for the next few minutes.
   - Role: **Read and write to any database**.
4. **Network Access → Add IP Address → Allow access from anywhere** (`0.0.0.0/0`). Vercel's servers do not have fixed addresses, so this is needed. The database is still protected by the user name and password.
5. Go back to the cluster and click **Connect → Drivers**. Copy the connection string. It looks like:
   `mongodb+srv://zet_app:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`
6. Replace `<db_password>` (including the angle brackets) with the password from step 3. If the password has symbols such as `@ : / ? # % +`, they must be URL-encoded (for example `@` becomes `%40`). The simplest fix is to generate a password with only letters and numbers.
7. That full string is your **`MONGODB_URI`**. Use **`MONGODB_DB_NAME=zauq_taqreeb`**. The app creates the collections on first use.

## Step 2. Make the two random secrets

You need two different long random strings: **`SESSION_SECRET`** (signs admin sign-ins and reset links) and **`CRON_SECRET`** (protects the daily email job).

Run this twice on your computer and copy each result:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

(`openssl rand -hex 32` does the same on Mac or Linux.) Changing `SESSION_SECRET` later signs everyone out, so set it once and leave it.

## Step 3. Put the project on Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub and click **Add New → Project**.
2. Import the `zauqe-taqreeb` repository. Framework preset: **Astro** (detected automatically). Leave the build command as `npm run build`.
3. Before clicking Deploy, open **Environment Variables** and add these, ticking **Production** and **Preview**:
   - `MONGODB_URI`, `MONGODB_DB_NAME`, `SESSION_SECRET`, `CRON_SECRET`
   - `PUBLIC_SITE_URL` = `https://zauqetaqreeb.com` (use the address the site will finally live on, even before the domain is connected)
4. Click **Deploy**. Email and photo uploads are added in the next steps, so a first deploy without them is fine.
5. Optional but recommended: **Project Settings → Functions → Function Region**, choose the region nearest to your Atlas cluster (for Mumbai, `bom1`). The admin panel feels faster when the server sits next to the database.

**Any time you change an environment variable, redeploy** (Deployments → the latest one → **Redeploy**). Vercel only reads variables when a deployment starts.

## Step 4. Email (Resend)

1. Sign up at [resend.com](https://resend.com). Open **Domains → Add Domain** and enter `zauqetaqreeb.com` (or a subdomain such as `mail.zauqetaqreeb.com`).
2. Resend shows a few DNS records (a TXT record for DKIM and MX/TXT records for SPF). Add each one at your domain's DNS provider exactly as shown. Wait until Resend says **Verified** (minutes to a few hours).
3. **API Keys → Create API Key.** Permission: **Sending access**. Copy the key (it starts with `re_`). Resend shows it only once.
4. In Vercel add:
   - `RESEND_API_KEY` = that key
   - `EMAIL_FROM` = an address on the verified domain, for example `bookings@zauqetaqreeb.com` (the mailbox does not need to exist)
   - `ADMIN_NOTIFICATION_EMAIL` = the inbox that should get new-request alerts. Customer replies also go there.
5. Redeploy.

Until the domain is verified, Resend only delivers to your own Resend account address. If a key is ever exposed, delete it in Resend and make a new one.

*Gmail instead of Resend (optional):* leave `RESEND_API_KEY` empty and set `SMTP_USER` to the Gmail address and `SMTP_PASS` to a Gmail **App Password** (Google Account → Security → 2-Step Verification → App passwords). `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`. Gmail limits daily sending, so Resend is the better choice for a business.

## Step 5. Photo uploads (Cloudinary)

1. Sign up at [cloudinary.com](https://cloudinary.com) (the free plan is fine).
2. On the dashboard (Programmable Media → **Dashboard**, or Settings → **API Keys**) copy **Cloud name**, **API Key** and **API Secret**.
3. In Vercel add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, then redeploy.

The secret stays on the server; the browser only ever gets a short-lived upload signature. Photos are stored in a `zauq-e-taqreeb/` folder. Without Cloudinary, the admin panel still accepts any `https://` image address.

## Step 6. The daily email job (CRON_SECRET)

Nothing to click: `vercel.json` already tells Vercel to call `/api/cron/email` once a day (04:00 UTC, 9 AM in Karachi). Vercel sends `CRON_SECRET` with each call, and the app refuses calls without it. The job retries emails that failed and sends event reminders.

Check it under **Project Settings → Cron Jobs** after the first deploy. On a paid Vercel plan you can make it run every 15 minutes by changing the schedule to `*/15 * * * *`. Waiting emails can also be sent any time from **Admin → Emails → Run queue now**.

## Step 7. Fill the menu and make the owner account

This runs once, from your own computer, against the live database.

1. Clone the repository and install:
   ```bash
   git clone https://github.com/AbdulRehman2040/zauqe-taqreeb.git
   cd zauqe-taqreeb
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in at least `MONGODB_URI`, `MONGODB_DB_NAME` and `SESSION_SECRET` with **the same values as on Vercel**.
3. Load the packages, dishes, services and website text:
   ```bash
   npm run seed
   ```
   It is safe to run again: it only adds what is missing.
4. Make the **Owner** account (it asks for email, name and a password of at least 10 characters with letters and numbers; the password is hidden as you type):
   ```bash
   npm run create-admin
   ```
   Running it again for the same email resets that account's password and signs it out everywhere. To make another role from the command line, add `-- --role=admin`, `-- --role=manager` or `-- --role=staff`.

Your local `.env` now holds live secrets: keep it on your computer only.

## Step 8. Sign in and add the team

1. Open `https://YOUR-VERCEL-ADDRESS/admin/login` (or the real domain once step 10 is done) and sign in as the Owner.
2. Open **Team and roles → Add team member** for each person. Give everyone their own sign-in; never share the Owner password.

| Role | What they can do |
| --- | --- |
| **Owner** | Everything, including every account, settings and deleting payments. Only an Owner can add or change Owner and Admin accounts. The last Owner can never be turned off. |
| **Admin** | Everything except Owner and Admin accounts. Can add, edit and turn off Managers and Staff. |
| **Manager** | Requests, bookings, payments, customers, menus, gallery, reviews and reports. No website text, settings or accounts. |
| **Staff** | Works requests: calls, notes, status and follow-ups. Can see bookings and customers. Sees no prices, payments or revenue, and cannot change menus, the website or settings. |

The server checks the role on every action, not just the menu. Turning an account off or resetting someone's password signs that person out at once. Anyone can change their own password under **My account**, and **Forgot password** on the sign-in page emails a reset link once Resend is working.

## Step 9. Check the admin settings

As the Owner, open **Settings → Website**:

- Who gets new-request alerts, and how many days before an event the reminder goes out.
- **Google Analytics 4 ID** (looks like `G-XXXXXXXXXX`) and **Meta Pixel ID**, if you use them. Empty means off.
- **Google Search Console code** and **Bing Webmaster Tools code** (see step 11).
- The **Connected services** panel shows which of the database, email, Cloudinary and cron are set up. Everything should be green before launch.

Then open **Emails → Check connection** and **Send test** to confirm mail arrives, and check the phone and WhatsApp numbers under **Page text**.

## Step 10. Connect the domain

1. In Vercel, **Project Settings → Domains → Add** `zauqetaqreeb.com` and `www.zauqetaqreeb.com`.
2. Vercel shows the DNS records to add (an A record for the bare domain, a CNAME for `www`). Add them at the DNS provider. HTTPS is issued automatically.
3. Make sure `PUBLIC_SITE_URL` is exactly `https://zauqetaqreeb.com`, then redeploy. The forms check that requests come from this address, and the sitemap, canonical links and email links use it.

## Step 11. Tell Google and Bing about the site

1. [Google Search Console](https://search.google.com/search-console): add the domain property. Choose the **HTML tag** method, paste the tag or its code into **Settings → Website → Google Search Console code**, save, then press Verify in Search Console. Submit `https://zauqetaqreeb.com/sitemap.xml` under **Sitemaps**.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): you can import from Search Console, or use the meta tag method with **Bing Webmaster Tools code**. Submit the same sitemap. Bing also feeds Copilot and ChatGPT search.
3. Create or claim the **Google Business Profile** for the business so it shows on Maps.
4. To check how a shared link looks, paste a package link such as `https://zauqetaqreeb.com/packages/classic` into the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and press **Scrape Again**. WhatsApp keeps old previews for a while, so a link shared before a change may show the old picture.

## Final checklist

- [ ] Home page, menu, packages and gallery load on a phone.
- [ ] A test quote from the home page quick quote and from the full quote form appears under **Requests**, and the alert email arrives.
- [ ] The thank-you page shows after each form.
- [ ] A photo uploads in **Gallery**.
- [ ] **Settings → Connected services** is all green.
- [ ] Each team member can sign in and sees only what their role allows.
- [ ] `https://zauqetaqreeb.com/sitemap.xml`, `/robots.txt` and `/llms.txt` open.
- [ ] Delete the test requests afterwards.

## If something goes wrong

- **The admin shows "The admin panel needs its database":** `MONGODB_URI`, `MONGODB_DB_NAME` or `SESSION_SECRET` is missing on Vercel, or you did not redeploy after adding them.
- **"bad auth" or "Authentication failed" in Vercel's logs:** the password in `MONGODB_URI` is wrong or has symbols that are not URL-encoded.
- **Timeouts connecting to the database:** Network Access in Atlas does not include `0.0.0.0/0`.
- **Forms say the request came from the wrong site:** `PUBLIC_SITE_URL` does not match the address in the browser (check `https://`, `www`, and no slash at the end).
- **No emails:** the Resend domain is not verified yet, or `EMAIL_FROM` is not on the verified domain. **Emails** in the admin shows each email and its error.
- **Uploads fail:** one of the three `CLOUDINARY_*` values is wrong or missing.
