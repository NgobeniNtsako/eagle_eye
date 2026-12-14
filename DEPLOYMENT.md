# Eagle Mining Eye Projects: Deployment Guide

## Architecture
| Part | Tech | Location |
|---|---|---|
| Public website + web Editorial Desk | React (CRA) + Tailwind + Framer Motion + TipTap | `/frontend` |
| Backend API | Python FastAPI (secure REST API, JWT auth, rate limiting) | `/backend/server.py` |
| Database | MongoDB (full-text index across title/subtitle/body/author/tags) | `MONGO_URL` |
| Media storage | Cloudflare R2 (S3-compatible), streamed via `/api/media/file/...` | `R2_*` env |
| Desktop app | Electron + the same React desk (hash-routed, offline drafts); browser-installable as an app too | `/desktop`, `frontend/public/desk.webmanifest` |

Nobody's laptop is the server: the website and API run in the cloud, and the desk (in a browser, installed app or desktop app) talks to it over HTTPS.

## How it runs
| Piece | Where | Runs 24/7? |
|---|---|---|
| Public website + API + server-rendered SEO pages | **Render free plan** (one Docker container built from `Dockerfile`), Frankfurt region | Yes, with the free UptimeRobot check from step B6 (otherwise it sleeps after 15 minutes without visitors). Restarts itself if it crashes and redeploys on every `git push` |
| Database | **MongoDB Atlas**, AWS Frankfurt (same region as the server, so pages stay fast) | Yes |
| Photos, videos, documents | **Cloudflare R2** bucket | Yes |
| Editorial Desk on laptops | Installed from Edge or Chrome as an app (Part C) | Talks to the live site over HTTPS |

**Cost: R0 per month.** Render free plan, Atlas free tier, Cloudflare R2 free up to 10 GB of media, UptimeRobot free. The only cost is the domain (about R100-R200 per year).
Some of these services may ask for a bank card to confirm your identity even on the free plan (Cloudflare does for R2); nothing is charged while you stay within the free limits.

**Free-plan limits to know:** the server is small (0.1 CPU, 512 MB memory), which is fine for a news site of this size. Render gives 750 free hours a month, enough for one service running all month, so don't create a second free service. If the site ever outgrows this, switch the service to the paid Starter plan in Render with one click; nothing else changes.

**Why not Netlify or Vercel?** Netlify can only host the website files; it can't run the Python backend (logins, publishing, database, SEO pages). Vercel's free plan is for non-commercial use only, limits uploads to 4.5 MB (photos and videos would fail) and can't run background jobs, so the backend would need a rewrite and would still break its terms.

---

## Part A: one-time setup (about 1 hour)

### A1. Domain
Buy the domain (e.g. `eagleminingeye.co.za`) from any registrar (domains.co.za, Afrihost, Xneelo...). You'll add DNS records in step B4.

