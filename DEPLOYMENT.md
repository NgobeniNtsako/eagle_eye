# Eagle Eye Mining Projects: Deployment & Desktop Installer Guide

## Architecture
| Part | Tech | Location |
|---|---|---|
| Public website + web Editorial Desk | React (CRA) + Tailwind + Framer Motion + TipTap | `/frontend` |
| Backend API | Python FastAPI (secure REST API, JWT auth, rate limiting) | `/backend/server.py` |
| Database | MongoDB (full-text index across title/subtitle/body/author/tags) | `MONGO_URL` |
| Media storage | Cloudflare R2 (S3-compatible), streamed via `/api/media/file/...` | `R2_*` env |
| Desktop app | Electron + the same React desk (hash-routed, offline drafts) | `/desktop` |

The owner's laptop is never the server: the website and API run in the cloud, and the desktop app only talks to the API over HTTPS.

## Backend environment (`backend/.env`)
```
MONGO_URL, DB_NAME, CORS_ORIGINS
JWT_SECRET            # long random string
ADMIN_EMAIL, ADMIN_PASSWORD   # first-boot owner seed only (never overwrites an existing owner)
FRONTEND_URL          # public site URL, used in reset links and sitemap
R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
GMAIL_USER, GMAIL_APP_PASSWORD   # 16-character Google App Password (Google Account → Security → App passwords; 2-Step Verification required)
```

## Deploy
1. Use the Emergent **Deploy** button (or any host running FastAPI + MongoDB + static React build).
2. Point your domain at the deployment and set `FRONTEND_URL` to it.
3. Submit `https://YOUR-DOMAIN/api/sitemap.xml` to Google Search Console.

## Build the Windows installer (on a Windows PC)
Requirements: Node 18+, Yarn.
```
cd frontend && yarn install
cd ../desktop && yarn install
set API_URL=https://YOUR-LIVE-DOMAIN
yarn dist:win
```
The installer is written to `desktop/release/Eagle Eye Editorial Desk Setup 1.0.0.exe`.
No database credentials or API secrets are bundled; the app only knows the public API URL and signs in with the owner's password.

## Offline drafting & sync
- Every keystroke is autosaved to the device (localStorage inside the app).
- Offline: write and edit freely; "Commit & Publish" queues the article.
- Back online: the desk auto-syncs (or press **Sync now**). Each article carries a `client_id`, so retries update the same record and never create duplicates.

## Backups
- In the Desk: Settings → **Download backup** (full JSON of articles + media metadata).
- Server side: schedule `mongodump --uri "$MONGO_URL" --db "$DB_NAME" --out /backups/$(date +%F)`; R2 objects can be versioned or replicated in the Cloudflare dashboard.
