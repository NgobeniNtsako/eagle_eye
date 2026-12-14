import { useEffect, useRef, useState } from "react";
import { NavLink, Navigate, Outlet, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CloudOff, FileText, Globe, Image, LayoutDashboard, LogOut, PenSquare, RefreshCw, Settings, ShieldCheck, Users, Wifi } from "lucide-react";
import { SITE_URL } from "@/lib/api";
import { LogoMark } from "@/components/site/Logo";
import { BrandLoader } from "@/components/site/BrandLoader";
import { canPublish, roleLabel, useAuth } from "./auth";
import { syncAll, useLocalDrafts, useOnline } from "./offline";
import { PromptProvider } from "./PromptDialog";
import { useDeskManifest, useSeo } from "@/lib/useSeo";
import { useIdleLogout } from "./useIdleLogout";

const IdleGuard = ({ onTimeout }) => { useIdleLogout(onTimeout); return null; };

const NAV = [
  ["/desk", "Dashboard", LayoutDashboard, true], ["/desk/articles", "Content", FileText], ["/desk/editor/new", "New article", PenSquare],
  ["/desk/media", "Media library", Image], ["/desk/subscribers", "Subscribers", Users], ["/desk/settings", "Settings", Settings],
];
const ADMIN_NAV = [["/desk/users", "Team", ShieldCheck]];

const SyncStatus = ({ online }) => {
  const drafts = useLocalDrafts();
  const pending = drafts.filter((d) => d.pending).length;
  const [busy, setBusy] = useState(false);
  const was = useRef(online);
  const run = async (silent) => {
    setBusy(true);
    const r = await syncAll();
    setBusy(false);
    if (!silent || r.ok || r.failed) {
      if (r.offline) toast.error("Still offline. Changes remain safely on this device.");
      else if (r.failed) toast.error(`${r.failed} item(s) failed to sync. Open them to fix.`);
      else toast.success(r.ok ? `Synchronised ${r.ok} item(s) with the newsroom server.` : "Everything is in sync.");
    }
  };
  useEffect(() => { if (online && !was.current && pending) run(true); was.current = online; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);
  return (
    <div className="space-y-3 border-t border-[#2E3440] p-4">
      <div className={`flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.2em] ${online ? "text-emerald-400" : "text-red-400"}`} data-testid="desk-online-status">
        {online ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}{online ? "Online · connected" : "Offline · drafting locally"}
      </div>
      <button onClick={() => run(false)} disabled={!online || busy} data-testid="desk-sync-button" className="flex w-full items-center justify-between rounded-sm border border-[#2E3440] px-3 py-2 text-xs text-[#A8B0BA] hover:border-[#F2B705] hover:text-white disabled:opacity-40">
        <span className="flex items-center gap-2"><RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />Sync now</span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[0.6rem] ${pending ? "bg-[#F2B705] text-black" : "bg-[#2E3440]"}`} data-testid="desk-pending-count">{pending} pending</span>
      </button>
    </div>
  );
};

export default function DeskLayout() {
  const { user, logout } = useAuth();
  useSeo({ title: "Editorial Desk", description: "Private newsroom publishing desk.", robots: "noindex, nofollow" });
  useDeskManifest();
  const online = useOnline();
  const nav = useNavigate();
  if (user === null) return <BrandLoader full label="Opening the editorial desk" />;
  if (!user) return <Navigate to="/desk/login" replace />;
  const navItems = canPublish(user) ? [...NAV, ...ADMIN_NAV] : NAV;
  const signOut = async () => { await logout(); nav("/desk/login"); };
  const idleSignOut = async () => {
    await logout();
    nav("/desk/login");
    toast.info("You were signed out after 20 minutes of inactivity. Your drafts are saved on this device.", { duration: Infinity, closeButton: true });
  };
  return (
    <div className="flex min-h-screen bg-[#F4F1EA]" data-testid="desk-layout">
      <IdleGuard onTimeout={idleSignOut} />
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-[#121417] md:flex">
        <div className="flex items-center gap-3 border-b border-[#2E3440] p-5">
          <LogoMark className="h-10 w-[60px]" testid="desk-logo" />
          <div className="leading-tight"><p className="font-display text-lg font-bold text-white">Editorial Desk</p><p className="font-mono text-[0.55rem] uppercase tracking-[0.25em] text-[#F2B705]">Eagle Mining Eye</p></div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(([to, label, I, end]) => (
            <NavLink key={to} to={to} end={end} data-testid={`desk-nav-${label.toLowerCase().replace(/\s/g, "-")}`}
              className={({ isActive }) => `flex items-center gap-3 rounded-sm px-3 py-2.5 text-sm transition-colors ${isActive ? "bg-[#F2B705] font-medium text-[#121417]" : "text-[#A8B0BA] hover:bg-[#1C2026] hover:text-white"}`}>
              <I className="h-4 w-4" />{label}
            </NavLink>
          ))}
          <a href={SITE_URL} target="_blank" rel="noreferrer" data-testid="desk-view-site" className="flex items-center gap-3 rounded-sm px-3 py-2.5 text-sm text-[#A8B0BA] hover:bg-[#1C2026] hover:text-white"><Globe className="h-4 w-4" />View public site</a>
        </nav>
        <SyncStatus online={online} />
        <div className="space-y-3 border-t border-[#2E3440] p-4">
          <div className="min-w-0"><p className="truncate text-sm text-white">{user.name}</p><p className="truncate text-[0.7rem] text-[#8A847A]">{user.email}</p><p className="font-mono text-[0.55rem] uppercase tracking-[0.2em] text-[#F2B705]" data-testid="desk-user-role">{roleLabel(user.role)}</p></div>
          <button onClick={signOut} data-testid="desk-logout-button"
            className="flex w-full items-center justify-center gap-2 rounded-sm border border-[#F2B705]/60 px-3 py-2 text-sm font-medium text-[#F2B705] transition-colors hover:bg-[#F2B705] hover:text-[#121417]">
            <LogOut className="h-4 w-4" />Log out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 bg-[#121417] md:hidden" data-testid="desk-mobile-header">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <LogoMark className="h-8 w-12 shrink-0" />
              <div className="min-w-0 leading-tight"><p className="truncate text-sm text-white">{user.name}</p><p className="font-mono text-[0.55rem] uppercase tracking-[0.2em] text-[#F2B705]">{roleLabel(user.role)}</p></div>
            </div>
            <button onClick={signOut} data-testid="desk-mobile-logout-button"
              className="flex shrink-0 items-center gap-1.5 rounded-sm border border-[#F2B705]/60 px-3 py-1.5 text-xs font-medium text-[#F2B705] active:bg-[#F2B705] active:text-[#121417]">
              <LogOut className="h-3.5 w-3.5" />Log out
            </button>
          </div>
          <nav className="flex gap-4 overflow-x-auto border-t border-[#2E3440] px-4 py-2.5 no-scrollbar">
            {navItems.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => `whitespace-nowrap text-xs ${isActive ? "font-medium text-[#F2B705]" : "text-[#A8B0BA]"}`}>{label}</NavLink>
            ))}
          </nav>
        </div>
        {!online && <div className="bg-red-900 px-6 py-2 text-center text-xs text-red-100" data-testid="desk-offline-banner">You are offline. You can keep writing; drafts are saved on this device and will sync when you reconnect.</div>}
        <main className="flex-1 p-5 lg:p-10"><PromptProvider><Outlet context={{ online }} /></PromptProvider></main>
      </div>
    </div>
  );
}
