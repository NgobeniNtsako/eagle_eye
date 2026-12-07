import { useState } from "react";
import { Navigate, useNavigate, useSearchParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";
import { errMsg } from "@/lib/api";
import { LogoMark } from "@/components/site/Logo";
import { useAuth } from "./auth";
import { useDeskManifest, useSeo } from "@/lib/useSeo";
import { deskApi } from "./deskApi";

const Field = ({ label, ...p }) => (
  <label className="block"><span className="font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#A8B0BA]">{label}</span>
    <input {...p} className="mt-2 h-12 w-full border border-[#2E3440] bg-[#1C2026] px-4 text-white placeholder:text-[#5b574f] focus:border-[#F2B705] focus:outline-none" /></label>
);

const Shell = ({ children, title }) => (
  <div className="relative flex min-h-screen items-center justify-center bg-[#0d0f11] px-5 ee-grain">
    <div className="relative w-full max-w-md">
      <div className="mb-10 flex flex-col items-center text-center">
        <LogoMark className="h-28 w-[170px]" testid="desk-login-logo" />
        <p className="mt-6 font-display text-3xl font-bold text-white">Eagle Mining Eye Editorial Desk</p>
        <p className="mt-1 font-mono text-[0.62rem] uppercase tracking-[0.3em] text-[#F2B705]">{title}</p>
      </div>
      <div className="border border-[#2E3440] bg-[#121417] p-8">{children}</div>
    </div>
  </div>
);

export function Login() {
  useSeo({ title: "Editorial Desk", description: "Private newsroom publishing desk.", robots: "noindex, nofollow" });
  useDeskManifest();
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (user) return <Navigate to="/desk" replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      if (mode === "login") { await login(f.email, f.password); nav("/desk"); }
      else { const r = await deskApi.post("/auth/forgot-password", { email: f.email }); toast.success(r.data.message); setMode("login"); }
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <Shell title={mode === "login" ? "Owner sign in" : "Password recovery"}>
      <form onSubmit={submit} className="space-y-5" data-testid="desk-login-form">
        <Field label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="login-email-input" />
        {mode === "login" && <Field label="Password" type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} data-testid="login-password-input" />}
        {err && <p className="text-sm text-red-400" data-testid="login-error">{err}</p>}
        <button disabled={busy} data-testid="login-submit-button" className="flex h-12 w-full items-center justify-center gap-2 bg-[#F2B705] font-mono text-xs font-medium uppercase tracking-[0.25em] text-[#121417] hover:bg-[#ffcb2b] disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}{mode === "login" ? "Sign in" : "Send reset link"}
        </button>
        <button type="button" onClick={() => { setMode(mode === "login" ? "forgot" : "login"); setErr(""); }} data-testid="login-toggle-forgot" className="w-full text-center text-xs text-[#A8B0BA] hover:text-[#F2B705]">
          {mode === "login" ? "Forgot your password?" : "Back to sign in"}
        </button>
      </form>
    </Shell>
  );
}

export function ResetPassword() {
  useSeo({ title: "Editorial Desk", description: "Private newsroom publishing desk.", robots: "noindex, nofollow" });
  useDeskManifest();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== pw2) return toast.error("Passwords do not match");
    setBusy(true);
    try { await deskApi.post("/auth/reset-password", { token: params.get("token"), password: pw }); toast.success("Password updated. Please sign in."); nav("/desk/login"); }
    catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="space-y-5" data-testid="reset-form">
        <Field label="New password (min 8 chars)" type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} data-testid="reset-password-input" />
        <Field label="Confirm password" type="password" required value={pw2} onChange={(e) => setPw2(e.target.value)} data-testid="reset-password-confirm-input" />
        <button disabled={busy} data-testid="reset-submit-button" className="h-12 w-full bg-[#F2B705] font-mono text-xs uppercase tracking-[0.25em] text-[#121417] disabled:opacity-60">{busy ? "Saving…" : "Update password"}</button>
        <Link to="/desk/login" className="block text-center text-xs text-[#A8B0BA]">Back to sign in</Link>
      </form>
    </Shell>
  );
}
