from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import re
import math
import time
import uuid
import asyncio
import logging
import secrets
import smtplib
import html as htmlmod
from collections import defaultdict, deque
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from email.message import EmailMessage
from typing import Optional, List

import bcrypt
import boto3
import jwt
import nh3
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, UploadFile, File, Query, Response
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr
from pymongo import ASCENDING, DESCENDING, TEXT, IndexModel
from starlette.middleware.cors import CORSMiddleware

from categories import CATEGORIES, CATEGORY_SLUGS, CATEGORY_NAMES

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("eagle-eye")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
FRONTEND_URL = os.environ["FRONTEND_URL"].rstrip("/")
R2_BUCKET = os.environ["R2_BUCKET"]
s3 = boto3.client(
    "s3",
    endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
    aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
    aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
    region_name="auto",
)

INDEXES = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True)],
    "articles": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("slug", ASCENDING)], name="slug", unique=True),
        IndexModel([("client_id", ASCENDING)], name="client_id", sparse=True),
        IndexModel([("deleted", ASCENDING), ("status", ASCENDING), ("published_at", DESCENDING)], name="public_feed"),
        IndexModel([("category", ASCENDING), ("published_at", DESCENDING)], name="cat_feed"),
        IndexModel([("updated_at", DESCENDING)], name="updated"),
        IndexModel([("title", TEXT), ("subtitle", TEXT), ("content_text", TEXT), ("author_name", TEXT), ("tags", TEXT)],
                   name="fulltext", weights={"title": 10, "subtitle": 5, "tags": 5, "author_name": 4, "content_text": 1}),
    ],
    "revisions": [IndexModel([("article_id", ASCENDING), ("created_at", DESCENDING)], name="art_rev")],
    "publish_history": [IndexModel([("created_at", DESCENDING)], name="created")],
    "media": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("created_at", DESCENDING)], name="created")],
    "subscribers": [IndexModel([("email", ASCENDING)], name="email", unique=True)],
    "password_reset_tokens": [IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0)],
    "login_attempts": [IndexModel([("identifier", ASCENDING)], name="identifier")],
}


async def ensure_indexes():
    for col, models in INDEXES.items():
        for m in models:
            try:
                await db[col].create_indexes([m])
            except Exception as exc:
                logger.error("index %s.%s: %s", col, m.document["name"], exc)


app = FastAPI(title="Eagle Eye Mining Projects API")
api = APIRouter(prefix="/api")


def now_iso():
    return datetime.now(timezone.utc).isoformat()


# ---------- rate limiting ----------
_hits = defaultdict(deque)


def rate_limit(bucket: str, limit: int, window: int):
    def dep(request: Request):
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "x").split(",")[0].strip()
        key, t = f"{bucket}:{ip}", time.time()
        q = _hits[key]
        while q and q[0] < t - window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many requests. Please slow down.")
        q.append(t)
        return ip
    return dep


# ---------- auth ----------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode(), h.encode())


def create_token(user_id: str, email: str, tv: int = 0) -> str:
    payload = {"sub": user_id, "email": email, "type": "access", "tv": tv, "exp": datetime.now(timezone.utc) + timedelta(hours=12)}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


