import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { errMsg, mediaUrl, SITE_URL } from "@/lib/api";
import { initials } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { deskApi } from "./deskApi";
import MediaPicker from "./MediaPicker";

const inputCls = "h-11 w-full border border-[#DDD6C9] bg-white px-3 text-sm focus:border-[#121417] focus:outline-none";
const Label = ({ children }) => <span className="mb-1.5 block font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]">{children}</span>;
const empty = { name: "", title: "", photo: "", phone: "", email: "", education: [] };

const Photo = ({ m, className }) => (
  <div className={`relative overflow-hidden bg-[#1C2026] ${className}`}>
    {m.photo ? <img src={mediaUrl(m.photo)} alt={m.name} className="absolute inset-0 h-full w-full object-cover" />
      : <span className="absolute inset-0 flex items-center justify-center font-display text-2xl font-bold text-[#F2B705]">{initials(m.name) || "?"}</span>}
  </div>
);

/** Add / edit one public profile: photo, name, job title, contact details, education. */
const MemberDialog = ({ member, onClose, onSaved }) => {
  const [f, setF] = useState(empty);
  const [edu, setEdu] = useState("");
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (member) { setF({ ...empty, ...member }); setEdu((member.education || []).join("\n")); } }, [member]);

  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, education: edu.split("\n").map((s) => s.trim()).filter(Boolean) };
    try {
      if (member.id) await deskApi.put(`/admin/team/${member.id}`, body); else await deskApi.post("/admin/team", body);
      toast.success(`${body.name} ${member.id ? "updated" : "added"}. The About page now shows the change.`);
      onSaved();
    } catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" data-testid="team-member-dialog">
        <DialogHeader><DialogTitle className="font-display text-3xl">{member?.id ? `Edit ${member.name}` : "Add team member"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-5 sm:grid-cols-[180px_1fr]">
          <div className="space-y-2">
            <Label>Photo</Label>
            <div className="relative">
              <Photo m={f} className="aspect-[4/5] w-full" />
              {f.photo && <button type="button" onClick={() => setF({ ...f, photo: "" })} aria-label="Remove photo" className="absolute right-2 top-2 rounded-full bg-black/70 p-1 text-white"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <button type="button" onClick={() => setPick(true)} data-testid="team-photo-pick" className="flex w-full items-center justify-center gap-2 border border-[#121417] px-3 py-2 text-xs"><ImagePlus className="h-4 w-4" />{f.photo ? "Change photo" : "Upload / choose photo"}</button>
            <p className="text-[0.65rem] leading-snug text-[#8A847A]">Portrait (4:5) photos look best. Shown in black & white until hovered.</p>
          </div>
          <div className="space-y-3">
            <label className="block"><Label>Full name *</Label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="team-name" className={inputCls} /></label>
            <label className="block"><Label>Job title</Label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Founder & Editor" data-testid="team-title" className={inputCls} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><Label>Phone</Label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="063 044 5099" data-testid="team-phone" className={inputCls} /></label>
              <label className="block"><Label>Email</Label><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="team-email" className={inputCls} /></label>
            </div>
            <label className="block"><Label>Education (one per line)</Label>
              <textarea value={edu} onChange={(e) => setEdu(e.target.value)} rows={5} placeholder={"BA Journalism\nBA Honours Journalism, University of Johannesburg"} data-testid="team-education" className="w-full border border-[#DDD6C9] bg-white px-3 py-2 text-sm focus:border-[#121417] focus:outline-none" /></label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="border border-[#DDD6C9] px-4 py-2 text-sm">Cancel</button>
              <button disabled={busy} data-testid="team-save" className="bg-[#121417] px-5 py-2 text-sm text-[#F2B705] disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
            </div>
          </div>
        </form>
        <MediaPicker open={pick} onClose={() => setPick(false)} onPick={(m) => { setF((x) => ({ ...x, photo: m.url })); setPick(false); }} />
      </DialogContent>
    </Dialog>
  );
};

export default function TeamProfiles() {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const load = useCallback(() => { deskApi.get("/admin/team").then((r) => setItems(r.data)).catch((e) => toast.error(errMsg(e))); }, []);
  useEffect(() => { load(); }, [load]);

  const move = async (i, dir) => {
    const ids = items.map((m) => m.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    try { const r = await deskApi.post("/admin/team/reorder", { ids }); setItems(r.data); } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (m) => {
    try { await deskApi.delete(`/admin/team/${m.id}`); toast.success(`${m.name} removed from the About page`); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="space-y-4 border border-[#DDD6C9] bg-white p-6" data-testid="team-profiles">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-semibold">Public team profiles</p>
          <p className="text-sm text-[#5b574f]">Shown in “Our team” on the <a href={`${SITE_URL}/about`} target="_blank" rel="noreferrer" className="underline">About page</a>, in this order.</p></div>
        <button onClick={() => setEditing({ ...empty })} data-testid="team-add" className="flex items-center gap-2 bg-[#121417] px-4 py-2.5 text-sm text-[#F2B705]"><Plus className="h-4 w-4" />Add team member</button>
      </div>
      {!items && <p className="text-sm text-[#8A847A]">Loading…</p>}
      {items?.length === 0 && <p className="text-sm text-[#8A847A]" data-testid="team-empty">No team profiles. The “Our team” section is hidden until you add one.</p>}
      <ul className="divide-y divide-[#F3EFE6]">
        {items?.map((m, i) => (
          <li key={m.id} className="flex items-center gap-4 py-3" data-testid={`team-member-${m.id}`}>
            <Photo m={m} className="h-16 w-14 shrink-0" />
            <div className="min-w-0 flex-1"><p className="font-medium">{m.name}</p><p className="truncate text-xs text-[#8A847A]">{m.title}{m.email ? ` · ${m.email}` : ""}</p></div>
            <div className="flex items-center gap-1">
              <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up" className="rounded p-1.5 hover:bg-[#EEE8DC] disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down" title="Move down" className="rounded p-1.5 hover:bg-[#EEE8DC] disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`} title="Edit" data-testid={`team-edit-${m.id}`} className="rounded p-1.5 hover:bg-[#EEE8DC]"><Pencil className="h-4 w-4" /></button>
              <button onClick={() => setConfirm(m)} aria-label={`Remove ${m.name}`} title="Remove" data-testid={`team-delete-${m.id}`} className="rounded p-1.5 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </div>
          </li>
        ))}
      </ul>
      <MemberDialog member={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {confirm?.name} from the About page?</AlertDialogTitle>
          <AlertDialogDescription>Their public profile is deleted. This does not affect any desk login they have.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="bg-red-700" data-testid="team-delete-confirm" onClick={() => { remove(confirm); setConfirm(null); }}>Remove</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
