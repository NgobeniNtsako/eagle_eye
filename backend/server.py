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
import httpx
import jwt
import nh3
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, UploadFile, File, Query, Response
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr
from pymongo import ASCENDING, DESCENDING, TEXT, IndexModel
from starlette.middleware.cors import CORSMiddleware

from categories import CATEGORIES, CATEGORY_SLUGS, CATEGORY_NAMES
from seo import Seo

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
        IndexModel([("categories", ASCENDING), ("published_at", DESCENDING)], name="cats_feed"),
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
    "team_members": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("order", ASCENDING)], name="order")],
    "market_daily": [IndexModel([("symbol", ASCENDING), ("date", DESCENDING)], name="symbol_date", unique=True)],
}


async def ensure_indexes():
    for col, models in INDEXES.items():
        for m in models:
            try:
                await db[col].create_indexes([m])
            except Exception as exc:
                logger.error("index %s.%s: %s", col, m.document["name"], exc)


app = FastAPI(title="Eagle Mining Eye Projects API")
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
    user["can_publish"] = can_publish(user)
    return user


# Roles: "owner" (the seeded account) and "admin" can publish; "editor" can only save drafts.
ROLES = ("admin", "editor")
PUBLISHER_ROLES = {"owner", "admin"}


def can_publish(user: dict) -> bool:
    return user.get("role") in PUBLISHER_ROLES


async def require_admin(user=Depends(current_user)) -> dict:
    if not can_publish(user):
        raise HTTPException(403, "Only an admin can do this")
    return user


def is_live(a: dict) -> bool:
    return a.get("status") in ("published", "scheduled")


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
    msg["From"] = f"Eagle Mining Eye Projects <{os.environ['GMAIL_USER']}>"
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
        '<h2 style="color:#121417">Eagle Mining Eye Editorial Desk</h2>'
        "<p>A password reset was requested for your Editorial Desk account. This link expires in 1 hour.</p>"
        f'<p><a href="{htmlmod.escape(link)}" style="background:#F2B705;color:#121417;padding:12px 20px;text-decoration:none;font-weight:bold">Reset password</a></p>'
        "<p style='color:#777;font-size:12px'>If you didn't request this, ignore this email. Eagle Mining Eye Projects.</p>"
        "</td></tr></table>"
    )
    try:
        await asyncio.to_thread(send_mail_sync, email, "Reset your Eagle Mining Eye Editorial Desk password", html_body, f"Reset your password: {link}")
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
    return {"token": create_token(user["id"], email, user.get("token_version", 0)), "user": {"id": user["id"], "email": email, "name": user["name"], "role": user["role"], "can_publish": can_publish(user)}}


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
    return {"ok": True, "message": "If that email belongs to a desk account, a reset link has been sent."}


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
    category: str = "news"  # legacy single category; used when `categories` is empty
    categories: List[str] = []
    tags: List[str] = []
    author_name: str = "Lucky Mhlongo"
    seo_title: str = ""
    seo_description: str = ""
    published_at: Optional[str] = None
    featured: bool = False
    slug: Optional[str] = None


def article_categories(a: dict) -> List[str]:
    return a.get("categories") or ([a["category"]] if a.get("category") else [])


def normalize_categories(cats: List[str], fallback: str) -> List[str]:
    """Dedupe, keep order (first = main section), fall back to the legacy single category."""
    out = list(dict.fromkeys(c for c in (cats or [fallback]) if c))
    if not out or any(c not in CATEGORY_SLUGS for c in out):
        raise HTTPException(422, "Select at least one valid category")
    return out


def validate_for_publish(a: dict) -> List[str]:
    errs = []
    if len(a.get("title", "").strip()) < 5:
        errs.append("Headline must be at least 5 characters")
    if len(a.get("content_text", "")) < 50:
        errs.append("Article body is too short (min 50 characters)")
    cats = article_categories(a)
    if not cats or any(c not in CATEGORY_SLUGS for c in cats):
        errs.append("Select at least one valid category")
    if not a.get("featured_image"):
        errs.append("A featured image is required")
    if not a.get("author_name", "").strip():
        errs.append("Author is required")
    return errs


# ---------- public endpoints ----------
@api.get("/")
async def root():
    return {"name": "Eagle Mining Eye Projects API", "status": "ok"}