async def current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(auth[7:], JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user or user.get("token_version", 0) != payload.get("tv", 0):
        raise HTTPException(401, "User not found")
    return user


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str


class ChangePwIn(BaseModel):
    current_password: str
    new_password: str


def send_mail_sync(to: str, subject: str, html_body: str, text_body: str):
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Eagle Eye Mining Projects <{os.environ['GMAIL_USER']}>"
    msg["To"] = to
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as s:
        s.starttls()
        s.login(os.environ["GMAIL_USER"], os.environ["GMAIL_APP_PASSWORD"])
        s.send_message(msg)


async def send_reset_email(email: str, token: str, base: str):
    link = f"{base}/desk/reset?token={token}"
    html_body = (
        '<table width="100%" style="font-family:Arial,sans-serif;background:#F9F8F5;padding:24px"><tr><td>'
        '<h2 style="color:#121417">Eagle Eye Editorial Desk</h2>'
        "<p>A password reset was requested for your owner account. This link expires in 1 hour.</p>"
        f'<p><a href="{htmlmod.escape(link)}" style="background:#F2B705;color:#121417;padding:12px 20px;text-decoration:none;font-weight:bold">Reset password</a></p>'
        "<p style='color:#777;font-size:12px'>If you didn't request this, ignore this email. Eagle Eye Mining Projects.</p>"
        "</td></tr></table>"
    )
    try:
        await asyncio.to_thread(send_mail_sync, email, "Reset your Eagle Eye Editorial Desk password", html_body, f"Reset your password: {link}")
        logger.info("Password reset email sent to %s", email)
    except Exception as exc:
        logger.warning("Reset email failed (%s). Reset link: %s", exc, link)


@api.post("/auth/login")
async def login(body: LoginIn, ip: str = Depends(rate_limit("login", 10, 60))):
    email = body.email.lower()
    ident = f"{ip}:{email}"
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("locked_until", "") > now_iso():
        raise HTTPException(429, "Too many failed attempts. Try again in 15 minutes.")
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        count = (att or {}).get("count", 0) + 1
        upd = {"count": count}
        if count >= 5:
            upd["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": ident}, {"$set": upd}, upsert=True)
        raise HTTPException(401, "Invalid email or password")
    await db.login_attempts.delete_many({"identifier": ident})
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login": now_iso()}})
    return {"token": create_token(user["id"], email, user.get("token_version", 0)), "user": {"id": user["id"], "email": email, "name": user["name"], "role": user["role"]}}


@api.get("/auth/me")
async def me(user=Depends(current_user)):
    return user


@api.post("/auth/logout")
async def logout(user=Depends(current_user)):
    return {"ok": True}


def public_base(request: Request) -> str:
    origin = request.headers.get("origin", "")
    if origin.startswith("https://"):
        return origin.rstrip("/")
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
    return f"https://{host}" if host and not host.startswith(("localhost", "127.", "0.0.0.0")) else FRONTEND_URL


@api.post("/auth/forgot-password")
async def forgot(body: ForgotIn, request: Request, _=Depends(rate_limit("forgot", 3, 300))):
    user = await db.users.find_one({"email": body.email.lower()})
    if user:
        token = secrets.token_urlsafe(32)
        await db.password_reset_tokens.insert_one({
            "token": token, "user_id": user["id"], "used": False,
            "expires_at": datetime.now(timezone.utc) + timedelta(hours=1),
        })
        asyncio.create_task(send_reset_email(user["email"], token, public_base(request)))
    return {"ok": True, "message": "If that email belongs to the owner account, a reset link has been sent."}


@api.post("/auth/reset-password")
async def reset_password(body: ResetIn, _=Depends(rate_limit("reset", 10, 300))):
    if len(body.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")
    rec = await db.password_reset_tokens.find_one({"token": body.token, "used": False})
    if not rec or rec["expires_at"].replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(400, "Reset link is invalid or has expired")
    await db.users.update_one({"id": rec["user_id"]}, {"$set": {"password_hash": hash_password(body.password)}, "$inc": {"token_version": 1}})
    await db.password_reset_tokens.update_one({"token": body.token}, {"$set": {"used": True}})
    user = await db.users.find_one({"id": rec["user_id"]}, {"email": 1})
    await db.login_attempts.delete_many({"identifier": {"$regex": f":{re.escape(user['email'])}$"}})
    return {"ok": True}


@api.post("/auth/change-password")
async def change_password(body: ChangePwIn, user=Depends(current_user)):
    full = await db.users.find_one({"id": user["id"]})
    if not verify_password(body.current_password, full["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    if len(body.new_password) < 8:
        raise HTTPException(400, "New password must be at least 8 characters")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}, "$inc": {"token_version": 1}})
    fresh = await db.users.find_one({"id": user["id"]})
    return {"ok": True, "token": create_token(fresh["id"], fresh["email"], fresh.get("token_version", 0))}


