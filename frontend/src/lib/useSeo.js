import { useEffect } from "react";
import { SITE_URL } from "./api";

// Keeps <head> tags right while visitors move around the app. On the live site the server already sends the
// correct tags for the first page (backend/seo.py); this hook updates them on client-side navigation.
export const SITE_NAME = "Eagle Mining Eye Projects";
export const SHARE_IMAGE = `${window.location.origin}/share-default.png`;
export const ROBOTS_INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
export const ROBOTS_NOINDEX = "noindex, follow";

const siteBase = () => (SITE_URL || window.location.origin).replace(/\/$/, "");

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!content) { el?.remove(); return; }
  if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute("content", content);
}

/**
 * @param title        page title (site name is appended)
 * @param description  meta description (~160 chars)
 * @param image        absolute share image URL
 * @param type         og:type ("website" | "article")
 * @param robots       robots directive; use ROBOTS_NOINDEX for search, 404 and private pages
 * @param article      { published, modified, author, section, tags } for news articles
 * @param jsonLd       page-level schema.org data
 */
export function useSeo({ title, description, image, type = "website", robots = ROBOTS_INDEX, article, jsonLd }) {
  useEffect(() => {
    const full = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} | South African Mining News`;
    const url = siteBase() + window.location.pathname;
    document.title = full;
    setMeta("name", "description", description);
    setMeta("name", "robots", robots);
    setMeta("property", "og:title", full);
    setMeta("property", "og:description", description);
    setMeta("property", "og:image", image || SHARE_IMAGE);
    setMeta("property", "og:url", url);
    setMeta("property", "og:type", type);
    setMeta("name", "twitter:title", full);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", image || SHARE_IMAGE);
    setMeta("property", "article:published_time", article?.published);
    setMeta("property", "article:modified_time", article?.modified);
    setMeta("property", "article:author", article?.author);
    setMeta("property", "article:section", article?.section);
    document.head.querySelectorAll('meta[property="article:tag"]').forEach((el) => el.remove());
    (article?.tags || []).forEach((t) => { const el = document.createElement("meta"); el.setAttribute("property", "article:tag"); el.setAttribute("content", t); document.head.appendChild(el); });
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.appendChild(link); }
    link.href = url;
    let ld = document.getElementById("ee-jsonld");
    if (jsonLd) {
      if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "ee-jsonld"; document.head.appendChild(ld); }
      ld.textContent = JSON.stringify(jsonLd);
    } else if (ld) ld.remove();
  }, [title, description, image, type, robots, article, jsonLd]);
}

export const siteUrl = (path = "/") => siteBase() + path;

/** Desk pages point the browser at desk.webmanifest so "Install app" installs the Editorial Desk, not the public site. */
export function useDeskManifest() {
  useEffect(() => {
    const link = document.head.querySelector('link[rel="manifest"]');
    if (!link || window.location.protocol === "file:") return undefined;
    const prev = link.getAttribute("href");
    link.setAttribute("href", "/desk.webmanifest");
    // Offline support for the installed desk app (production web build only; the Electron app is already offline-capable).
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/desk-sw.js", { scope: "/desk" }).catch(() => undefined);
    }
    return () => link.setAttribute("href", prev);
  }, []);
}
