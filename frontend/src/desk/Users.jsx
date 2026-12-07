import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { errMsg } from "@/lib/api";
import { fmtAgo, fmtDate } from "@/lib/format";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { deskApi } from "./deskApi";
import { PageHead } from "./Dashboard";
import { canPublish, roleLabel, useAuth } from "./auth";
import TeamProfiles from "./TeamProfiles";
import { usePrompt } from "./PromptDialog";

const inputCls = "h-11 w-full border border-[#DDD6C9] bg-white px-3 text-sm focus:border-[#121417] focus:outline-none";
const ROLE_HELP = { admin: "Can publish, unpublish and manage the team.", editor: "Can write and save drafts. An admin publishes them." };
const empty = { name: "", email: "", password: "", role: "editor" };

export default function Users() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const ask = usePrompt();

  const load = useCallback(() => { deskApi.get("/admin/users").then((r) => setItems(r.data)).catch((e) => toast.error(errMsg(e))); }, []);
  useEffect(() => { if (canPublish(user)) load(); }, [load, user]);

  if (!canPublish(user)) return <p className="text-[#5b574f]" data-testid="users-forbidden">Only admins can manage the team.</p>;

  const create = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await deskApi.post("/admin/users", f); toast.success(`${f.name} can now sign in as ${roleLabel(f.role).toLowerCase()}.`); setF(empty); load(); }
    catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  };
  const patch = async (u, body, msg) => {
    try { await deskApi.patch(`/admin/users/${u.id}`, body); toast.success(msg); load(); } catch (ex) { toast.error(errMsg(ex)); }
  };
  const resetPw = async (u) => {
    const pw = await ask({ title: `New password for ${u.name}`, message: "They will be signed out everywhere and must sign in with this password.",
      label: "New password (min 8 characters)", type: "password", minLength: 8, confirmLabel: "Set password" });
    if (pw) patch(u, { password: pw }, `Password updated for ${u.name}`);
  };
  const remove = async (u) => {
    try { await deskApi.delete(`/admin/users/${u.id}`); toast.success(`${u.name} removed`); load(); } catch (ex) { toast.error(errMsg(ex)); }
  };

  return (
    <div className="max-w-4xl space-y-8" data-testid="desk-users">
      <PageHead kicker="People & access" title="Team" />
      <TeamProfiles />
      <div className="pt-4"><h2 className="font-display text-2xl font-bold">Desk logins</h2>
        <p className="mt-1 text-sm text-[#5b574f]">Who can sign in to this Editorial Desk. Separate from the public profiles above.</p></div>
      <form onSubmit={create} className="space-y-4 border border-[#DDD6C9] bg-white p-6" data-testid="users-create-form">
        <p className="flex items-center gap-2 font-semibold"><UserPlus className="h-4 w-4" />Add a login</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input required placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="users-name" className={inputCls} />
          <input required type="email" placeholder="Email (used to sign in)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="users-email" className={inputCls} />
          <input required type="password" minLength={8} autoComplete="new-password" placeholder="Temporary password (min 8)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} data-testid="users-password" className={inputCls} />
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} data-testid="users-role" className={inputCls}>
            <option value="editor">Editor (drafts only)</option><option value="admin">Admin (can publish)</option>
          </select>
        </div>
        <p className="text-xs text-[#8A847A]">{ROLE_HELP[f.role]} Share the password with them privately. They can change it under Settings.</p>
        <button disabled={busy} data-testid="users-create-button" className="bg-[#121417] px-5 py-2.5 text-sm text-[#F2B705] disabled:opacity-50">{busy ? "Adding…" : "Add user"}</button>
      </form>
      <div className="overflow-x-auto border border-[#DDD6C9] bg-white">
        <table className="w-full min-w-[640px] text-sm" data-testid="users-table">
          <thead className="bg-[#FAF8F3] text-left font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]"><tr><th className="px-4 py-3">User</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Last sign-in</th><th /></tr></thead>
          <tbody>
            {!items && <tr><td colSpan={4} className="p-8 text-center text-[#8A847A]">Loading…</td></tr>}
            {items?.map((u) => {
              const fixed = u.role === "owner" || u.id === user.id;
              return (
                <tr key={u.id} className="border-t border-[#F3EFE6]" data-testid={`user-row-${u.id}`}>
                  <td className="px-4 py-3"><p className="font-medium">{u.name}{u.id === user.id && <span className="ml-2 text-xs text-[#8A847A]">(you)</span>}</p><p className="text-xs text-[#8A847A]">{u.email} · added {fmtDate(u.created_at)}</p></td>
                  <td className="px-4 py-3">
                    {fixed ? <span className="inline-flex items-center gap-1 text-xs">{canPublish(u) && <ShieldCheck className="h-3.5 w-3.5 text-[#C99400]" />}{roleLabel(u.role)}</span> : (
                      <select value={u.role} onChange={(e) => patch(u, { role: e.target.value }, `${u.name} is now ${roleLabel(e.target.value).toLowerCase()}`)} data-testid={`user-role-${u.id}`} className="border border-[#DDD6C9] bg-white px-2 py-1 text-xs">
                        <option value="editor">Editor</option><option value="admin">Admin</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#8A847A]">{u.last_login ? fmtAgo(u.last_login) : "Never"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {u.id !== user.id && <button onClick={() => resetPw(u)} title="Set a new password" aria-label="Set a new password" data-testid={`user-reset-${u.id}`} className="rounded p-1.5 hover:bg-[#EEE8DC]"><KeyRound className="h-4 w-4" /></button>}
                      {!fixed && <button onClick={() => setConfirm(u)} title="Remove user" aria-label="Remove user" data-testid={`user-delete-${u.id}`} className="rounded p-1.5 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {confirm?.name}?</AlertDialogTitle>
          <AlertDialogDescription>They will be signed out and can no longer access the Editorial Desk. Articles they wrote are kept.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction data-testid="user-delete-confirm" className="bg-red-700" onClick={() => { remove(confirm); setConfirm(null); }}>Remove user</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