@api.api_route("/health", methods=["GET", "HEAD"])
async def health():
    """For Render's health check and the uptime monitor that keeps the free instance awake (some monitors send HEAD)."""
    return {"status": "ok"}


@api.get("/categories")
async def categories():
    counts = {d["_id"]: d["n"] async for d in db.articles.aggregate([
        {"$match": public_filter()}, {"$unwind": "$categories"}, {"$group": {"_id": "$categories", "n": {"$sum": 1}}}])}
    return [{**c, "count": counts.get(c["slug"], 0)} for c in CATEGORIES]


@api.get("/home")
async def home(response: Response):
    response.headers["Cache-Control"] = "public, max-age=30"
    latest = await find_cards(public_filter(), 14)
    featured = await find_cards(public_filter({"featured": True}), 6)
    sections = {}
    for c in CATEGORIES:
        sections[c["slug"]] = await find_cards(public_filter({"categories": c["slug"]}), 5)
    return {"latest": latest, "featured": featured, "sections": sections}


@api.get("/articles")
async def list_articles(response: Response, category: Optional[str] = None, featured: Optional[bool] = None,
                        page: int = Query(1, ge=1), limit: int = Query(12, ge=1, le=50)):
    response.headers["Cache-Control"] = "public, max-age=30"
    f = public_filter()
    if category:
        f["categories"] = category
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
    related = await find_cards(public_filter({"categories": {"$in": article_categories(a)}, "id": {"$ne": a["id"]}}), 3)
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
        f["categories"] = category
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
    snap = {k: a.get(k) for k in ("title", "subtitle", "content_html", "category", "categories", "tags", "author_name", "featured_image", "status", "seo_title", "seo_description")}
    await db.revisions.insert_one({"id": str(uuid.uuid4()), "article_id": a["id"], "version": a.get("version", 1), "action": action, "snapshot": snap, "created_at": now_iso()})


async def log_history(a: dict, action: str):
    await db.publish_history.insert_one({"id": str(uuid.uuid4()), "article_id": a["id"], "title": a["title"], "action": action, "created_at": now_iso()})
    if action != "scheduled":  # tell search engines a public URL appeared, changed or disappeared
        seo.notify_article(a)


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
        f["categories"] = category
    total = await db.articles.count_documents(f)
    items = await db.articles.find(f, {"_id": 0, "content_html": 0, "content_text": 0}).sort("updated_at", -1).skip((page - 1) * limit).limit(limit).to_list(limit)
    counts = {k: await db.articles.count_documents(fn()) for k, fn in VIEWS.items()}
    return {"items": items, "total": total, "counts": counts}


@admin.get("/articles/{aid}")
async def admin_get(aid: str):
    return await get_admin_article(aid)