# ---------- articles helpers ----------
TAG_RE = re.compile(r"<[^>]+>")
VIDEO_HOSTS = ("https://www.youtube-nocookie.com/", "https://www.youtube.com/", "https://player.vimeo.com/")
ALLOWED_TAGS = {"p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "img",
                "figure", "figcaption", "hr", "div", "iframe", "code", "pre", "span"}
ALLOWED_ATTRS = {"a": {"href", "target", "title"}, "img": {"src", "alt", "title", "width", "height"},
                 "div": {"data-youtube-video"}, "iframe": {"src", "width", "height", "allowfullscreen", "frameborder", "allow"}}


def _attr_filter(tag, attr, value):
    if tag == "iframe" and attr == "src" and not value.startswith(VIDEO_HOSTS):
        return None
    if tag == "img" and attr == "src" and not (value.startswith("https://") or value.startswith("/api/media/")):
        return None
    return value


def sanitize_html(h: str) -> str:
    return nh3.clean(h or "", tags=ALLOWED_TAGS, attributes=ALLOWED_ATTRS, url_schemes={"http", "https", "mailto", "tel"},
                     attribute_filter=_attr_filter, link_rel="noopener noreferrer")


def html_to_text(h: str) -> str:
    return re.sub(r"\s+", " ", htmlmod.unescape(TAG_RE.sub(" ", h or ""))).strip()


