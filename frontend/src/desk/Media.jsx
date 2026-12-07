import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Search, Trash2, UploadCloud } from "lucide-react";
import { errMsg, mediaUrl } from "@/lib/api";
import { fmtBytes, fmtDate } from "@/lib/format";
import { deskApi } from "./deskApi";
import { MediaThumb, uploadFiles } from "./MediaPicker";
import { PageHead } from "./Dashboard";
import { useConfirm } from "./PromptDialog";

export default function Media() {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef();
  const confirm = useConfirm();
  const load =() => deskApi.get("/admin/media", { params: { q, kind: kind || undefined } }).then((r) => setItems(r.data)).catch((e) => { setItems([]); toast.error(errMsg(e)); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [q, kind]);
  const upload = async (files) => { if (!files.length) return; setBusy(true); await uploadFiles([...files]); setBusy(false); load(); };
  const del = async (m) => {
    if (!(await confirm({ title: `Delete ${m.filename}?`, message: "It will be removed from cloud storage permanently.", confirmLabel: "Delete", danger: true }))) return;
    try { await deskApi.delete(`/admin/media/${m.id}`); toast.success("Deleted"); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const total = (items || []).reduce((s, m) => s + m.size, 0);
  return (
    <div data-testid="desk-media">
      <PageHead kicker="Cloudflare R2 storage" title="Media library" />
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        onClick={() => input.current.click()} data-testid="media-dropzone"
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed p-10 text-center transition-colors ${drag ? "border-[#F2B705] bg-[#FFF8E1]" : "border-[#CFC6B5] bg-white hover:border-[#121417]"}`}>
        {busy ? <Loader2 className="h-8 w-8 animate-spin text-[#C99400]" /> : <UploadCloud className="h-8 w-8 text-[#C99400]" />}
        <p className="font-medium">{busy ? "Uploading to cloud storage…" : "Drop images, videos or documents here, or click to browse"}</p>
        <p className="text-xs text-[#8A847A]">Images up to 15MB · Videos (MP4/WebM/MOV) up to 200MB · PDF, Word, Excel, PowerPoint up to 30MB</p>
        <input ref={input} type="file" multiple hidden onChange={(e) => upload(e.target.files)} data-testid="media-file-input" />
      </div>
      <div className="my-6 flex flex-wrap items-center gap-3">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847A]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by filename…" data-testid="media-search-input" className="h-10 w-full border border-[#DDD6C9] bg-white pl-9 text-sm" /></div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} data-testid="media-kind-filter" className="h-10 border border-[#DDD6C9] bg-white px-3 text-sm"><option value="">All types</option><option value="image">Images</option><option value="video">Videos</option><option value="document">Documents</option></select>
        <span className="font-mono text-xs text-[#8A847A]" data-testid="media-usage">{items?.length || 0} files · {fmtBytes(total)} used</span>
      </div>
      {items?.length === 0 && <p className="py-16 text-center text-[#8A847A]" data-testid="media-empty">No media found.</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {items?.map((m) => (
          <div key={m.id} className="group overflow-hidden border border-[#DDD6C9] bg-white" data-testid={`media-item-${m.id}`}>
            <div className="aspect-square"><MediaThumb m={m} /></div>
            <div className="p-3"><p className="truncate text-xs font-medium">{m.filename}</p><p className="font-mono text-[0.6rem] text-[#8A847A]">{fmtBytes(m.size)} · {fmtDate(m.created_at)}</p>
              <div className="mt-2 flex gap-2">
                <button onClick={() => { navigator.clipboard?.writeText(mediaUrl(m.url)); toast.success("URL copied"); }} data-testid={`media-copy-${m.id}`} className="flex items-center gap-1 text-xs text-[#5b574f] hover:text-[#121417]"><Copy className="h-3 w-3" />Copy URL</button>
                <button onClick={() => del(m)} data-testid={`media-delete-${m.id}`} className="ml-auto flex items-center gap-1 text-xs text-red-700"><Trash2 className="h-3 w-3" />Delete</button>
              </div></div>
          </div>
        ))}
      </div>
    </div>
  );
}