@admin.post("/articles/upsert")
async def admin_upsert(body: ArticleIn, user=Depends(current_user)):
    """Idempotent create/update keyed by id or client_id; action=draft|publish."""
    existing = None
    if body.id:
        existing = await db.articles.find_one({"id": body.id}, {"_id": 0})
    if not existing and body.client_id:
        existing = await db.articles.find_one({"client_id": body.client_id}, {"_id": 0})
    if not can_publish(user):
        if body.action == "publish":
            raise HTTPException(403, "Only an admin can publish. Save it as a draft and ask an admin to publish it.")
        if existing and is_live(existing):
            raise HTTPException(403, "This article is live. Only an admin can change it.")
    cats = normalize_categories(body.categories, body.category)
    content = sanitize_html(body.content_html)
    text = html_to_text(content)
    data = {
        "title": body.title.strip()[:300], "subtitle": body.subtitle.strip()[:600], "content_html": content, "content_text": text,
        "featured_image": body.featured_image, "featured_image_alt": body.featured_image_alt or body.title,
        "featured_image_caption": body.featured_image_caption, "category": cats[0], "categories": cats,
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
    data.update({"status": status, "published_at": pub_at, "category_name": CATEGORY_NAMES[cats[0]]})
    if existing:
        await db.articles.update_one({"id": aid}, {"$set": data})
    else:
        await db.articles.insert_one(dict(data))
    a = await get_admin_article(aid)
    await add_revision(a, body.action)
    if body.action == "publish":
        await log_history(a, "scheduled" if status == "scheduled" else "published")
    elif status == "published" and a.get("published_at", "") <= now_iso():
        seo.notify_article(a)  # an edit to an article that is already live
    return a


async def set_state(aid: str, update: dict, action: str):
    a = await get_admin_article(aid)
    update["updated_at"] = now_iso()
    await db.articles.update_one({"id": aid}, {"$set": update})
    a = await get_admin_article(aid)
    await log_history(a, action)
    return a


@admin.post("/articles/{aid}/publish", dependencies=[Depends(require_admin)])
async def admin_publish(aid: str):
    a = await db.articles.find_one({"id": aid}, {"_id": 0})
    if not a:
        raise HTTPException(404, "Article not found")
    errs = validate_for_publish(a)
    if errs:
        raise HTTPException(422, "; ".join(errs))
    pub = a.get("published_at") or now_iso()
    return await set_state(aid, {"status": "scheduled" if pub > now_iso() else "published", "published_at": pub, "deleted": False}, "republished")


@admin.post("/articles/{aid}/unpublish", dependencies=[Depends(require_admin)])
async def admin_unpublish(aid: str):
    return await set_state(aid, {"status": "draft"}, "unpublished")


async def guard_live(aid: str, user: dict):
    """Editors may manage drafts, but anything that changes the live site needs an admin."""
    a = await get_admin_article(aid)
    if is_live(a) and not can_publish(user):
        raise HTTPException(403, "This article is live. Only an admin can change it.")


@admin.post("/articles/{aid}/archive")
async def admin_archive(aid: str, user=Depends(current_user)):
    await guard_live(aid, user)
    return await set_state(aid, {"status": "archived"}, "archived")


@admin.post("/articles/{aid}/delete")
async def admin_soft_delete(aid: str, user=Depends(current_user)):
    await guard_live(aid, user)
    return await set_state(aid, {"deleted": True, "deleted_at": now_iso()}, "deleted")


@admin.post("/articles/{aid}/restore")
async def admin_restore(aid: str, user=Depends(current_user)):
    await guard_live(aid, user)  # restoring a published article puts it back on the site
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
    per_cat = {d["_id"]: d["n"] async for d in db.articles.aggregate([{"$match": {"deleted": False}}, {"$unwind": "$categories"}, {"$group": {"_id": "$categories", "n": {"$sum": 1}}}])}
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


# ---------- admin: users (admins only) ----------
USER_PROJ = {"_id": 0, "password_hash": 0, "token_version": 0}


class UserIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str = "editor"


class UserPatch(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    password: Optional[str] = None


def check_role(role: str):
    if role not in ROLES:
        raise HTTPException(422, f"Role must be one of: {', '.join(ROLES)}")


def check_password(pw: str):
    if len(pw) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")


@admin.get("/users", dependencies=[Depends(require_admin)])
async def list_users():
    return await db.users.find({}, USER_PROJ).sort("created_at", 1).to_list(500)


@admin.post("/users", dependencies=[Depends(require_admin)])
async def create_user(body: UserIn):
    check_role(body.role)
    check_password(body.password)
    if not body.name.strip():
        raise HTTPException(422, "Name is required")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "A user with that email already exists")
    doc = {"id": str(uuid.uuid4()), "email": email, "password_hash": hash_password(body.password), "name": body.name.strip()[:120],
           "role": body.role, "token_version": 0, "created_at": now_iso()}
    await db.users.insert_one(doc)
    return await db.users.find_one({"id": doc["id"]}, USER_PROJ)


@admin.patch("/users/{uid}")
async def update_user(uid: str, body: UserPatch, me_=Depends(require_admin)):
    target = await db.users.find_one({"id": uid})
    if not target:
        raise HTTPException(404, "User not found")
    upd, inc = {}, {}
    if body.name is not None:
        if not body.name.strip():
            raise HTTPException(422, "Name is required")
        upd["name"] = body.name.strip()[:120]
    if body.role is not None and body.role != target["role"]:
        if target["role"] == "owner":
            raise HTTPException(400, "The owner account's role cannot be changed")
        if uid == me_["id"]:
            raise HTTPException(400, "You cannot change your own role")
        check_role(body.role)
        upd["role"] = body.role
    if body.password:
        check_password(body.password)
        upd["password_hash"] = hash_password(body.password)
        inc["token_version"] = 1  # signs the user out everywhere
    ops = {k: v for k, v in (("$set", upd), ("$inc", inc)) if v}
    if ops:
        await db.users.update_one({"id": uid}, ops)
    return await db.users.find_one({"id": uid}, USER_PROJ)


@admin.delete("/users/{uid}")
async def delete_user(uid: str, me_=Depends(require_admin)):
    target = await db.users.find_one({"id": uid})
    if not target:
        raise HTTPException(404, "User not found")
    if target["role"] == "owner":
        raise HTTPException(400, "The owner account cannot be deleted")
    if uid == me_["id"]:
        raise HTTPException(400, "You cannot delete your own account")
    await db.users.delete_one({"id": uid})
    return {"ok": True}


# ---------- admin: public team profiles (About page) ----------
class TeamMemberIn(BaseModel):
    name: str
    title: str = ""
    photo: str = ""
    phone: str = ""
    email: str = ""
    education: List[str] = []


class ReorderIn(BaseModel):
    ids: List[str]


def clean_member(body: TeamMemberIn) -> dict:
    if not body.name.strip():
        raise HTTPException(422, "Name is required")
    photo = body.photo.strip()
    if photo and not (photo.startswith("https://") or photo.startswith("/api/media/")):
        raise HTTPException(422, "Photo must be an uploaded image or an https:// link")
    email = body.email.strip().lower()[:200]
    if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Enter a valid email address")
    return {"name": body.name.strip()[:120], "title": body.title.strip()[:120], "photo": photo[:1000],
            "phone": body.phone.strip()[:40], "email": email,
            "education": [e.strip()[:200] for e in body.education if e.strip()][:20], "updated_at": now_iso()}


@admin.get("/team", dependencies=[Depends(require_admin)])
async def admin_team():
    return await db.team_members.find({}, TEAM_PROJ).sort("order", 1).to_list(100)


@admin.post("/team", dependencies=[Depends(require_admin)])
async def create_member(body: TeamMemberIn):
    last = await db.team_members.find_one({}, sort=[("order", DESCENDING)])
    doc = {**clean_member(body), "id": str(uuid.uuid4()), "order": (last["order"] + 1) if last else 0, "created_at": now_iso()}
    await db.team_members.insert_one(doc)
    return await db.team_members.find_one({"id": doc["id"]}, TEAM_PROJ)


@admin.put("/team/{mid}", dependencies=[Depends(require_admin)])
async def update_member(mid: str, body: TeamMemberIn):
    res = await db.team_members.update_one({"id": mid}, {"$set": clean_member(body)})
    if not res.matched_count:
        raise HTTPException(404, "Team member not found")
    return await db.team_members.find_one({"id": mid}, TEAM_PROJ)


@admin.post("/team/reorder", dependencies=[Depends(require_admin)])
async def reorder_team(body: ReorderIn):
    for i, mid in enumerate(body.ids):
        await db.team_members.update_one({"id": mid}, {"$set": {"order": i}})
    return await db.team_members.find({}, TEAM_PROJ).sort("order", 1).to_list(100)


@admin.delete("/team/{mid}", dependencies=[Depends(require_admin)])
async def delete_member(mid: str):
    res = await db.team_members.delete_one({"id": mid})
    if not res.deleted_count:
        raise HTTPException(404, "Team member not found")
    return {"ok": True}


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
    if await db.team_members.count_documents({"photo": m["url"]}):
        raise HTTPException(409, "This file is a team member's photo. Change their photo on the Team page first.")
    with suppress(Exception):
        await asyncio.to_thread(s3.delete_object, Bucket=R2_BUCKET, Key=m["key"])
    await db.media.delete_one({"id": mid})
    return {"ok": True}


# ---------- live market prices ----------
# Source: gold-api.com (free, no API key). Spot prices are quoted per troy ounce; the ZAR endpoint also
# returns the live USD/ZAR rate it converted with. Refreshed in the background; readers only hit our DB.
MARKET_URL = "https://api.gold-api.com/price/{symbol}/ZAR"
MARKET_REFRESH_SECONDS = 15 * 60
TROY_OZ_PER_KG = 32.1507466
SAST = timezone(timedelta(hours=2))
# symbol -> (display name, unit, multiplier applied to the ZAR-per-ounce price)
METALS = {"XAU": ("Gold", "R/kg", TROY_OZ_PER_KG), "XPT": ("Platinum", "R/oz", 1.0), "XPD": ("Palladium", "R/oz", 1.0)}


async def refresh_market():
    values, usd_zar = {}, None
    async with httpx.AsyncClient(timeout=15) as http:
        for symbol, (_, _, mult) in METALS.items():
            r = await http.get(MARKET_URL.format(symbol=symbol))
            r.raise_for_status()
            j = r.json()
            values[symbol] = float(j["price"]) * mult
            usd_zar = usd_zar or float(j["exchangeRate"])
    values["USDZAR"] = usd_zar
    labels = {**{s: (n, u) for s, (n, u, _) in METALS.items()}, "USDZAR": ("USD/ZAR", "")}
    today = datetime.now(SAST).date().isoformat()
    items = []
    for symbol, value in values.items():
        # Keep the latest price for each SA calendar day; the change is measured against the previous day's last price.
        await db.market_daily.update_one({"symbol": symbol, "date": today}, {"$set": {"close": value}}, upsert=True)
        prev = await db.market_daily.find_one({"symbol": symbol, "date": {"$lt": today}}, sort=[("date", DESCENDING)])
        change = round((value / prev["close"] - 1) * 100, 2) if prev and prev.get("close") else None
        name, unit = labels[symbol]
        items.append({"symbol": symbol, "name": name, "unit": unit, "value": round(value, 4), "change_pct": change})
    doc = {"id": "latest", "items": items, "updated_at": now_iso(), "source": "gold-api.com"}
    await db.market.replace_one({"id": "latest"}, doc, upsert=True)
    return doc


async def market_loop():
    while True:
        try:
            await refresh_market()
        except Exception as exc:
            logger.warning("Market price refresh failed: %s", exc)
        await asyncio.sleep(MARKET_REFRESH_SECONDS)


TEAM_PROJ = {"_id": 0}


@api.get("/team")
async def public_team(response: Response):
    response.headers["Cache-Control"] = "public, max-age=60"
    return await db.team_members.find({}, TEAM_PROJ).sort("order", 1).to_list(100)


@api.get("/markets")
async def markets():
    return await db.market.find_one({"id": "latest"}, {"_id": 0}) or {"items": [], "updated_at": None}


app.include_router(api)
app.include_router(admin)
# SEO files (sitemaps, feed, robots.txt, llms.txt) and, when the React build is present, the server-rendered website.
# Registered last because it includes the catch-all page route.
seo = Seo(db, public_filter)
seo.register(app)
# The desktop Editorial Desk loads from file://, which browsers report as origin "null" or "file://". Auth uses a
# bearer token (never cookies), so allowing these origins cannot be abused by other sites.
DESKTOP_ORIGINS = ["null", "file://"]
app.add_middleware(CORSMiddleware, allow_credentials=False,
                   allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()] + DESKTOP_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])


