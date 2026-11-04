# Eagle Eye Mining Projects: PRD

## Original problem statement (summary)
Independent South African mining news publication with two connected apps: (1) a visually rich public news website with 10 uniquely designed categories, article pages, full archive search, About/team page, SEO and animations; (2) "Eagle Eye Editorial Desk", a private installable Electron desktop CMS for the owner (auth, dashboard, TipTap editor, COMMIT & PUBLISH workflow, content management with recycle bin, media library on cloud storage, offline drafting + sync). The website must stay live with the laptop off.

## User choices
- Platform stack (React + FastAPI + MongoDB) instead of Next/Node/Postgres; Electron-ready desk (user OK'd deviating from the recommended stack)
- Media storage: Cloudflare R2 (user keys, verified working)
- Password recovery email: Gmail SMTP app password (user keys)
- Newsletter: collect subscriber emails
- Owner login: ntsakongobeni399@gmail.com

## Architecture
- Backend `/app/backend/server.py`: public API (home, categories, articles, article+related+prev/next, search with Mongo text index + regex fallback, suggestions, newsletter, R2 media streaming, sitemap.xml), auth (JWT Bearer, bcrypt, lockout, rate limits, reset tokens, token_version invalidation), admin API (idempotent upsert by client_id, publish/unpublish/archive/soft-delete/restore/purge, revisions, publish history, stats, export backup, media upload/list/delete to R2, subscribers). nh3 HTML sanitising.
- Frontend `/app/frontend/src`: `pages/` (Home, CategoryPage, ArticlePage, SearchPage, About), `components/categories/CategoryLayouts.jsx` (10 distinct layouts), `desk/` (Editor, CommitDialog, offline.js sync, Articles, Media, Dashboard, Misc).
- Desktop `/app/desktop`: Electron main/preload, electron-builder NSIS config, `scripts/build-renderer.js`. Guide: `/app/DEPLOYMENT.md`.

## Implemented (Nov 2026)
- Full public site, 10 category identities, article pages w/ JSON-LD NewsArticle, OG/meta/canonical, sitemap, robots.txt, logo loader, reduced-motion support
- Editorial Desk with all CMS features, offline queue + auto-sync without duplicates
- 30 placeholder articles (flagged "Sample")
- Tested: iteration_1 backend 21/21, frontend ~95%; follow-up fixes applied (search AND semantics, JWT invalidation, sanitiser, suggestions dropdown, editor refresh after sync, scheduled copy)

## Known issues / backlog
- P0: Gmail SMTP login fails from this environment; stored GMAIL_APP_PASSWORD looks like a normal password (needs 16-char Google App Password). Reset links are logged to backend log meanwhile.
- P1: Windows installer must be built on a Windows machine (`yarn dist:win`), not inside this Linux preview
- P1: Server-side rendering/prerender for crawlers (CRA is client-rendered; meta set at runtime)
- P2: Newsletter sending, real commodity price feed, image resizing/thumbnails, shadcn date pickers, split server.py into routers
