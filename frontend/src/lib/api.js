import axios from "axios";

// The live website and API share one domain, so the web build calls its own origin. The desktop app and local
// development set REACT_APP_BACKEND_URL explicitly.
export const BACKEND = (process.env.REACT_APP_BACKEND_URL || window.location.origin).replace(/\/$/, "");
export const SITE_URL = process.env.REACT_APP_SITE_URL || BACKEND;
export const LOGO_URL = `${window.location.origin}/eagle-eye-share.png`;
export const LOGO_SRC = `${process.env.PUBLIC_URL || ""}/eagle-eye-logo.webp`;

export const api = axios.create({ baseURL: `${BACKEND}/api`, timeout: 30000 });

export const mediaUrl = (u) => (!u ? "" : u.startsWith("/api/") ? BACKEND + u : u);
export const absolutizeHtml = (h = "") => h.split('src="/api/').join(`src="${BACKEND}/api/`);
export const relativizeHtml = (h = "") => h.split(`src="${BACKEND}/api/`).join('src="/api/');

export function errMsg(e, fallback = "Something went wrong. Please try again.") {
  const d = e?.response?.data?.detail;
  if (!d) return e?.message === "Network Error" ? "Network error: check your connection." : fallback;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join(" ");
  return d.msg || String(d);
}
