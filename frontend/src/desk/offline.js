import { useEffect, useState, useSyncExternalStore } from "react";
import { relativizeHtml } from "@/lib/api";
import { deskApi, isNetworkError } from "./deskApi";

const KEY = "ee_local_drafts";
const EVT = "ee-local-change";
let cache = null;

const read = () => { if (cache === null) cache = localStorage.getItem(KEY) || "{}"; return cache; };
const write = (obj) => { cache = JSON.stringify(obj); localStorage.setItem(KEY, cache); window.dispatchEvent(new Event(EVT)); };
export const loadAll = () => JSON.parse(read());
export const getLocal = (key) => { const all = loadAll(); return all[key] || Object.values(all).find((a) => a.id && a.id === key) || null; };
export const saveLocal = (a) => { const all = loadAll(); all[a.client_id] = { ...a, local_updated_at: new Date().toISOString() }; write(all); };
export const removeLocal = (cid) => { const all = loadAll(); delete all[cid]; write(all); };

export function useLocalDrafts() {
  const raw = useSyncExternalStore((cb) => { window.addEventListener(EVT, cb); return () => window.removeEventListener(EVT, cb); }, read);
  return Object.values(JSON.parse(raw));
}

export async function pushArticle(a, action) {
  const { local_updated_at, pending, sync_error, ...rest } = a;
  const r = await deskApi.post("/admin/articles/upsert", { ...rest, action, content_html: relativizeHtml(a.content_html || "") });
  return r.data;
}

/** Push every locally pending article. Idempotent server-side via client_id, so retries never duplicate. */
export async function syncAll() {
  const res = { ok: 0, failed: 0, offline: false };
  for (const a of loadAll() ? Object.values(loadAll()).filter((x) => x.pending) : []) {
    try { await pushArticle(a, a.pending).then((saved) => window.dispatchEvent(new CustomEvent("ee-synced", { detail: { client_id: a.client_id, article: saved } }))); removeLocal(a.client_id); res.ok++; }
    catch (e) {
      if (isNetworkError(e)) { res.offline = true; break; }
      saveLocal({ ...a, sync_error: e?.response?.data?.detail || "Sync failed" }); res.failed++;
    }
  }
  return res;
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true); const down = () => setOnline(false);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    const ping = setInterval(() => deskApi.get("/", { timeout: 8000 }).then(up).catch((e) => isNetworkError(e) && down()), 20000);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); clearInterval(ping); };
  }, []);
  return online;
}