async def seed():
    email = os.environ["ADMIN_EMAIL"].lower()
    if not await db.users.find_one({"email": email}):
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": email, "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]),
                                   "name": "Lucky Mhlongo", "role": "owner", "created_at": now_iso()})
        logger.info("Seeded owner account %s", email)
    if await db.team_members.count_documents({}) == 0:
        from seed_data import build_team
        await db.team_members.insert_many(build_team())
        logger.info("Seeded team profiles")
    # Placeholder stories are for development only; never publish them on the live news site.
    if os.environ.get("SEED_SAMPLE_ARTICLES", "").lower() == "true" and await db.articles.count_documents({}) == 0:
        from seed_data import build_articles
        await db.articles.insert_many(build_articles())
        logger.info("Seeded sample articles")


@app.on_event("startup")
async def startup():
    await ensure_indexes()
    await seed()
    # Migrate single-category articles to the multi-category `categories` list.
    res = await db.articles.update_many({"categories": {"$exists": False}}, [{"$set": {"categories": ["$category"]}}])
    if res.modified_count:
        logger.info("Migrated %d article(s) to multi-category", res.modified_count)
    app.state.market_task = asyncio.create_task(market_loop())


@app.on_event("shutdown")
async def shutdown():
    task = getattr(app.state, "market_task", None)
    if task:
        task.cancel()
    client.close()
