"""Search-engine and AI discoverability.

* Serves the built React site and pre-renders every public page on the server (title, description, canonical,
  Open Graph / Twitter cards, JSON-LD structured data and the readable page text). Google, Bing, AI crawlers
  (ChatGPT, Claude, Perplexity...) and link-preview bots (WhatsApp, Facebook, X) that do not run JavaScript
  therefore see the full page. Browsers still get the normal React app, which takes over on load.
* sitemap.xml (index) -> sitemap-pages.xml, sitemap-articles.xml (with images), news-sitemap.xml (Google News, last 48h)
* robots.txt, RSS feed (feed.xml), llms.txt / llms-full.txt for AI assistants
* IndexNow: tells Bing (which powers ChatGPT search and Copilot), Yandex and others the moment an article changes.
"""
import asyncio
import hashlib
import html
import json
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from typing import Callable, Optional
from urllib.parse import quote
from xml.sax.saxutils import escape as xesc

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, Response

from categories import CATEGORIES, CATEGORY_BY_SLUG

logger = logging.getLogger("eagle-eye.seo")

# Slim Linux images have a minimal MIME table; make sure site files are served with the right types.
import mimetypes  # noqa: E402
for _ext, _type in ((".js", "text/javascript"), (".css", "text/css"), (".webmanifest", "application/manifest+json"),
                    (".webp", "image/webp"), (".svg", "image/svg+xml"), (".json", "application/json"), (".txt", "text/plain"),
                    (".ico", "image/x-icon")):
    mimetypes.add_type(_type, _ext)

SITE_NAME = "Eagle Mining Eye Projects"
SITE_TITLE = f"{SITE_NAME} | South African Mining News"
SITE_DESC = ("Eagle Mining Eye Projects is an independent South African digital news platform covering the mining industry "
             "and the people, businesses and communities connected to it.")
HOME_DESC = ("Independent South African mining news: investigations, mines, communities, mineworkers, illegal mining, "
             "government regulation, business and the environment.")
LANG, LOCALE = "en-ZA", "en_ZA"
EMAIL, PHONE = "eagleeyeprojects1@gmail.com", "+27630445099"
SOCIALS = [
    "https://www.instagram.com/eagleminingeyeprojects",
    "https://www.tiktok.com/@eagle.mining.eye",
    "https://www.facebook.com/share/14xMRaPjySR/",
    "https://wa.me/27630445099",
]
ROBOTS_INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
ROBOTS_NOINDEX = "noindex, follow"
LOGO_PATH, SHARE_PATH = "/eagle-eye-share.png", "/share-default.png"
NEWS_WINDOW = timedelta(hours=48)  # Google News sitemaps may only list articles from the last two days

ART_PROJ = {"_id": 0, "content_html": 0, "content_text": 0, "client_id": 0}


def esc(s) -> str:
    return html.escape(str(s or ""), quote=True)


def prune(v):
    """Drop empty values so structured data never contains nulls or empty fields."""
    if isinstance(v, dict):
        return {k: prune(x) for k, x in v.items() if x not in (None, "", [], {})}
    if isinstance(v, list):
        return [prune(x) for x in v if x not in (None, "", [], {})]
    return v


