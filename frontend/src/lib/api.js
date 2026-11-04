import axios from "axios";

export const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const SITE_URL = process.env.REACT_APP_SITE_URL || BACKEND;
export const LOGO_URL =
  "https://customer-assets-0z36b82j.emergentagent.net/job_eagle-eye-mining--2kr80lrn/artifacts/afbfb3638f4459af_eagle_eye_logo.png";
export const LOGO_SRC = `${process.env.PUBLIC_URL || ""}/eagle-eye-logo.png`;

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
