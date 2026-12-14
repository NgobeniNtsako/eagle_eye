import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { deskApi, TOKEN_KEY, isNetworkError } from "./deskApi";

const Ctx = createContext(null);
const USER_KEY = "ee_desk_user";
/** Last time anyone touched the desk, shared by every open desk tab/window on this device. */
export const ACTIVE_KEY = "ee_desk_last_active";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // null = checking, false = signed out
  useEffect(() => {
    const t = localStorage.getItem(TOKEN_KEY);
    if (!t) return setUser(false);
    deskApi.get("/auth/me").then((r) => setUser(r.data)).catch((e) => {
      // Offline: trust the cached session so the user can keep drafting locally.
      if (isNetworkError(e)) setUser(JSON.parse(localStorage.getItem(USER_KEY) || "false"));
      else setUser(false);
    });
    const onExpire = () => setUser(false);
    // Signing out in one desk tab signs out the others too.
    const onStorage = (e) => { if (e.key === TOKEN_KEY && !e.newValue) setUser(false); };
    window.addEventListener("ee-auth-expired", onExpire);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("ee-auth-expired", onExpire); window.removeEventListener("storage", onStorage); };
  }, []);
  const login = useCallback(async (email, password) => {
    const r = await deskApi.post("/auth/login", { email, password });
    localStorage.setItem(TOKEN_KEY, r.data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(r.data.user));
    localStorage.setItem(ACTIVE_KEY, String(Date.now()));
    setUser(r.data.user);
  }, []);
  const logout = useCallback(async () => {
    try { await deskApi.post("/auth/logout"); } catch { /* ignore */ }
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); localStorage.removeItem(ACTIVE_KEY); setUser(false);
  }, []);
  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Owners and admins can publish; editors can only save drafts. */
export const canPublish = (u) => !!u && (u.can_publish ?? ["owner", "admin"].includes(u.role));
export const roleLabel = (r) => ({ owner: "Owner · admin", admin: "Admin", editor: "Editor" }[r] || r);
