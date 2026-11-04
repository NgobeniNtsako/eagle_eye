import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Film, Loader2, Upload } from "lucide-react";
import { errMsg, mediaUrl } from "@/lib/api";
import { fmtBytes } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deskApi } from "./deskApi";

export async function uploadFiles(files, onDone) {
  const out = [];
  for (const f of files) {
    const fd = new FormData(); fd.append("file", f);
    try { const r = await deskApi.post("/admin/media", fd); out.push(r.data); toast.success(`Uploaded ${f.name} to cloud storage`); }
    catch (e) { toast.error(`${f.name}: ${errMsg(e)}`); }
  }
  onDone?.(out);
  return out;
}

export const MediaThumb = ({ m, className = "" }) => m.kind === "image"
  ? <img src={mediaUrl(m.url)} alt={m.alt || m.filename} loading="lazy" className={`h-full w-full object-cover ${className}`} />
  : <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-[#1C2026] text-[#A8B0BA] ${className}`}>{m.kind === "video" ? <Film className="h-8 w-8" /> : <FileText className="h-8 w-8" />}<span className="px-2 text-center text-[0.65rem]">{m.filename}</span></div>;

export default function MediaPicker({ open, onClose, onPick, kind = "image" }) {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef();
  const load = () => deskApi.get("/admin/media", { params: { kind, q } }).then((r) => setItems(r.data)).catch((e) => { setItems([]); toast.error(errMsg(e)); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) load(); }, [open, q]);
  const upload = async (files) => { setBusy(true); const up = await uploadFiles([...files]); setBusy(false); if (up[0]) onPick(up[0]); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl" data-testid="media-picker">
        <DialogHeader><DialogTitle className="font-display text-2xl">Choose {kind === "image" ? "an image" : "a file"}</DialogTitle></DialogHeader>
        <div className="flex gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search media…" data-testid="media-picker-search" className="h-10 flex-1 border border-[#DDD6C9] px-3 text-sm" />
          <input ref={input} type="file" hidden accept={kind === "image" ? "image/*" : undefined} onChange={(e) => upload(e.target.files)} data-testid="media-picker-file-input" />
          <button onClick={() => input.current.click()} disabled={busy} data-testid="media-picker-upload" className="flex items-center gap-2 bg-[#121417] px-4 text-sm text-[#F2B705] disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload new</button>
        </div>
        <div className="grid max-h-[55vh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-4">
          {!items && <p className="col-span-full p-8 text-center text-sm text-[#8A847A]">Loading…</p>}
          {items?.length === 0 && <p className="col-span-full p-8 text-center text-sm text-[#8A847A]">No media yet. Upload your first file.</p>}
          {items?.map((m) => (
            <button key={m.id} onClick={() => onPick(m)} data-testid={`media-pick-${m.id}`} className="group relative aspect-square overflow-hidden border border-[#DDD6C9] hover:ring-2 hover:ring-[#F2B705]">
              <MediaThumb m={m} /><span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-left text-[0.6rem] text-white">{m.filename} · {fmtBytes(m.size)}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