### A2. Production database (MongoDB Atlas)
1. In [Atlas](https://cloud.mongodb.com) create a **new project** "Eagle Mining Eye - Production" (keeps the live data apart from `eagle_eye_dev`).
2. **Create cluster** → Free (M0) → provider **AWS**, region **Frankfurt (eu-central-1)**.
3. **Database Access** → Add user → choose *Autogenerate password* → copy the username and password somewhere safe.
4. **Network Access** → add the server's IP addresses (step B3 shows where to find them). Until then you can add `0.0.0.0/0` (anywhere) and replace it later.
5. **Connect → Drivers** → copy the connection string and put the password in it. This is `MONGO_URL`.

The free tier has no automatic backups: download a backup from the desk (Settings → Download backup) weekly, or upgrade the cluster later.

### A3. Media storage (Cloudflare R2)
1. Sign in to [Cloudflare](https://dash.cloudflare.com) → **R2 Object Storage** → *Create bucket* `eagle-mining-eye-media`.
2. R2 → **Manage API tokens** → *Create API token* → permission **Object Read & Write**, limited to that bucket.
3. Copy the **Access Key ID**, **Secret Access Key** and your **Account ID** (shown on the R2 overview page).

### A4. Email for password resets (Gmail)
On the Gmail account `eagleeyeprojects1@gmail.com`: Google Account → Security → turn on **2-Step Verification** → search **App passwords** → create one called "Eagle Mining Eye". Copy the 16-character password.

### A5. Put the code on GitHub
In the project folder (`eagle_eye/eagle_eye`):
```
git add -A
git commit -m "Production deployment setup"
git push
```
`backend/.env` is ignored by Git, so your local passwords are never uploaded.

---

## Part B: deploy the website (about 20 minutes)

### B1. Create the service on Render
1. Sign up at [render.com](https://render.com) with your GitHub account.
2. **New → Blueprint** → choose the `eagle_eye` repository. Render reads `render.yaml` and creates the service `eagle-mining-eye` (Docker, Frankfurt, **Free** plan).
3. Fill in the values it asks for:

| Setting | Value |
|---|---|
| `FRONTEND_URL` | `https://your-domain.co.za` (no slash at the end) |
| `CORS_ORIGINS` | the same address |
| `MONGO_URL` | from A2 |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | the owner's sign-in for the Editorial Desk (used only to create the first account; use a strong password) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | from A3 |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | `eagleeyeprojects1@gmail.com` and the app password from A4 |

`JWT_SECRET` is generated automatically and `DB_NAME` is preset. Click **Apply**.

### B2. Wait for the first build (5-10 minutes)
Open the service → **Logs**. When it shows `Application startup complete`, open the temporary address Render gives you (`https://eagle-mining-eye.onrender.com/api/health`): it should say `{"status":"ok"}`.
The live database starts empty: no sample stories are created in production. The team profiles (Lucky and Nonhlanhla) and the owner account are created automatically.

### B3. Lock the database to the server
Render service → **Connect → Outbound** → copy the IP ranges → Atlas **Network Access** → add each one → delete `0.0.0.0/0` if you added it.

### B4. Connect your domain
Render service → **Settings → Custom Domains** → add `your-domain.co.za` and `www.your-domain.co.za`. Render shows the DNS records to create (a CNAME for `www` and an A record for the bare domain). Add them at your registrar. When they're verified, Render issues the HTTPS certificate automatically (minutes to a few hours).

### B5. First sign-in
Open `https://your-domain.co.za/desk/login`, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, change the password under **Settings**, then add each team member under **Team → Desk logins**.

### B6. Keep it awake 24/7 (required on the free plan)
1. Sign up free at [UptimeRobot](https://uptimerobot.com).
2. **New monitor** → type **HTTP(s)** → URL `https://your-domain.co.za/api/health` (or the `onrender.com` address until the domain works) → monitoring interval **5 minutes** → add your email for alerts → **Create**.

The check visits the site every 5 minutes, so Render never puts it to sleep and readers never wait for it to wake up. You also get an email if the site goes down.

Then do the **Getting found on Google and AI platforms** checklist below.

### Updating the website later
Make changes → `git push`. Render rebuilds and switches over with no downtime. If a deploy breaks something, Render → **Events** → *Rollback* to the previous version.

---

## Part C: the Editorial Desk on laptops

### Install the desk from the browser
Works on any Windows or Mac laptop, updates itself whenever the website is updated, and is never blocked by Windows Smart App Control.

- **Microsoft Edge:** open `https://your-domain.co.za/desk` → **⋯ menu → Apps → Install this site as an app** (or the install icon in the address bar).
- **Google Chrome:** open the same address → install icon at the right of the address bar (or **⋮ → Cast, save and share → Install page as app**).
- **Mac Safari (macOS Sonoma or later):** **File → Add to Dock**.

It gets its own window, Start-menu/Dock icon and desktop shortcut, and opens straight into the desk. After it has been opened once online, it also opens without internet; drafts written offline are kept on the laptop and sync when the connection returns.
Each person signs in with their own login (created on the Team page).

### Optional: the desktop installer (.exe for Windows, .dmg for Mac)
Not needed if everyone installs from the browser. The installers are built by GitHub on its own Windows and Mac machines (Windows Smart App Control blocks building them on a laptop where it is switched on).

1. GitHub repository → **Settings → Secrets and variables → Actions → Variables → New repository variable**: name `SITE_URL`, value `https://your-domain.co.za`.
2. **Actions → Desktop app installers → Run workflow**. After about 10 minutes, open the finished run and download **editorial-desk-windows-latest** (contains the `.exe`) and **editorial-desk-macos-latest** (contains the `.dmg`).
   To publish a download page you can send to the team instead, create a tag: `git tag desk-v1.0.0` then `git push --tags`. The installers appear under **Releases**.
3. Installing: the installers are not code-signed, so
   - Windows shows *"Windows protected your PC"* → **More info → Run anyway**.
   - On a PC with **Smart App Control** switched on (Windows Security → App & browser control), Windows blocks unsigned apps with no way to override. Install from the browser on those laptops instead.
   - Mac: double-click the .dmg, drag the app to Applications; the first time, **System Settings → Privacy & Security → Open Anyway**.
4. Updating: change `"version"` in `desktop/package.json` (e.g. `1.0.1`), push, run the workflow again, and reinstall. (The browser-installed desk updates by itself.)
GitHub Actions is free for this (well within the free monthly minutes).

No passwords or database details are inside the installer; it only knows the website address and each person signs in with their own account.

---

## Environment variables (reference)
```
FRONTEND_URL          # public site address, e.g. https://your-domain.co.za (canonical URLs, sitemaps, reset links)
CORS_ORIGINS          # same address; the desktop app is always allowed
MONGO_URL, DB_NAME
JWT_SECRET            # long random string
ADMIN_EMAIL, ADMIN_PASSWORD   # first-boot owner account only (never overwrites an existing owner)
R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
GMAIL_USER, GMAIL_APP_PASSWORD
# optional
GOOGLE_SITE_VERIFICATION, BING_SITE_VERIFICATION   # only for the HTML-tag verification method
INDEXNOW_KEY          # otherwise derived from JWT_SECRET
GA_MEASUREMENT_ID     # Google Analytics 4 ID (G-XXXXXXXXXX); counts visitors on public pages, never on /desk
SEED_SAMPLE_ARTICLES=true   # development only: fills an empty database with placeholder stories
FRONTEND_BUILD_DIR    # set automatically in the Docker image
```

## Getting found on Google and AI platforms (launch checklist)
Everything below is already built into the site; these are the one-time account steps after the domain is live.

| Step | Where | What to do |
|---|---|---|
| 1 | [Google Search Console](https://search.google.com/search-console) | Add the domain (DNS verification is easiest), then **Sitemaps → submit** `https://YOUR-DOMAIN/sitemap.xml` and `https://YOUR-DOMAIN/news-sitemap.xml`. Use **URL Inspection → Request indexing** on the homepage. |
| 2 | [Bing Webmaster Tools](https://www.bing.com/webmasters) | Choose **Import from Google Search Console** (one click). Bing powers ChatGPT search, Microsoft Copilot and DuckDuckGo. New articles are also pushed to Bing automatically via IndexNow. |
| 3 | [Google Publisher Center](https://publishercenter.google.com) | Add the publication so stories can appear in Google News. |
| 4 | Social profiles | Put `https://YOUR-DOMAIN` in the bio/website field of Instagram, TikTok and Facebook. The site already links back to them (Organization `sameAs`), which helps Google and AI assistants recognise the brand. |
| 5 | Google Business Profile (optional) | Lets "Eagle Mining Eye Projects" show on Google Maps/Search with contact details. |
| 6 | [Google Analytics](https://analytics.google.com) | Create a GA4 property and a **Web** data stream for `https://www.YOUR-DOMAIN`, copy the Measurement ID (`G-...`) and add it on Render as `GA_MEASUREMENT_ID`. Visitors then appear under **Reports → Realtime**. |
| 7 | Check | [Rich Results Test](https://search.google.com/test/rich-results) on an article URL should show **Article** and **Breadcrumb**; paste an article link in WhatsApp to see the preview card. |

### What the site provides automatically
| URL | Purpose |
|---|---|
| Every public page | Server-rendered title, description, canonical URL, Open Graph/Twitter preview tags, JSON-LD (NewsMediaOrganization, WebSite, NewsArticle, BreadcrumbList, CollectionPage, AboutPage/Person) and the full readable text |
| `/robots.txt` | Allows all search engines and AI crawlers; blocks `/desk` and private API routes; lists the sitemaps |
| `/sitemap.xml` | Index of `/sitemap-pages.xml`, `/sitemap-articles.xml` (with images) and `/news-sitemap.xml` (Google News, last 48 hours) |
| `/feed.xml` | RSS feed with full article text (`/feed.xml?category=mines` for one section) |
| `/llms.txt`, `/llms-full.txt` | Plain-language guide to the site and recent articles for AI assistants |
| IndexNow | On publish, edit, unpublish or delete, Bing/Yandex/Seznam/Naver are told within seconds (live https site only) |
| `noindex` | Search results, 404 pages and the Editorial Desk are kept out of search engines |

To keep AI *training* bots out while staying visible in AI *search* answers, add to `/robots.txt` (in `backend/seo.py`):
`User-agent: GPTBot`, `User-agent: CCBot`, `User-agent: Google-Extended` followed by `Disallow: /`. Leave OAI-SearchBot, ClaudeBot/Claude-SearchBot and PerplexityBot allowed.

### Writing for search (editors)
- **Headline:** clear and specific, under ~70 characters; put the key place/company/topic first.
- **SEO title / description** (Editor sidebar): optional overrides; description ~150 characters, written as a summary a reader would click.
- **Featured image:** always add alt text describing the photo; landscape images at least 1200px wide get the large preview in Google Discover.
- **Categories and tags:** tick every category that fits; use tags for names of mines, companies, towns and people.
- **Links:** link to earlier Eagle Mining Eye stories on the same topic; it helps readers and search engines.

## Offline drafting & sync
- Every keystroke is autosaved to the device (localStorage inside the app).
- Offline: write and edit freely; "Commit & Publish" queues the article.
- Back online: the desk auto-syncs (or press **Sync now**). Each article carries a `client_id`, so retries update the same record and never create duplicates.

## Backups
- In the Desk: Settings → **Download backup** (full JSON of articles + media metadata).
- Server side: schedule `mongodump --uri "$MONGO_URL" --db "$DB_NAME" --out /backups/$(date +%F)`; R2 objects can be versioned or replicated in the Cloudflare dashboard.