def slugify(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s[:80] or "untitled"


async def unique_slug(base: str, exclude_id: Optional[str] = None) -> str:
    slug, n = base, 2
    while await db.articles.find_one({"slug": slug, "id": {"$ne": exclude_id}}):
        slug, n = f"{base}-{n}", n + 1
    return slug


def public_filter(extra: Optional[dict] = None) -> dict:
    f = {"deleted": False, "status": {"$in": ["published", "scheduled"]}, "published_at": {"$lte": now_iso()}}
    if extra:
        f.update(extra)
    return f


CARD_PROJ = {"_id": 0, "content_html": 0, "content_text": 0, "client_id": 0}
FULL_PROJ = {"_id": 0, "content_text": 0, "client_id": 0}


async def find_cards(filt: dict, limit: int, skip: int = 0, sort=("published_at", -1)):
    return await db.articles.find(filt, CARD_PROJ).sort(*sort).skip(skip).limit(limit).to_list(limit)


class ArticleIn(BaseModel):
    id: Optional[str] = None
    client_id: Optional[str] = None
    action: str = "draft"
    title: str = ""
    subtitle: str = ""
    content_html: str = ""
    featured_image: str = ""
    featured_image_alt: str = ""
    featured_image_caption: str = ""
    category: str = "news"
    tags: List[str] = []
    author_name: str = "Lucky Mhlongo"
    seo_title: str = ""
    seo_description: str = ""
    published_at: Optional[str] = None
    featured: bool = False
    slug: Optional[str] = None


def validate_for_publish(a: dict) -> List[str]:
    errs = []
    if len(a.get("title", "").strip()) < 5:
        errs.append("Headline must be at least 5 characters")
    if len(a.get("content_text", "")) < 50:
        errs.append("Article body is too short (min 50 characters)")
    if a.get("category") not in CATEGORY_SLUGS:
        errs.append("Select a valid destination category")
    if not a.get("featured_image"):
        errs.append("A featured image is required")
    if not a.get("author_name", "").strip():
        errs.append("Author is required")
    return errs


# ---------- public endpoints ----------
@api.get("/")
async def root():
    return {"name": "Eagle Eye Mining Projects API", "status": "ok"}


@api.get("/categories")
async def categories():
    counts = {d["_id"]: d["n"] async for d in db.articles.aggregate([
        {"$match": public_filter()}, {"$group": {"_id": "$category", "n": {"$sum": 1}}}])}
    return [{**c, "count": counts.get(c["slug"], 0)} for c in CATEGORIES]


@api.get("/home")
async def home(response: Response):
    response.headers["Cache-Control"] = "public, max-age=30"
    latest = await find_cards(public_filter(), 14)
    featured = await find_cards(public_filter({"featured": True}), 6)
    sections = {}
    for c in CATEGORIES:
        sections[c["slug"]] = await find_cards(public_filter({"category": c["slug"]}), 5)
    return {"latest": latest, "featured": featured, "sections": sections}


@api.get("/articles")
async def list_articles(response: Response, category: Optional[str] = None, featured: Optional[bool] = None,
                        page: int = Query(1, ge=1), limit: int = Query(12, ge=1, le=50)):
    response.headers["Cache-Control"] = "public, max-age=30"
    f = public_filter()
    if category:
        f["category"] = category
    if featured is not None:
        f["featured"] = featured
    total = await db.articles.count_documents(f)
    items = await find_cards(f, limit, (page - 1) * limit)
    return {"items": items, "total": total, "page": page, "pages": max(1, math.ceil(total / limit))}


@api.get("/articles/{slug}")
async def get_article(slug: str, response: Response):
    a = await db.articles.find_one(public_filter({"slug": slug}), FULL_PROJ)
    if not a:
        raise HTTPException(404, "Article not found")
    response.headers["Cache-Control"] = "public, max-age=60"
    related = await find_cards(public_filter({"category": a["category"], "id": {"$ne": a["id"]}}), 3)
    prev = await db.articles.find(public_filter({"published_at": {"$lt": a["published_at"]}}), {"_id": 0, "slug": 1, "title": 1, "category": 1}).sort("published_at", -1).limit(1).to_list(1)
    nxt = await db.articles.find(public_filter({"published_at": {"$gt": a["published_at"], "$lte": now_iso()}}), {"_id": 0, "slug": 1, "title": 1, "category": 1}).sort("published_at", 1).limit(1).to_list(1)
    return {"article": a, "related": related, "prev": prev[0] if prev else None, "next": nxt[0] if nxt else None}


def build_search_filter(q, category, author, year, date_from, date_to, use_text=True):
    f = public_filter()
    if q and use_text:
        f["$text"] = {"$search": " ".join(f'"{w}"' for w in q.replace('"', " ").split())}
    elif q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        f["$or"] = [{"title": rx}, {"subtitle": rx}, {"content_text": rx}, {"author_name": rx}, {"tags": rx}]
    if category:
        f["category"] = category
    if author:
        f["author_name"] = {"$regex": f"^{re.escape(author)}$", "$options": "i"}
    rng = {"$lte": now_iso()}
    if year:
        rng["$gte"] = f"{year}-01-01"
        rng["$lt"] = f"{year + 1}-01-01"
    if date_from:
        rng["$gte"] = max(rng.get("$gte", ""), date_from)
    if date_to:
        rng["$lte"] = min(rng["$lte"], date_to + "T23:59:59")
    f["published_at"] = rng
    return f


@api.get("/search")
async def search(q: str = "", category: Optional[str] = None, author: Optional[str] = None, year: Optional[int] = None,
                 date_from: Optional[str] = None, date_to: Optional[str] = None, sort: str = "newest",
                 page: int = Query(1, ge=1), limit: int = Query(12, ge=1, le=50), _=Depends(rate_limit("search", 120, 60))):
    q = q.strip()[:120]
    proj = dict(CARD_PROJ)
    f = build_search_filter(q, category, author, year, date_from, date_to)
    total = await db.articles.count_documents(f)
    if q and total == 0:
        f = build_search_filter(q, category, author, year, date_from, date_to, use_text=False)
        total = await db.articles.count_documents(f)
    cur = db.articles.find(f, proj)
    if sort == "relevance" and "$text" in f:
        cur = db.articles.find(f, {**proj, "score": {"$meta": "textScore"}}).sort([("score", {"$meta": "textScore"})])
    else:
        cur = cur.sort("published_at", 1 if sort == "oldest" else -1)
    items = await cur.skip((page - 1) * limit).limit(limit).to_list(limit)
    years = sorted({int(d[:4]) for d in await db.articles.distinct("published_at", public_filter()) if d}, reverse=True)
    authors = sorted(await db.articles.distinct("author_name", public_filter()))
    return {"items": items, "total": total, "page": page, "pages": max(1, math.ceil(total / limit)), "years": years, "authors": authors}


@api.get("/search/suggest")
async def suggest(q: str = "", _=Depends(rate_limit("suggest", 240, 60))):
    q = q.strip()[:80]
    if len(q) < 2:
        return []
    rx = {"$regex": re.escape(q), "$options": "i"}
    f = public_filter({"$or": [{"title": rx}, {"tags": rx}, {"author_name": rx}]})
    return await db.articles.find(f, {"_id": 0, "slug": 1, "title": 1, "category": 1, "published_at": 1, "featured_image": 1}).sort("published_at", -1).limit(6).to_list(6)


class SubscribeIn(BaseModel):
    email: EmailStr
    name: str = ""


@api.post("/newsletter")
async def subscribe(body: SubscribeIn, _=Depends(rate_limit("newsletter", 5, 60))):
    await db.subscribers.update_one({"email": body.email.lower()},
                                    {"$setOnInsert": {"id": str(uuid.uuid4()), "email": body.email.lower(), "name": body.name[:80], "created_at": now_iso()}},
                                    upsert=True)
    return {"ok": True}


@api.get("/media/file/{key:path}")
async def media_file(key: str):
    try:
        obj = await asyncio.to_thread(s3.get_object, Bucket=R2_BUCKET, Key=key)
    except Exception:
        raise HTTPException(404, "File not found")
    return StreamingResponse(obj["Body"].iter_chunks(65536), media_type=obj.get("ContentType", "application/octet-stream"),
                             headers={"Cache-Control": "public, max-age=31536000, immutable", "Content-Length": str(obj["ContentLength"])})


@api.get("/sitemap.xml")
async def sitemap(request: Request):
    base = public_base(request)
    urls = [f"{base}/", f"{base}/about", f"{base}/search"] + [f"{base}/category/{c['slug']}" for c in CATEGORIES]
    body = "".join(f"<url><loc>{u}</loc><changefreq>daily</changefreq></url>" for u in urls)
    async for a in db.articles.find(public_filter(), {"_id": 0, "slug": 1, "updated_at": 1, "title": 1, "published_at": 1}):
        body += (f"<url><loc>{base}/news/{a['slug']}</loc><lastmod>{a['updated_at'][:10]}</lastmod>"
                 f"<news:news><news:publication><news:name>Eagle Eye Mining Projects</news:name><news:language>en</news:language></news:publication>"
                 f"<news:publication_date>{a['published_at']}</news:publication_date><news:title>{htmlmod.escape(a['title'])}</news:title></news:news></url>")
    xml = ('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
           'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' + body + "</urlset>")
    return Response(xml, media_type="application/xml")


# ---------- admin: articles ----------
admin = APIRouter(prefix="/api/admin", dependencies=[Depends(current_user)])

VIEWS = {
    "all": lambda: {"deleted": False},
    "published": lambda: {"deleted": False, "status": {"$in": ["published", "scheduled"]}, "published_at": {"$lte": now_iso()}},
    "drafts": lambda: {"deleted": False, "status": "draft"},
    "scheduled": lambda: {"deleted": False, "status": {"$in": ["published", "scheduled"]}, "published_at": {"$gt": now_iso()}},
    "archived": lambda: {"deleted": False, "status": "archived"},
    "deleted": lambda: {"deleted": True},
}


async def add_revision(a: dict, action: str):
    snap = {k: a.get(k) for k in ("title", "subtitle", "content_html", "category", "tags", "author_name", "featured_image", "status", "seo_title", "seo_description")}
    await db.revisions.insert_one({"id": str(uuid.uuid4()), "article_id": a["id"], "version": a.get("version", 1), "action": action, "snapshot": snap, "created_at": now_iso()})


async def log_history(a: dict, action: str):
    await db.publish_history.insert_one({"id": str(uuid.uuid4()), "article_id": a["id"], "title": a["title"], "action": action, "created_at": now_iso()})


async def get_admin_article(aid: str) -> dict:
    a = await db.articles.find_one({"id": aid}, {"_id": 0, "content_text": 0})
    if not a:
        raise HTTPException(404, "Article not found")
    return a


@admin.get("/articles")
async def admin_list(view: str = "all", q: str = "", category: Optional[str] = None, page: int = Query(1, ge=1), limit: int = Query(25, le=100)):
    f = VIEWS.get(view, VIEWS["all"])()
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        f["$or"] = [{"title": rx}, {"author_name": rx}, {"tags": rx}]
    if category:
        f["category"] = category
    total = await db.articles.count_documents(f)
    items = await db.articles.find(f, {"_id": 0, "content_html": 0, "content_text": 0}).sort("updated_at", -1).skip((page - 1) * limit).limit(limit).to_list(limit)
    counts = {k: await db.articles.count_documents(fn()) for k, fn in VIEWS.items()}
    return {"items": items, "total": total, "counts": counts}


@admin.get("/articles/{aid}")
async def admin_get(aid: str):
    return await get_admin_article(aid)


@admin.post("/articles/upsert")
async def admin_upsert(body: ArticleIn):
    """Idempotent create/update keyed by id or client_id; action=draft|publish."""
    existing = None
    if body.id:
        existing = await db.articles.find_one({"id": body.id}, {"_id": 0})
    if not existing and body.client_id:
        existing = await db.articles.find_one({"client_id": body.client_id}, {"_id": 0})
    if body.category not in CATEGORY_SLUGS:
        raise HTTPException(422, "Select a valid destination category")
    content = sanitize_html(body.content_html)
    text = html_to_text(content)
    data = {
        "title": body.title.strip()[:300], "subtitle": body.subtitle.strip()[:600], "content_html": content, "content_text": text,
        "featured_image": body.featured_image, "featured_image_alt": body.featured_image_alt or body.title,
        "featured_image_caption": body.featured_image_caption, "category": body.category,
        "tags": [t.strip()[:40] for t in body.tags if t.strip()][:20], "author_name": body.author_name.strip()[:120],
        "seo_title": body.seo_title[:120], "seo_description": body.seo_description[:300], "featured": body.featured,
        "reading_time": max(1, math.ceil(len(text.split()) / 220)), "updated_at": now_iso(),
    }
    if body.action == "publish":
        errs = validate_for_publish(data)
        if errs:
            raise HTTPException(422, "; ".join(errs))
    if existing:
        base = slugify(body.slug) if body.slug else (existing["slug"] if existing["status"] != "draft" else slugify(data["title"]))
        data["slug"] = await unique_slug(base, existing["id"])
        data["version"] = existing.get("version", 1) + 1
        aid = existing["id"]
        status = existing["status"]
        pub_at = existing.get("published_at")
    else:
        aid = str(uuid.uuid4())
        data.update({"id": aid, "client_id": body.client_id, "slug": await unique_slug(slugify(body.slug or data["title"])),
                     "version": 1, "created_at": now_iso(), "deleted": False, "deleted_at": None, "is_placeholder": False})
        status, pub_at = "draft", None
    if body.action == "publish":
        pub_at = body.published_at or pub_at or now_iso()
        status = "scheduled" if pub_at > now_iso() else "published"
    elif body.published_at and status != "draft":
        pub_at = body.published_at
    data.update({"status": status, "published_at": pub_at, "category_name": CATEGORY_NAMES[body.category]})
    if existing:
        await db.articles.update_one({"id": aid}, {"$set": data})
    else:
        await db.articles.insert_one(dict(data))
    a = await get_admin_article(aid)
    await add_revision(a, body.action)
    if body.action == "publish":
        await log_history(a, "scheduled" if status == "scheduled" else "published")
    return a


async def set_state(aid: str, update: dict, action: str):
    a = await get_admin_article(aid)
    update["updated_at"] = now_iso()
    await db.articles.update_one({"id": aid}, {"$set": update})
    a = await get_admin_article(aid)
    await log_history(a, action)
    return a


@admin.post("/articles/{aid}/publish")
async def admin_publish(aid: str):
    a = await db.articles.find_one({"id": aid}, {"_id": 0})
    if not a:
        raise HTTPException(404, "Article not found")
    errs = validate_for_publish(a)
    if errs:
        raise HTTPException(422, "; ".join(errs))
    pub = a.get("published_at") or now_iso()
    return await set_state(aid, {"status": "scheduled" if pub > now_iso() else "published", "published_at": pub, "deleted": False}, "republished")


@admin.post("/articles/{aid}/unpublish")
async def admin_unpublish(aid: str):
    return await set_state(aid, {"status": "draft"}, "unpublished")


@admin.post("/articles/{aid}/archive")
async def admin_archive(aid: str):
    return await set_state(aid, {"status": "archived"}, "archived")


@admin.post("/articles/{aid}/delete")
async def admin_soft_delete(aid: str):
    return await set_state(aid, {"deleted": True, "deleted_at": now_iso()}, "deleted")


@admin.post("/articles/{aid}/restore")
async def admin_restore(aid: str):
    return await set_state(aid, {"deleted": False, "deleted_at": None}, "restored")


@admin.delete("/articles/{aid}")
async def admin_purge(aid: str):
    a = await get_admin_article(aid)
    if not a.get("deleted"):
        raise HTTPException(400, "Move the article to the recycle bin first")
    await db.articles.delete_one({"id": aid})
    await log_history(a, "purged")
    return {"ok": True}


@admin.get("/articles/{aid}/revisions")
async def admin_revisions(aid: str):
    return await db.revisions.find({"article_id": aid}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)


@admin.get("/stats")
async def admin_stats():
    counts = {k: await db.articles.count_documents(fn()) for k, fn in VIEWS.items()}
    per_cat = {d["_id"]: d["n"] async for d in db.articles.aggregate([{"$match": {"deleted": False}}, {"$group": {"_id": "$category", "n": {"$sum": 1}}}])}
    media_agg = await db.media.aggregate([{"$group": {"_id": "$kind", "n": {"$sum": 1}, "bytes": {"$sum": "$size"}}}]).to_list(10)
    recent_pub = await find_cards(VIEWS["published"](), 6)
    recent_edit = await db.articles.find({"deleted": False}, CARD_PROJ).sort("updated_at", -1).limit(6).to_list(6)
    history = await db.publish_history.find({}, {"_id": 0}).sort("created_at", -1).limit(10).to_list(10)
    subs = await db.subscribers.count_documents({})
    return {
        "counts": counts,
        "per_category": [{"slug": c["slug"], "name": c["short"], "count": per_cat.get(c["slug"], 0)} for c in CATEGORIES],
        "media": {"by_kind": {m["_id"]: {"count": m["n"], "bytes": m["bytes"]} for m in media_agg},
                  "total_files": sum(m["n"] for m in media_agg), "total_bytes": sum(m["bytes"] for m in media_agg)},
        "recent_published": recent_pub, "recent_edited": recent_edit, "history": history, "subscribers": subs,
    }


@admin.get("/export")
async def admin_export():
    arts = await db.articles.find({}, {"_id": 0}).to_list(None)
    media = await db.media.find({}, {"_id": 0}).to_list(None)
    return {"exported_at": now_iso(), "articles": arts, "media": media}


@admin.get("/subscribers")
async def admin_subscribers():
    return await db.subscribers.find({}, {"_id": 0}).sort("created_at", -1).to_list(5000)


# ---------- admin: media ----------
ALLOWED_MEDIA = {
    "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "image", "image/avif": "image",
    "video/mp4": "video", "video/webm": "video", "video/quicktime": "video",
    "application/pdf": "document", "text/plain": "document", "text/csv": "document",
    "application/msword": "document",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "document",
}
MAX_BYTES = {"image": 15 * 1024 * 1024, "video": 200 * 1024 * 1024, "document": 30 * 1024 * 1024}


@admin.post("/media")
async def upload_media(file: UploadFile = File(...), alt: str = "", user=Depends(current_user)):
    ctype = (file.content_type or "").lower()
    kind = ALLOWED_MEDIA.get(ctype)
    if not kind:
        raise HTTPException(415, f"Unsupported file type: {ctype or 'unknown'}")
    data = await file.read()
    if len(data) > MAX_BYTES[kind]:
        raise HTTPException(413, f"File too large for {kind} (max {MAX_BYTES[kind] // (1024 * 1024)}MB)")
    ext = re.sub(r"[^a-z0-9]", "", (file.filename or "bin").rsplit(".", 1)[-1].lower())[:6] or "bin"
    d = datetime.now(timezone.utc)
    key = f"eagle-eye/{kind}/{d:%Y/%m}/{uuid.uuid4().hex}.{ext}"
    try:
        await asyncio.to_thread(s3.put_object, Bucket=R2_BUCKET, Key=key, Body=data, ContentType=ctype, CacheControl="public, max-age=31536000")
    except Exception as exc:
        logger.error("R2 upload failed: %s", exc)
        raise HTTPException(502, "Cloud storage upload failed. Please retry.")
    doc = {"id": str(uuid.uuid4()), "key": key, "url": f"/api/media/file/{key}", "filename": (file.filename or "file")[:200],
           "content_type": ctype, "kind": kind, "size": len(data), "alt": alt[:200], "uploaded_by": user["id"], "created_at": now_iso()}
    await db.media.insert_one(dict(doc))
    return doc


@admin.get("/media")
async def list_media(q: str = "", kind: Optional[str] = None, limit: int = Query(200, le=500)):
    f = {}
    if q:
        f["filename"] = {"$regex": re.escape(q), "$options": "i"}
    if kind:
        f["kind"] = kind
    return await db.media.find(f, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)


@admin.delete("/media/{mid}")
async def delete_media(mid: str):
    m = await db.media.find_one({"id": mid}, {"_id": 0})
    if not m:
        raise HTTPException(404, "Media not found")
    in_use = await db.articles.count_documents({"deleted": False, "$or": [{"featured_image": m["url"]}, {"content_html": {"$regex": re.escape(m["key"])}}]})
    if in_use:
        raise HTTPException(409, f"This file is used in {in_use} article(s). Remove it from those articles first.")
    with suppress(Exception):
        await asyncio.to_thread(s3.delete_object, Bucket=R2_BUCKET, Key=m["key"])
    await db.media.delete_one({"id": mid})
    return {"ok": True}


app.include_router(api)
app.include_router(admin)
app.add_middleware(CORSMiddleware, allow_credentials=False, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])


async def seed():
    email = os.environ["ADMIN_EMAIL"].lower()
    if not await db.users.find_one({"email": email}):
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": email, "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]),
                                   "name": "Lucky Mhlongo", "role": "owner", "created_at": now_iso()})
        logger.info("Seeded owner account %s", email)
    if await db.articles.count_documents({}) == 0:
        from seed_data import build_articles
        await db.articles.insert_many(build_articles())
        logger.info("Seeded sample articles")


@app.on_event("startup")
async def startup():
    await ensure_indexes()
    await seed()


@app.on_event("shutdown")
async def shutdown():
    client.close()
