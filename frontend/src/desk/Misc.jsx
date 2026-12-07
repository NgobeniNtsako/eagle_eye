import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, KeyRound } from "lucide-react";
import { BACKEND, errMsg } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { deskApi, TOKEN_KEY } from "./deskApi";
import { PageHead } from "./Dashboard";

const download = (name, content, type) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
};

export function Subscribers() {
  const [items, setItems] = useState(null);
  useEffect(() => { deskApi.get("/admin/subscribers").then((r) => setItems(r.data)).catch((e) => toast.error(errMsg(e))); }, []);
  const csv = () => download("eagle-mining-eye-subscribers.csv", "email,name,subscribed\n" + items.map((s) => `${s.email},${s.name || ""},${s.created_at}`).join("\n"), "text/csv");
  return (
    <div data-testid="desk-subscribers">
      <PageHead kicker="Newsletter" title="Subscribers">{items?.length > 0 && <button onClick={csv} data-testid="subscribers-export" className="flex items-center gap-2 border border-[#121417] px-4 py-2 text-sm"><Download className="h-4 w-4" />Export CSV</button>}</PageHead>
      <div className="border border-[#DDD6C9] bg-white">
        {items?.length === 0 && <p className="p-10 text-center text-[#8A847A]" data-testid="subscribers-empty">No subscribers yet.</p>}
        {items?.map((s) => <div key={s.id} className="flex justify-between border-b border-[#F3EFE6] px-5 py-3 text-sm"><span>{s.email}</span><span className="text-[#8A847A]">{fmtDate(s.created_at)}</span></div>)}
      </div>
    </div>
  );
}

export function Settings() {
  const [f, setF] = useState({ current_password: "", new_password: "" });
  const [busy, setBusy] = useState(false);
  const change = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await deskApi.post("/auth/change-password", f); if (r.data.token) localStorage.setItem(TOKEN_KEY, r.data.token); toast.success("Password changed. Other sessions have been signed out."); setF({ current_password: "", new_password: "" }); }
    catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  };
  const backup = async () => {
    try { const r = await deskApi.get("/admin/export"); download(`eagle-mining-eye-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r.data, null, 2), "application/json"); toast.success("Backup downloaded"); }
    catch (ex) { toast.error(errMsg(ex)); }
  };
  return (
    <div className="max-w-2xl space-y-8" data-testid="desk-settings">
      <PageHead kicker="Account & system" title="Settings" />
      <form onSubmit={change} className="space-y-4 border border-[#DDD6C9] bg-white p-6">
        <p className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4" />Change password</p>
        <input type="password" required placeholder="Current password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} data-testid="settings-current-password" className="h-11 w-full border border-[#DDD6C9] px-3" />
        <input type="password" required minLength={8} placeholder="New password (min 8 characters)" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} data-testid="settings-new-password" className="h-11 w-full border border-[#DDD6C9] px-3" />
        <button disabled={busy} data-testid="settings-change-password-button" className="bg-[#121417] px-5 py-2.5 text-sm text-[#F2B705] disabled:opacity-50">Update password</button>
      </form>
      <div className="space-y-3 border border-[#DDD6C9] bg-white p-6">
        <p className="font-semibold">Backup</p>
        <p className="text-sm text-[#5b574f]">Download a full JSON export of every article (including drafts, archived and deleted) and media metadata.</p>
        <button onClick={backup} data-testid="settings-backup-button" className="flex items-center gap-2 border border-[#121417] px-4 py-2 text-sm"><Download className="h-4 w-4" />Download backup</button>
      </div>
      <div className="border border-[#DDD6C9] bg-white p-6 text-sm"><p className="font-semibold">Connection</p><p className="mt-2 font-mono text-xs text-[#5b574f]">API: {BACKEND}/api</p></div>
    </div>
  );
}
