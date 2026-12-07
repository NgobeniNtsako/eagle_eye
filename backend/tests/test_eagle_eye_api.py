# Eagle Mining Eye Projects - backend API regression tests (public site, auth, admin CMS, media)
import os
import time
import uuid
import zlib
import struct
from datetime import datetime, timezone, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
OWNER_EMAIL = os.environ.get("TEST_OWNER_EMAIL", "ntsakongobeni399@gmail.com")
OWNER_PW = os.environ.get("TEST_OWNER_PASSWORD", "EagleEye@2026")
CATS = ["news", "mines", "communities", "illegal-mining", "mineworkers", "government", "investigations", "business", "environment", "opinion"]
BODY = "<p>" + "TEST_ body text for Eagle Mining Eye regression testing of the publishing pipeline. " * 3 + "</p>"


def tiny_png():
    raw = b"\x00\xff\x00\x00"
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"email": OWNER_EMAIL, "password": OWNER_PW})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="module")
def H(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def created(H):
    ids = {"articles": [], "media": []}
    yield ids
    for aid in ids["articles"]:
        requests.post(f"{API}/admin/articles/{aid}/delete", headers=H)
        requests.delete(f"{API}/admin/articles/{aid}", headers=H)
    for mid in ids["media"]:
        requests.delete(f"{API}/admin/media/{mid}", headers=H)


# ---------- public ----------
class TestPublic:
    def test_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200 and r.json()["status"] == "ok"

    def test_categories(self):
        r = requests.get(f"{API}/categories")
        assert r.status_code == 200
        assert [c["slug"] for c in r.json()] == CATS or set(c["slug"] for c in r.json()) == set(CATS)

    def test_home(self):
        d = requests.get(f"{API}/home").json()
        assert len(d["latest"]) > 0 and "featured" in d
        assert set(d["sections"].keys()) == set(CATS)
        assert "_id" not in d["latest"][0] and "content_html" not in d["latest"][0]

    def test_articles_by_category_and_detail(self):
        d = requests.get(f"{API}/articles", params={"category": "mines"}).json()
        assert d["total"] > 0 and all("mines" in a["categories"] for a in d["items"])
        slug = d["items"][0]["slug"]
        r = requests.get(f"{API}/articles/{slug}")
        assert r.status_code == 200
        j = r.json()
        assert j["article"]["slug"] == slug and "content_html" in j["article"]
        assert "related" in j and "prev" in j and "next" in j

    def test_article_404(self):
        assert requests.get(f"{API}/articles/no-such-slug-xyz").status_code == 404

    def test_search_illegal_mining_2023(self):
        d = requests.get(f"{API}/search", params={"q": "illegal mining", "year": 2023}).json()
        titles = [a["title"].lower() for a in d["items"]]
        assert d["total"] >= 1, d
        assert any("zama" in t for t in titles), titles
        assert all(a["published_at"].startswith("2023") for a in d["items"])

    def test_search_sort_and_filters(self):
        new = requests.get(f"{API}/search", params={"sort": "newest"}).json()["items"]
        old = requests.get(f"{API}/search", params={"sort": "oldest"}).json()["items"]
        assert new[0]["published_at"] >= new[-1]["published_at"]
        assert old[0]["published_at"] <= old[-1]["published_at"]
        d = requests.get(f"{API}/search", params={"category": "government"}).json()
        assert all("government" in a["categories"] for a in d["items"])
        d2 = requests.get(f"{API}/search", params={"q": "mine", "sort": "relevance"})
        assert d2.status_code == 200
        r = requests.get(f"{API}/search", params={"date_from": "2024-01-01", "date_to": "2024-12-31"}).json()
        assert all("2024-01-01" <= a["published_at"] <= "2024-12-31T23:59:59" for a in r["items"])
        assert len(r["authors"]) > 0 and len(r["years"]) > 0
        a = r["authors"][0]
        ra = requests.get(f"{API}/search", params={"author": a}).json()
        assert all(x["author_name"] == a for x in ra["items"])

    def test_search_empty_and_pagination(self):
        d = requests.get(f"{API}/search", params={"q": "zzqqxxnonexistent"}).json()
        assert d["total"] == 0 and d["items"] == []
        p2 = requests.get(f"{API}/search", params={"page": 2, "limit": 5}).json()
        p1 = requests.get(f"{API}/search", params={"page": 1, "limit": 5}).json()
        assert p1["pages"] >= 2 and p1["items"][0]["id"] != p2["items"][0]["id"]

    def test_suggest(self):
        assert requests.get(f"{API}/search/suggest", params={"q": "z"}).json() == []
        s = requests.get(f"{API}/search/suggest", params={"q": "mine"}).json()
        assert 0 < len(s) <= 6 and "slug" in s[0]

    def test_newsletter_idempotent(self):
        e = f"test_{uuid.uuid4().hex[:8]}@example.com"
        r1 = requests.post(f"{API}/newsletter", json={"email": e})
        r2 = requests.post(f"{API}/newsletter", json={"email": e})
        assert r1.status_code == 200 and r2.status_code == 200 and r2.json()["ok"]
        assert requests.post(f"{API}/newsletter", json={"email": "bad"}).status_code == 422

    def test_sitemap(self):
        r = requests.get(f"{API}/sitemap.xml")
        assert r.status_code == 200 and "<sitemapindex" in r.text  # index -> pages, articles, Google News


# ---------- auth ----------
class TestAuth:
    def test_admin_requires_token(self):
        for path in ["/admin/articles", "/admin/stats", "/admin/media", "/admin/export"]:
            assert requests.get(f"{API}{path}").status_code == 401
        assert requests.get(f"{API}/admin/stats", headers={"Authorization": "Bearer garbage"}).status_code == 401
        assert requests.post(f"{API}/admin/articles/upsert", json={"title": "x"}).status_code == 401

    def test_me_and_forgot(self, H):
        me = requests.get(f"{API}/auth/me", headers=H).json()
        assert me["email"] == OWNER_EMAIL and "password_hash" not in me
        r = requests.post(f"{API}/auth/forgot-password", json={"email": f"nobody_{uuid.uuid4().hex[:5]}@example.com"})
        assert r.status_code == 200 and r.json()["ok"]

    def test_wrong_password_and_lockout(self):
        e = f"test_lock_{uuid.uuid4().hex[:6]}@example.com"
        codes = [requests.post(f"{API}/auth/login", json={"email": e, "password": "wrong"}).status_code for _ in range(6)]
        assert codes[:5] == [401] * 5, codes
        assert codes[5] == 429, codes


# ---------- admin article lifecycle ----------
class TestAdminArticles:
    def test_media_upload_list(self, H, created):
        r = requests.post(f"{API}/admin/media", headers=H, files={"file": ("TEST_pixel.png", tiny_png(), "image/png")})
        assert r.status_code == 200, r.text
        m = r.json()
        created["media"].append(m["id"])
        assert m["kind"] == "image" and m["url"].startswith("/api/media/file/")
        f = requests.get(f"{BASE_URL}{m['url']}")
        assert f.status_code == 200 and f.content[:4] == b"\x89PNG"
        lst = requests.get(f"{API}/admin/media", headers=H, params={"q": "TEST_pixel", "kind": "image"}).json()
        assert any(x["id"] == m["id"] for x in lst)
        bad = requests.post(f"{API}/admin/media", headers=H, files={"file": ("x.exe", b"MZ", "application/x-msdownload")})
        assert bad.status_code == 415
        pytest.media = m

    def test_publish_validation_missing_image(self, H):
        r = requests.post(f"{API}/admin/articles/upsert", headers=H, json={"action": "publish", "title": "TEST_ no image", "content_html": BODY, "category": "news"})
        assert r.status_code == 422 and "featured image" in r.text

    def test_idempotent_upsert_publish_and_public(self, H, created):
        cid = f"TEST_{uuid.uuid4()}"
        title = f"TEST_ Eagle pipeline {uuid.uuid4().hex[:6]}"
        payload = {"client_id": cid, "action": "draft", "title": title, "content_html": BODY, "category": "mines",
                   "featured_image": pytest.media["url"], "tags": ["TEST_tag"]}
        a1 = requests.post(f"{API}/admin/articles/upsert", headers=H, json=payload).json()
        created["articles"].append(a1["id"])
        a2 = requests.post(f"{API}/admin/articles/upsert", headers=H, json=payload).json()
        assert a1["id"] == a2["id"] and a2["version"] == 2 and a1["status"] == "draft"
        cnt = requests.get(f"{API}/admin/articles", headers=H, params={"q": title}).json()["total"]
        assert cnt == 1
        assert requests.get(f"{API}/articles/{a1['slug']}").status_code == 404
        p = requests.post(f"{API}/admin/articles/upsert", headers=H, json={**payload, "action": "publish"}).json()
        assert p["status"] == "published" and p["id"] == a1["id"]
        assert requests.get(f"{API}/articles/{p['slug']}").status_code == 200
        home = requests.get(f"{API}/home").json()
        assert any(x["id"] == p["id"] for x in home["latest"])
        assert any(x["id"] == p["id"] for x in requests.get(f"{API}/articles", params={"category": "mines"}).json()["items"])
        assert any(x["id"] == p["id"] for x in requests.get(f"{API}/search", params={"q": title}).json()["items"])
        # media in use -> 409
        d = requests.delete(f"{API}/admin/media/{pytest.media['id']}", headers=H)
        assert d.status_code == 409
        pytest.art = p

    def test_unpublish_archive_delete_restore_purge(self, H, created):
        a = pytest.art
        assert requests.post(f"{API}/admin/articles/{a['id']}/unpublish", headers=H).json()["status"] == "draft"
        assert requests.get(f"{API}/articles/{a['slug']}").status_code == 404
        assert not any(x["id"] == a["id"] for x in requests.get(f"{API}/search", params={"q": a["title"]}).json()["items"])
        rp = requests.post(f"{API}/admin/articles/{a['id']}/publish", headers=H).json()
        assert rp["status"] == "published"
        assert requests.get(f"{API}/articles/{rp['slug']}").status_code == 200
        assert requests.post(f"{API}/admin/articles/{a['id']}/archive", headers=H).json()["status"] == "archived"
        assert requests.get(f"{API}/articles/{rp['slug']}").status_code == 404
        assert requests.delete(f"{API}/admin/articles/{a['id']}", headers=H).status_code == 400
        assert requests.post(f"{API}/admin/articles/{a['id']}/delete", headers=H).json()["deleted"] is True
        lst = requests.get(f"{API}/admin/articles", headers=H, params={"view": "deleted"}).json()
        assert any(x["id"] == a["id"] for x in lst["items"])
        assert set(lst["counts"].keys()) == {"all", "published", "drafts", "scheduled", "archived", "deleted"}
        assert requests.post(f"{API}/admin/articles/{a['id']}/restore", headers=H).json()["deleted"] is False
        requests.post(f"{API}/admin/articles/{a['id']}/delete", headers=H)
        assert requests.delete(f"{API}/admin/articles/{a['id']}", headers=H).status_code == 200
        assert requests.get(f"{API}/admin/articles/{a['id']}", headers=H).status_code == 404
        created["articles"].remove(a["id"])
        # media now deletable
        assert requests.delete(f"{API}/admin/media/{pytest.media['id']}", headers=H).status_code == 200
        created["media"].remove(pytest.media["id"])

    def test_scheduled_hidden(self, H, created):
        future = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
        p = requests.post(f"{API}/admin/articles/upsert", headers=H, json={
            "client_id": f"TEST_{uuid.uuid4()}", "action": "publish", "title": f"TEST_ scheduled {uuid.uuid4().hex[:6]}",
            "content_html": BODY, "category": "news", "featured_image": "https://example.com/x.png", "published_at": future}).json()
        created["articles"].append(p["id"])
        assert p["status"] == "scheduled"
        assert requests.get(f"{API}/articles/{p['slug']}").status_code == 404
        sched = requests.get(f"{API}/admin/articles", headers=H, params={"view": "scheduled"}).json()
        assert any(x["id"] == p["id"] for x in sched["items"])
        assert not any(x["id"] == p["id"] for x in requests.get(f"{API}/search", params={"q": p["title"]}).json()["items"])

    def test_stats_export_revisions(self, H):
        s = requests.get(f"{API}/admin/stats", headers=H).json()
        assert "counts" in s and len(s["per_category"]) == 10 and "history" in s
        e = requests.get(f"{API}/admin/export", headers=H)
        assert e.status_code == 200 and len(e.json()["articles"]) > 0
        assert "password_hash" not in e.text

    def test_xss_sanitized(self, H, created):
        p = requests.post(f"{API}/admin/articles/upsert", headers=H, json={
            "client_id": f"TEST_{uuid.uuid4()}", "action": "draft", "title": "TEST_ xss",
            "content_html": BODY + '<script>alert(1)</script><img src=x onerror="alert(1)"><a href="javascript:alert(1)">x</a>', "category": "news"}).json()
        created["articles"].append(p["id"])
        h = p["content_html"].lower()
        assert "<script" not in h and "onerror" not in h and "javascript:" not in h


# ---------- multi-category & roles ----------
class TestCategoriesAndRoles:
    def test_multi_category_publish(self, H, created):
        p = requests.post(f"{API}/admin/articles/upsert", headers=H, json={
            "client_id": f"TEST_{uuid.uuid4()}", "action": "publish", "title": f"TEST_ multi {uuid.uuid4().hex[:6]}", "content_html": BODY,
            "categories": ["illegal-mining", "communities", "illegal-mining"], "featured_image": "https://example.com/x.png"}).json()
        created["articles"].append(p["id"])
        assert p["categories"] == ["illegal-mining", "communities"] and p["category"] == "illegal-mining"
        for cat in ("illegal-mining", "communities"):
            items = requests.get(f"{API}/articles", params={"category": cat, "limit": 50}).json()["items"]
            assert any(x["id"] == p["id"] for x in items), cat
        assert requests.post(f"{API}/admin/articles/upsert", headers=H, json={
            "client_id": f"TEST_{uuid.uuid4()}", "title": "TEST_ bad", "categories": ["nope"]}).status_code == 422

    def test_editor_cannot_publish(self, H, created):
        email, pw = f"test_editor_{uuid.uuid4().hex[:8]}@example.com", "EditorPass123"
        u = requests.post(f"{API}/admin/users", headers=H, json={"name": "TEST_ editor", "email": email, "password": pw, "role": "editor"})
        assert u.status_code == 200 and u.json()["role"] == "editor" and "password_hash" not in u.json()
        uid = u.json()["id"]
        try:
            login = requests.post(f"{API}/auth/login", json={"email": email, "password": pw}).json()
            assert login["user"]["can_publish"] is False
            E = {"Authorization": f"Bearer {login['token']}"}
            payload = {"client_id": f"TEST_{uuid.uuid4()}", "title": "TEST_ editor draft", "content_html": BODY,
                       "categories": ["news"], "featured_image": "https://example.com/x.png"}
            d = requests.post(f"{API}/admin/articles/upsert", headers=E, json={**payload, "action": "draft"})
            assert d.status_code == 200 and d.json()["status"] == "draft"
            created["articles"].append(d.json()["id"])
            assert requests.post(f"{API}/admin/articles/upsert", headers=E, json={**payload, "action": "publish"}).status_code == 403
            assert requests.post(f"{API}/admin/articles/{d.json()['id']}/publish", headers=E).status_code == 403
            assert requests.get(f"{API}/admin/users", headers=E).status_code == 403
            # admin publishes; editor can then no longer change or take down the live article
            assert requests.post(f"{API}/admin/articles/{d.json()['id']}/publish", headers=H).json()["status"] == "published"
            assert requests.post(f"{API}/admin/articles/upsert", headers=E, json={**payload, "id": d.json()["id"], "action": "draft"}).status_code == 403
            assert requests.post(f"{API}/admin/articles/{d.json()['id']}/unpublish", headers=E).status_code == 403
            assert requests.post(f"{API}/admin/articles/{d.json()['id']}/delete", headers=E).status_code == 403
            # promoting to admin grants publishing
            assert requests.patch(f"{API}/admin/users/{uid}", headers=H, json={"role": "admin"}).json()["role"] == "admin"
            assert requests.get(f"{API}/auth/me", headers=E).json()["can_publish"] is True
        finally:
            assert requests.delete(f"{API}/admin/users/{uid}", headers=H).status_code == 200


# ---------- public team profiles ----------
class TestTeamProfiles:
    def test_seeded_and_crud(self, H):
        team = requests.get(f"{API}/team").json()
        assert any(m["name"] == "Lucky Mhlongo" for m in team)
        m = requests.post(f"{API}/admin/team", headers=H, json={"name": "TEST_ member", "title": "Reporter", "photo": "https://example.com/p.jpg",
                                                                "email": "test@example.com", "education": ["BA", " ", "MA"]})
        assert m.status_code == 200 and m.json()["education"] == ["BA", "MA"]
        mid = m.json()["id"]
        try:
            assert requests.get(f"{API}/team").json()[-1]["id"] == mid
            u = requests.put(f"{API}/admin/team/{mid}", headers=H, json={**m.json(), "title": "Senior Reporter"}).json()
            assert u["title"] == "Senior Reporter"
            ids = [x["id"] for x in requests.get(f"{API}/admin/team", headers=H).json()]
            ids.remove(mid)
            assert requests.post(f"{API}/admin/team/reorder", headers=H, json={"ids": [mid, *ids]}).json()[0]["id"] == mid
            assert requests.post(f"{API}/admin/team/reorder", headers=H, json={"ids": ids + [mid]}).status_code == 200
            assert requests.post(f"{API}/admin/team", headers=H, json={"name": "TEST_ bad", "photo": "javascript:alert(1)"}).status_code == 422
            assert requests.post(f"{API}/admin/team", json={"name": "TEST_ anon"}).status_code == 401
        finally:
            assert requests.delete(f"{API}/admin/team/{mid}", headers=H).status_code == 200


# ---------- SEO & discoverability ----------
class TestSeo:
    def test_machine_readable_files(self):
        r = requests.get(f"{BASE_URL}/robots.txt")
        assert r.status_code == 200 and "Disallow: /desk" in r.text and "Sitemap: http" in r.text
        for p in ("/sitemap.xml", "/api/sitemap.xml", "/sitemap-pages.xml", "/sitemap-articles.xml", "/news-sitemap.xml"):
            r = requests.get(f"{BASE_URL}{p}")
            assert r.status_code == 200 and r.text.startswith("<?xml"), p
        assert "<rss" in requests.get(f"{BASE_URL}/feed.xml").text
        assert requests.get(f"{BASE_URL}/llms.txt").text.startswith("# Eagle Mining Eye Projects")

    def test_server_rendered_article(self):
        slug = requests.get(f"{API}/articles", params={"limit": 1}).json()["items"][0]["slug"]
        r = requests.get(f"{BASE_URL}/news/{slug}", headers={"User-Agent": "GPTBot"})
        if "text/html" not in r.headers.get("content-type", ""):
            pytest.skip("frontend build not served by this backend")
        assert r.status_code == 200
        for needle in ('property="og:type" content="article"', 'rel="canonical"', '"@type":"NewsArticle"', '"@type":"BreadcrumbList"', "<h1>"):
            assert needle in r.text, needle
        assert requests.get(f"{BASE_URL}/news/definitely-not-a-real-story").status_code == 404
        assert 'content="noindex, follow"' in requests.get(f"{BASE_URL}/search").text