def ld_json(data) -> str:
    return json.dumps(prune(data), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def parse_iso(s: str) -> datetime:
    d = datetime.fromisoformat(s)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def fmt_date(s: str) -> str:
    try:
        return parse_iso(s).strftime("%d %B %Y").lstrip("0")
    except Exception:
        return ""


def trim(s: str, n: int) -> str:
    s = re.sub(r"\s+", " ", s or "").strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


class Seo:
    def __init__(self, db, public_filter: Callable[..., dict]):
        self.db = db
        self.public_filter = public_filter
        self.base = os.environ["FRONTEND_URL"].rstrip("/")
        self.api_base = os.environ.get("PUBLIC_API_URL", self.base).rstrip("/")  # where /api/media/... images are served
        secret = os.environ.get("INDEXNOW_KEY") or hashlib.sha256(("indexnow:" + os.environ["JWT_SECRET"]).encode()).hexdigest()[:32]
        self.indexnow_key = re.sub(r"[^a-zA-Z0-9-]", "", secret)[:64]
        self.verify = {"google-site-verification": os.environ.get("GOOGLE_SITE_VERIFICATION", ""),
                       "msvalidate.01": os.environ.get("BING_SITE_VERIFICATION", "")}
        # Google Analytics 4: set GA_MEASUREMENT_ID (e.g. G-ABC123XYZ9) to start counting visitors. Never on desk pages.
        ga = os.environ.get("GA_MEASUREMENT_ID", "").strip().upper()
        self.ga_id = ga if re.fullmatch(r"G-[A-Z0-9]{4,20}", ga) else ""
        if ga and not self.ga_id:
            logger.warning("GA_MEASUREMENT_ID %r is not a GA4 measurement ID (G-XXXXXXXXXX); analytics disabled", ga)
        default_build = Path(__file__).parent.parent / "frontend" / "build"
        self.build = Path(os.environ.get("FRONTEND_BUILD_DIR", default_build)).resolve()
        self._tpl: Optional[str] = None

    # ---------- urls ----------
    def url(self, path: str = "/") -> str:
        return self.base + path

    def media(self, u: str) -> str:
        if not u:
            return self.url(SHARE_PATH)
        return self.api_base + u if u.startswith("/api/") else u

    def article_url(self, a: dict) -> str:
        return self.url(f"/news/{a['slug']}")

    def absolutize(self, h: str) -> str:
        return (h or "").replace('src="/api/', f'src="{self.api_base}/api/').replace('href="/', f'href="{self.base}/')

    @property
    def live(self) -> bool:
        return self.base.startswith("https://") and "localhost" not in self.base

    # ---------- structured data ----------
    def org_ld(self) -> dict:
        return {
            "@type": "NewsMediaOrganization", "@id": self.url("/#organization"), "name": SITE_NAME, "alternateName": "Eagle Mining Eye",
            "url": self.url("/"), "logo": {"@type": "ImageObject", "url": self.url(LOGO_PATH), "width": 1506, "height": 1045},
            "image": self.url(SHARE_PATH), "description": SITE_DESC, "email": EMAIL, "telephone": PHONE, "sameAs": SOCIALS,
            "address": {"@type": "PostalAddress", "addressLocality": "Johannesburg", "addressRegion": "Gauteng", "addressCountry": "ZA"},
            "areaServed": {"@type": "Country", "name": "South Africa"}, "inLanguage": LANG,
            "knowsAbout": ["Mining in South Africa", "Illegal mining", "Mineworkers", "Mining regulation", "Mining communities",
                           "Mine rehabilitation", "Gold mining", "Platinum mining", "Coal mining"],
            "contactPoint": {"@type": "ContactPoint", "contactType": "newsroom", "email": EMAIL, "telephone": PHONE,
                             "areaServed": "ZA", "availableLanguage": ["English"]},
            "publishingPrinciples": self.url("/about"),
        }

    def site_ld(self) -> dict:
        return {"@context": "https://schema.org", "@graph": [self.org_ld(), {
            "@type": "WebSite", "@id": self.url("/#website"), "url": self.url("/"), "name": SITE_NAME, "description": SITE_DESC,
            "inLanguage": LANG, "publisher": {"@id": self.url("/#organization")},
            "potentialAction": {"@type": "SearchAction", "target": {"@type": "EntryPoint", "urlTemplate": self.url("/search?q={search_term_string}")},
                                "query-input": "required name=search_term_string"},
        }]}

    @staticmethod
    def crumbs(items) -> dict:
        return {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(items)]}

    # ---------- page template ----------
    def template(self) -> Optional[str]:
        if self._tpl is None:
            f = self.build / "index.html"
            if not f.is_file():
                return None
            t = f.read_text(encoding="utf-8")
            # Drop the generic tags; each page gets its own.
            t = re.sub(r'<meta\s+(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+)"[^>]*/?>', "", t)
            t = re.sub(r"<title>.*?</title>", "", t, flags=re.S)
            t = re.sub(r'<html lang="[^"]*"', f'<html lang="{LANG}"', t)
            self._tpl = t
        return self._tpl

    def page(self, *, title: str, description: str, path: str, body: str, robots: str = ROBOTS_INDEX, og_type: str = "website",
             image: str = "", image_alt: str = "", extra: str = "", ld: Optional[dict] = None, status: int = 200) -> Response:
        tpl = self.template()
        if tpl is None:
            raise HTTPException(404, "Not found")
        canonical = self.url(path)
        img = image or self.url(SHARE_PATH)
        head = [f"<title>{esc(title)}</title>", f'<meta name="description" content="{esc(description)}"/>',
                f'<meta name="robots" content="{robots}"/>', f'<link rel="canonical" href="{esc(canonical)}"/>',
                f'<meta property="og:site_name" content="{SITE_NAME}"/>', f'<meta property="og:locale" content="{LOCALE}"/>',
                f'<meta property="og:type" content="{og_type}"/>', f'<meta property="og:title" content="{esc(title)}"/>',
                f'<meta property="og:description" content="{esc(description)}"/>', f'<meta property="og:url" content="{esc(canonical)}"/>',
                f'<meta property="og:image" content="{esc(img)}"/>', f'<meta property="og:image:alt" content="{esc(image_alt or title)}"/>',
                '<meta name="twitter:card" content="summary_large_image"/>', f'<meta name="twitter:title" content="{esc(title)}"/>',
                f'<meta name="twitter:description" content="{esc(description)}"/>', f'<meta name="twitter:image" content="{esc(img)}"/>',
                f'<script type="application/ld+json" id="ee-ld-site">{ld_json(self.site_ld())}</script>']
        if not image:
            head += ['<meta property="og:image:width" content="1200"/>', '<meta property="og:image:height" content="630"/>']
        head += [f'<meta name="{k}" content="{esc(v)}"/>' for k, v in self.verify.items() if v]
        if ld:
            head.append(f'<script type="application/ld+json" id="ee-jsonld">{ld_json(ld)}</script>')
        if self.ga_id and not path.startswith("/desk"):
            head.append(self.analytics_tag())
        out = tpl.replace("</head>", "".join(head) + extra + "</head>", 1)
        if path.startswith("/desk"):
            out = out.replace('href="/manifest.webmanifest"', 'href="/desk.webmanifest"')
        out = out.replace('<div id="root"></div>', f'<div id="root">{self.shell(body)}</div>', 1)
        cache = "no-store" if robots.startswith("noindex, nofollow") else "public, max-age=60"
        return HTMLResponse(out, status_code=status, headers={"Cache-Control": cache})

    def analytics_tag(self) -> str:
        """Google Analytics 4. Page changes inside the app are counted by GA's built-in history tracking
        (Enhanced measurement, on by default). Visits to the private desk are never counted."""
        gid = self.ga_id
        return (f'<script async src="https://www.googletagmanager.com/gtag/js?id={gid}"></script>'
                "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
                "if(location.pathname.indexOf('/desk')===0){window['ga-disable-" + gid + "']=true;}"
                "gtag('js',new Date());"
                f"gtag('config','{gid}');</script>")

    def shell(self, body: str) -> str:
        """Plain, readable markup shown to crawlers (and for a split second before React loads)."""
        nav = "".join(f'<a href="/category/{c["slug"]}">{esc(c["short"])}</a> ' for c in CATEGORIES)
        social = " · ".join(f'<a href="{u}" rel="me noopener">{n}</a>' for n, u in zip(("Instagram", "TikTok", "Facebook", "WhatsApp"), SOCIALS))
        return (
            '<style>.ee-ssr{max-width:860px;margin:0 auto;padding:24px 20px;font-family:Georgia,serif;color:#23262b;line-height:1.7}'
            '.ee-ssr a{color:#8a5d00}.ee-ssr nav a{margin-right:10px;font-family:sans-serif;font-size:14px}'
            '.ee-ssr img,.ee-ssr iframe{max-width:100%;height:auto}.ee-ssr li{margin:.6em 0}</style>'
            f'<div class="ee-ssr"><header><a href="/"><strong>{SITE_NAME}</strong></a><nav aria-label="Sections">'
            f'<a href="/">Home</a> {nav}<a href="/about">About</a> <a href="/search">Search</a></nav></header>'
            f'<main>{body}</main>'
            f'<footer><p>{SITE_NAME} · Johannesburg, South Africa · <a href="tel:{PHONE}">063 044 5099</a> · '
            f'<a href="mailto:{EMAIL}">{EMAIL}</a></p><p>Follow us: {social}</p></footer></div>'
        )

    def card_list(self, items) -> str:
        if not items:
            return "<p>No stories yet.</p>"
        li = "".join(
            f'<li><a href="/news/{esc(a["slug"])}"><strong>{esc(a["title"])}</strong></a><br>{esc(a.get("subtitle"))}'
            f' <small>({esc(a.get("author_name"))}, <time datetime="{esc(a.get("published_at"))}">{fmt_date(a.get("published_at", ""))}</time>)</small></li>'
            for a in items)
        return f"<ul>{li}</ul>"

    async def cards(self, extra=None, limit=30):
        return await self.db.articles.find(self.public_filter(extra), ART_PROJ).sort("published_at", -1).limit(limit).to_list(limit)

    # ---------- pages ----------
    async def home(self):
        items = await self.cards(limit=40)
        sections = "".join(f'<li><a href="/category/{c["slug"]}">{esc(c["name"])}</a>: {esc(c["tagline"])}</li>' for c in CATEGORIES)
        body = (f"<h1>{SITE_NAME}: South African mining news</h1><p>{esc(SITE_DESC)}</p>"
                f"<h2>Latest stories</h2>{self.card_list(items)}<h2>Sections</h2><ul>{sections}</ul>")
        ld = {"@context": "https://schema.org", "@type": "CollectionPage", "@id": self.url("/"), "url": self.url("/"), "name": SITE_TITLE,
              "description": HOME_DESC, "isPartOf": {"@id": self.url("/#website")}, "inLanguage": LANG,
              "mainEntity": {"@type": "ItemList", "itemListElement": [
                  {"@type": "ListItem", "position": i + 1, "url": self.article_url(a), "name": a["title"]} for i, a in enumerate(items[:20])]}}
        return self.page(title=SITE_TITLE, description=HOME_DESC, path="/", body=body, ld=ld)

    async def category(self, slug: str):
        c = CATEGORY_BY_SLUG.get(slug)
        if not c:
            return await self.not_found(f"/category/{slug}")
        items = await self.cards({"categories": slug}, limit=50)
        path = f"/category/{slug}"
        desc = f"{c['tagline']} {c['name']} coverage from {SITE_NAME}, independent South African mining journalism."
        body = f"<h1>{esc(c['name'])}</h1><p>{esc(c['tagline'])}</p>{self.card_list(items)}"
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "CollectionPage", "@id": self.url(path), "url": self.url(path), "name": f"{c['name']} | {SITE_NAME}", "description": desc,
             "isPartOf": {"@id": self.url("/#website")}, "inLanguage": LANG,
             "mainEntity": {"@type": "ItemList", "itemListElement": [
                 {"@type": "ListItem", "position": i + 1, "url": self.article_url(a), "name": a["title"]} for i, a in enumerate(items[:30])]}},
            self.crumbs([("Home", self.url("/")), (c["name"], self.url(path))])]}
        return self.page(title=f"{c['name']} | {SITE_NAME}", description=trim(desc, 160), path=path, body=body, ld=ld)

    async def article(self, slug: str):
        a = await self.db.articles.find_one(self.public_filter({"slug": slug}), {"_id": 0, "client_id": 0})
        if not a:
            return await self.not_found(f"/news/{slug}")
        cats = a.get("categories") or [a.get("category")]
        main = CATEGORY_BY_SLUG.get(cats[0], {"slug": cats[0], "name": a.get("category_name", "")})
        path, url = f"/news/{slug}", self.article_url(a)
        title = trim(a.get("seo_title") or a["title"], 300)
        desc = trim(a.get("seo_description") or a.get("subtitle") or a.get("content_text", ""), 160)
        img = self.media(a.get("featured_image"))
        related = await self.cards({"categories": {"$in": cats}, "id": {"$ne": a["id"]}}, limit=4)
        section_names = [CATEGORY_BY_SLUG[c]["name"] for c in cats if c in CATEGORY_BY_SLUG]
        tags = a.get("tags") or []
        cat_links = ", ".join(f'<a href="/category/{c}">{esc(CATEGORY_BY_SLUG[c]["name"])}</a>' for c in cats if c in CATEGORY_BY_SLUG)
        tag_links = ", ".join(f'<a href="/search?q={quote(t)}">#{esc(t)}</a>' for t in tags)
        caption = f"<figcaption>{esc(a.get('featured_image_caption'))}</figcaption>" if a.get("featured_image_caption") else ""
        body = (
            f'<nav aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/category/{main["slug"]}">{esc(main["name"])}</a></nav>'
            f'<article><h1>{esc(a["title"])}</h1><p><strong>{esc(a.get("subtitle"))}</strong></p>'
            f'<p>By {esc(a.get("author_name"))} · <time datetime="{esc(a["published_at"])}">{fmt_date(a["published_at"])}</time>'
            f' · {a.get("reading_time", 1)} min read · Filed under {cat_links}</p>'
            f'<figure><img src="{esc(img)}" alt="{esc(a.get("featured_image_alt") or a["title"])}">{caption}</figure>'
            f'{self.absolutize(a.get("content_html", ""))}'
            + (f"<p>Tags: {tag_links}</p>" if tags else "")
            + "</article>"
            + (f"<h2>Related stories</h2>{self.card_list(related)}" if related else "")
        )
        author = {"@type": "Person", "name": a.get("author_name") or SITE_NAME, "url": self.url("/about")}
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "NewsArticle", "@id": url + "#article", "mainEntityOfPage": url, "url": url, "headline": trim(a["title"], 110),
             "alternativeHeadline": a.get("subtitle") or None, "description": desc, "image": [img],
             "datePublished": a["published_at"], "dateModified": a.get("updated_at") or a["published_at"],
             "author": [author], "publisher": {"@id": self.url("/#organization")}, "isPartOf": {"@id": self.url("/#website")},
             "articleSection": section_names, "keywords": tags, "inLanguage": LANG, "isAccessibleForFree": True,
             "wordCount": len((a.get("content_text") or "").split()), "timeRequired": f"PT{a.get('reading_time', 1)}M",
             "contentLocation": {"@type": "Place", "name": "South Africa"}},
            self.crumbs([("Home", self.url("/")), (main["name"], self.url(f"/category/{main['slug']}")), (a["title"], url)])]}
        extra = (f'<meta property="article:published_time" content="{esc(a["published_at"])}"/>'
                 f'<meta property="article:modified_time" content="{esc(a.get("updated_at") or a["published_at"])}"/>'
                 f'<meta property="article:author" content="{esc(a.get("author_name"))}"/>'
                 + "".join(f'<meta property="article:section" content="{esc(n)}"/>' for n in section_names[:1])
                 + "".join(f'<meta property="article:tag" content="{esc(t)}"/>' for t in tags))
        return self.page(title=f"{title} | {SITE_NAME}", description=desc, path=path, body=body, og_type="article",
                         image=img, image_alt=a.get("featured_image_alt") or a["title"], extra=extra, ld=ld)

    async def about(self):
        team = await self.db.team_members.find({}, {"_id": 0}).sort("order", 1).to_list(100)
        people = "".join(
            f"<li><strong>{esc(m['name'])}</strong>{', ' + esc(m['title']) if m.get('title') else ''}"
            + (f"<br>Education: {esc('; '.join(m['education']))}" if m.get("education") else "") + "</li>" for m in team)
        body = (f"<h1>About {SITE_NAME}</h1><p>{esc(SITE_DESC)}</p>"
                "<h2>Our focus</h2><p>The platform focuses on mining industry developments, investigative journalism, community stories, "
                "mineworker perspectives, business developments, environmental issues and government regulations.</p>"
                "<h2>Our objective</h2><p>To provide relevant, informative and independent coverage of the mining industry and the people "
                "whose lives are connected to it.</p>"
                + (f"<h2>Our team</h2><ul>{people}</ul>" if people else "")
                + f'<h2>Contact the newsroom</h2><p>Phone: <a href="tel:{PHONE}">063 044 5099</a> · Email: <a href="mailto:{EMAIL}">{EMAIL}</a>'
                  " · Johannesburg, South Africa. Have a tip, a document or a story from your community? Sources are protected.</p>")
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "AboutPage", "@id": self.url("/about"), "url": self.url("/about"), "name": f"About us | {SITE_NAME}",
             "description": SITE_DESC, "about": {"@id": self.url("/#organization")}, "inLanguage": LANG},
            *[{"@type": "Person", "name": m["name"], "jobTitle": m.get("title") or None, "image": self.media(m["photo"]) if m.get("photo") else None,
               "worksFor": {"@id": self.url("/#organization")}, "description": "; ".join(m.get("education") or []) or None,
               "email": m.get("email") or None}
              for m in team],
            self.crumbs([("Home", self.url("/")), ("About us", self.url("/about"))])]}
        return self.page(title=f"About us | {SITE_NAME}", description=SITE_DESC, path="/about", body=body, ld=ld)

    async def search(self):
        body = "<h1>Search the archive</h1><p>Search every story published by Eagle Mining Eye Projects.</p>"
        return self.page(title=f"Search the archive | {SITE_NAME}", description=f"Search every story ever published by {SITE_NAME}.",
                         path="/search", body=body, robots=ROBOTS_NOINDEX)

    def desk(self):
        return self.page(title=f"Editorial Desk | {SITE_NAME}", description="Private newsroom publishing desk.", path="/desk",
                         body="<p>Loading the Editorial Desk…</p>", robots="noindex, nofollow")

    async def not_found(self, path: str):
        body = '<h1>Page not found</h1><p>This story may have moved. <a href="/">Go to the homepage</a> or <a href="/search">search the archive</a>.</p>'
        return self.page(title=f"Page not found | {SITE_NAME}", description="This page could not be found.", path=path, body=body,
                         robots=ROBOTS_NOINDEX, status=404)

    # ---------- machine-readable files ----------
    def robots_txt(self) -> str:
        return (
            f"# {SITE_NAME}: independent South African mining journalism.\n"
            "# Search engines and AI assistants (Googlebot, Bingbot, OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, ...)\n"
            "# are welcome to crawl, index and cite our public articles. Please credit Eagle Mining Eye Projects and link back.\n"
            "User-agent: *\nAllow: /\nDisallow: /desk\nDisallow: /api/admin/\nDisallow: /api/auth/\n\n"
            f"Sitemap: {self.url('/sitemap.xml')}\nSitemap: {self.url('/news-sitemap.xml')}\n"
        )

    async def latest_update(self, extra=None) -> str:
        d = await self.db.articles.find_one(self.public_filter(extra), {"updated_at": 1}, sort=[("updated_at", -1)])
        return (d or {}).get("updated_at", datetime.now(timezone.utc).isoformat())

    async def sitemap_index(self) -> str:
        last = await self.latest_update()
        maps = "".join(f"<sitemap><loc>{self.url(p)}</loc><lastmod>{last}</lastmod></sitemap>"
                       for p in ("/sitemap-pages.xml", "/sitemap-articles.xml", "/news-sitemap.xml"))
        return f'<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{maps}</sitemapindex>'

    async def sitemap_pages(self) -> str:
        urls = [(self.url("/"), await self.latest_update(), "hourly", "1.0"), (self.url("/about"), None, "monthly", "0.5")]
        for c in CATEGORIES:
            urls.append((self.url(f"/category/{c['slug']}"), await self.latest_update({"categories": c["slug"]}), "daily", "0.8"))
        body = "".join(f"<url><loc>{xesc(u)}</loc>{f'<lastmod>{m}</lastmod>' if m else ''}<changefreq>{f}</changefreq><priority>{p}</priority></url>"
                       for u, m, f, p in urls)
        return f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'

    async def sitemap_articles(self) -> str:
        body = []
        async for a in self.db.articles.find(self.public_filter(), {"_id": 0, "slug": 1, "updated_at": 1, "featured_image": 1, "title": 1}).sort("published_at", -1).limit(45000):
            img = f"<image:image><image:loc>{xesc(self.media(a['featured_image']))}</image:loc></image:image>" if a.get("featured_image") else ""
            body.append(f"<url><loc>{xesc(self.article_url(a))}</loc><lastmod>{a['updated_at']}</lastmod>{img}</url>")
        return ('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' + "".join(body) + "</urlset>")

    async def news_sitemap(self) -> str:
        since = (datetime.now(timezone.utc) - NEWS_WINDOW).isoformat()
        body = []
        async for a in self.db.articles.find(self.public_filter({"published_at": {"$gte": since, "$lte": datetime.now(timezone.utc).isoformat()}}),
                                             {"_id": 0, "slug": 1, "title": 1, "published_at": 1, "tags": 1}).sort("published_at", -1).limit(1000):
            kw = f"<news:keywords>{xesc(', '.join(a.get('tags') or []))}</news:keywords>" if a.get("tags") else ""
            body.append(f"<url><loc>{xesc(self.article_url(a))}</loc><news:news><news:publication><news:name>{SITE_NAME}</news:name>"
                        f"<news:language>en</news:language></news:publication><news:publication_date>{a['published_at']}</news:publication_date>"
                        f"<news:title>{xesc(a['title'])}</news:title>{kw}</news:news></url>")
        return ('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' + "".join(body) + "</urlset>")

    async def rss(self, category: Optional[str] = None) -> str:
        c = CATEGORY_BY_SLUG.get(category or "")
        extra = {"categories": c["slug"]} if c else None
        items = await self.db.articles.find(self.public_filter(extra), {"_id": 0, "content_text": 0}).sort("published_at", -1).limit(50).to_list(50)
        title = f"{c['name']} | {SITE_NAME}" if c else SITE_NAME
        link = self.url(f"/category/{c['slug']}") if c else self.url("/")
        self_url = self.url("/feed.xml" + (f"?category={c['slug']}" if c else ""))
        out = []
        for a in items:
            cats = "".join(f"<category>{xesc(CATEGORY_BY_SLUG[s]['name'])}</category>" for s in (a.get("categories") or []) if s in CATEGORY_BY_SLUG)
            img = (f'<media:content url="{xesc(self.media(a["featured_image"]))}" medium="image"/>' if a.get("featured_image") else "")
            content = self.absolutize(a.get("content_html", "")).replace("]]>", "]]]]><![CDATA[>")
            out.append(
                f"<item><title>{xesc(a['title'])}</title><link>{xesc(self.article_url(a))}</link>"
                f"<guid isPermaLink=\"true\">{xesc(self.article_url(a))}</guid><pubDate>{format_datetime(parse_iso(a['published_at']))}</pubDate>"
                f"<dc:creator>{xesc(a.get('author_name', ''))}</dc:creator>{cats}<description>{xesc(a.get('subtitle', ''))}</description>"
                f"<content:encoded><![CDATA[{content}]]></content:encoded>{img}</item>")
        return ('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" '
                'xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" '
                'xmlns:media="http://search.yahoo.com/mrss/"><channel>'
                f"<title>{xesc(title)}</title><link>{link}</link><description>{xesc(SITE_DESC)}</description><language>en-za</language>"
                f'<atom:link href="{xesc(self_url)}" rel="self" type="application/rss+xml"/>'
                f"<image><url>{self.url(LOGO_PATH)}</url><title>{xesc(title)}</title><link>{link}</link></image>"
                + "".join(out) + "</channel></rss>")

    async def llms_txt(self, full: bool = False) -> str:
        n = 30 if full else 60
        proj = {"_id": 0, "content_html": 0} if full else ART_PROJ
        items = await self.db.articles.find(self.public_filter(), proj).sort("published_at", -1).limit(n).to_list(n)
        lines = [f"# {SITE_NAME}", "", f"> {SITE_DESC}", "",
                 "Based in Johannesburg, South Africa. We report on mining industry developments, investigations, mining communities, "
                 "mineworkers, illegal mining (zama zamas), government regulation, mining business and the environment.",
                 f"Contact: {EMAIL} · +27 63 044 5099. When citing our reporting, please credit \"{SITE_NAME}\" and link to the article.", "",
                 "## Sections", ""]
        lines += [f"- [{c['name']}]({self.url('/category/' + c['slug'])}): {c['tagline']}" for c in CATEGORIES]
        lines += ["", "## About", "", f"- [About us and our team]({self.url('/about')})",
                  f"- [RSS feed]({self.url('/feed.xml')})", f"- [Sitemap]({self.url('/sitemap.xml')})"]
        if not full:
            lines += [f"- [Full text of recent articles]({self.url('/llms-full.txt')})"]
        lines += ["", "## Latest articles" if not full else "## Recent articles (full text)", ""]
        for a in items:
            date = (a.get("published_at") or "")[:10]
            if full:
                lines += [f"### {a['title']}", "", f"URL: {self.article_url(a)}  ", f"Published: {date} · By {a.get('author_name', '')}", "",
                          a.get("subtitle", ""), "", a.get("content_text", ""), ""]
            else:
                lines.append(f"- [{a['title']}]({self.article_url(a)}): {a.get('subtitle', '')} ({date}, {a.get('author_name', '')})")
        return "\n".join(lines) + "\n"

    # ---------- IndexNow (Bing / ChatGPT search / Copilot, Yandex, Seznam, Naver) ----------
    def notify(self, *paths: str):
        """Fire-and-forget ping so changed URLs are re-crawled within minutes. Only runs on the live https site."""
        if not self.live or not paths:
            return
        urls = list(dict.fromkeys(self.url(p) for p in paths))
        asyncio.create_task(self._indexnow(urls))

    async def _indexnow(self, urls):
        host = re.sub(r"^https?://", "", self.base).split("/")[0]
        payload = {"host": host, "key": self.indexnow_key, "keyLocation": self.url(f"/{self.indexnow_key}.txt"), "urlList": urls}
        try:
            async with httpx.AsyncClient(timeout=10) as http:
                r = await http.post("https://api.indexnow.org/indexnow", json=payload)
            logger.info("IndexNow %s for %d url(s)", r.status_code, len(urls))
        except Exception as exc:
            logger.warning("IndexNow ping failed: %s", exc)

    def notify_article(self, a: dict):
        cats = a.get("categories") or [a.get("category")]
        self.notify(f"/news/{a['slug']}", "/", *[f"/category/{c}" for c in cats if c])

    # ---------- routes ----------
    def register(self, app: FastAPI):
        xml = lambda body: Response(body, media_type="application/xml", headers={"Cache-Control": "public, max-age=300"})  # noqa: E731
        txt = lambda body: PlainTextResponse(body, headers={"Cache-Control": "public, max-age=300"})  # noqa: E731

        @app.get("/robots.txt", include_in_schema=False)
        async def robots():
            return txt(self.robots_txt())

        def xml_route(fn):
            async def handler():
                return xml(await fn())
            return handler
        for path in ("/sitemap.xml", "/api/sitemap.xml"):
            app.add_api_route(path, xml_route(self.sitemap_index), include_in_schema=False)
        app.add_api_route("/sitemap-pages.xml", xml_route(self.sitemap_pages), include_in_schema=False)
        app.add_api_route("/sitemap-articles.xml", xml_route(self.sitemap_articles), include_in_schema=False)
        app.add_api_route("/news-sitemap.xml", xml_route(self.news_sitemap), include_in_schema=False)

        async def feed(category: Optional[str] = None):
            return Response(await self.rss(category), media_type="application/rss+xml; charset=utf-8", headers={"Cache-Control": "public, max-age=300"})
        for path in ("/feed.xml", "/api/feed.xml", "/rss.xml"):
            app.add_api_route(path, feed, include_in_schema=False)

        @app.get("/llms.txt", include_in_schema=False)
        async def llms():
            return txt(await self.llms_txt())

        @app.get("/llms-full.txt", include_in_schema=False)
        async def llms_full():
            return txt(await self.llms_txt(full=True))

        @app.get(f"/{self.indexnow_key}.txt", include_in_schema=False)
        async def indexnow_key():
            return txt(self.indexnow_key)

        if not (self.build / "index.html").is_file():
            logger.info("SEO: no frontend build at %s; serving SEO files only (sitemaps, feed, robots, llms.txt)", self.build)
            return

        @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
        async def site(path: str, request: Request):
            if path.startswith("api/"):
                raise HTTPException(404, "Not found")
            f = (self.build / path).resolve()
            if path and f.is_file() and self.build in f.parents:
                immutable = path.startswith("static/")
                return FileResponse(f, headers={"Cache-Control": "public, max-age=31536000, immutable" if immutable else "public, max-age=3600"})
            p = path.strip("/")
            parts = p.split("/")
            if p == "":
                return await self.home()
            if len(parts) == 2 and parts[0] == "category":
                return await self.category(parts[1])
            if len(parts) == 2 and parts[0] == "news":
                return await self.article(parts[1])
            if p == "about":
                return await self.about()
            if p == "search":
                return await self.search()
            if parts[0] == "desk":
                return self.desk()
            return await self.not_found("/" + p)
