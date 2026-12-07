import { useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext, useParams } from "react-router-dom";
import { toast } from "sonner";
import { GitCommit, ImagePlus, Save, History, X, CloudOff, Lock } from "lucide-react";
import { absolutizeHtml, errMsg, mediaUrl } from "@/lib/api";
import { CATEGORIES, artCats } from "@/lib/categories";
import { fmtAgo } from "@/lib/format";
import { Switch } from "@/components/ui/switch";
import { BrandLoader } from "@/components/site/BrandLoader";
import { deskApi, isNetworkError } from "./deskApi";
import { getLocal, pushArticle, removeLocal, saveLocal } from "./offline";
import RichEditor from "./RichEditor";
import MediaPicker from "./MediaPicker";
import CommitDialog from "./CommitDialog";
import { canPublish, useAuth } from "./auth";

const blank = (cid) => ({ client_id: cid, title: "", subtitle: "", content_html: "", featured_image: "", featured_image_alt: "", featured_image_caption: "",
  category: "news", categories: ["news"], tags: [], author_name: "Lucky Mhlongo", seo_title: "", seo_description: "", published_at: null, featured: false, status: "draft" });
const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const Label = ({ children }) => <span className="mb-1.5 block font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]">{children}</span>;
const inputCls = "w-full border border-[#DDD6C9] bg-white px-3 py-2 text-sm focus:border-[#121417] focus:outline-none";

/** Tick any number of categories; the first ticked one is the main section (badge, "Back to…" link). */
const CategoryPicker = ({ value, onChange, disabled }) => {
  const toggle = (slug) => {
    if (value.includes(slug)) { if (value.length > 1) onChange(value.filter((s) => s !== slug)); }
    else onChange([...value, slug]);
  };
  const makeMain = (slug) => onChange([slug, ...value.filter((s) => s !== slug)]);
  return (
    <div data-testid="editor-category-picker">
      <Label>Categories * <span className="normal-case tracking-normal">(tick all that apply)</span></Label>
      <ul className="divide-y divide-[#F3EFE6] border border-[#DDD6C9]">
        {CATEGORIES.map((c) => {
          const on = value.includes(c.slug);
          const main = value[0] === c.slug;
          return (
            <li key={c.slug} className={`flex items-center gap-2 px-3 py-1.5 text-sm ${on ? "bg-[#FFF8E1]" : ""}`}>
              <label className="flex flex-1 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={on} disabled={disabled || (on && value.length === 1)} onChange={() => toggle(c.slug)} data-testid={`editor-category-${c.slug}`} className="accent-[#121417]" />
                {c.name}
              </label>
              {main && <span className="font-mono text-[0.55rem] uppercase tracking-[0.15em] text-[#C99400]">★ Main</span>}
              {on && !main && !disabled && <button type="button" onClick={() => makeMain(c.slug)} data-testid={`editor-category-main-${c.slug}`} className="font-mono text-[0.55rem] uppercase tracking-[0.15em] text-[#8A847A] hover:text-[#121417]">Make main</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const Revisions = ({ id }) => {
  const [list, setList] = useState(null);
  useEffect(() => { if (id) deskApi.get(`/admin/articles/${id}/revisions`).then((r) => setList(r.data)).catch(() => setList([])); }, [id]);
  if (!id) return null;
  return (
    <div className="border border-[#DDD6C9] bg-white p-4" data-testid="editor-revisions">
      <p className="mb-2 flex items-center gap-2 font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]"><History className="h-3.5 w-3.5" />Revision history</p>
      {(list || []).slice(0, 8).map((r) => <p key={r.id} className="text-xs text-[#5b574f]">v{r.version} · <span className="uppercase">{r.action}</span> · {fmtAgo(r.created_at)}</p>)}
      {list?.length === 0 && <p className="text-xs text-[#8A847A]">No revisions yet.</p>}
    </div>
  );
};

export default function Editor() {
  const { key } = useParams();
  const nav = useNavigate();
  const { online } = useOutletContext();
  const { user } = useAuth();
  const publisher = canPublish(user);
  const [a, setA] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pick, setPick] = useState(false);
  const [commit, setCommit] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const timer = useRef();

  useEffect(() => {
    if (key === "new") { nav(`/desk/editor/${crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`}`, { replace: true }); return; }
    setA(null); setDirty(false);
    const local = getLocal(key);
    if (local) { setA({ ...local, categories: artCats(local) }); setDirty(!!local.pending); return; }
    deskApi.get(`/admin/articles/${key}`).then((r) => setA({ ...r.data, categories: artCats(r.data), client_id: r.data.client_id || r.data.id, content_html: absolutizeHtml(r.data.content_html) }))
      .catch((e) => { if (e?.response?.status === 404 || isNetworkError(e)) setA(blank(key)); else toast.error(errMsg(e)); });
  }, [key, nav]);

  useEffect(() => {
    const onSynced = (e) => {
      if (!a || e.detail.client_id !== a.client_id) return;
      const s = e.detail.article;
      setA((prev) => ({ ...prev, ...s, content_html: prev.content_html, pending: undefined })); setDirty(false);
      if (key !== s.id) nav(`/desk/editor/${s.id}`, { replace: true });
    };
    window.addEventListener("ee-synced", onSynced);
    return () => window.removeEventListener("ee-synced", onSynced);
  }, [a, key, nav]);

  const live = a?.status === "published" || a?.status === "scheduled";
  const locked = live && !publisher; // editors can't change what's on the live site

  const set = (patch) => {
    if (locked) return;
    setA((prev) => {
      const next = { ...prev, ...patch, pending: prev.pending === "publish" ? "publish" : "draft" };
      clearTimeout(timer.current);
      timer.current = setTimeout(() => saveLocal(next), 600);
      return next;
    });
    setDirty(true);
  };

  const saveDraft = async () => {
    clearTimeout(timer.current);
    setSaving(true);
    if (!online) { saveLocal({ ...a, pending: a.pending || "draft" }); setSaving(false); return toast("Saved on this device. It will sync when you're back online.", { icon: <CloudOff className="h-4 w-4" /> }); }
    try {
      const saved = await pushArticle(a, "draft");
      removeLocal(a.client_id);
      setA({ ...a, ...saved, content_html: a.content_html, pending: undefined }); setDirty(false);
      toast.success(saved.status === "published" ? "Changes saved to the live article" : "Draft saved to the server");
      if (key !== saved.id) nav(`/desk/editor/${saved.id}`, { replace: true });
    } catch (e) {
      saveLocal({ ...a, pending: "draft" });
      toast.error(isNetworkError(e) ? "Connection problem. Draft kept on this device." : errMsg(e));
    } finally { setSaving(false); }
  };

  const addTag = (e) => {
    if (e.key !== "Enter" && e.key !== ",") return;
    e.preventDefault();
    const t = tagInput.trim().replace(/,$/, "");
    if (t && !a.tags.includes(t)) set({ tags: [...a.tags, t] });
    setTagInput("");
  };

  if (!a) return <BrandLoader label="Opening article" />;
  return (
    <div data-testid="desk-editor">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${live ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-700"}`} data-testid="editor-status">{a.status || "draft"}</span>
          <span className="font-mono text-[0.65rem] text-[#8A847A]" data-testid="editor-save-state">{dirty ? (a.pending === "publish" ? "Queued to publish · saved locally" : "Unsaved changes · autosaved locally") : "All changes saved"}</span>
        </div>
        <div className="flex items-center gap-2">
          {!locked && <button onClick={saveDraft} disabled={saving} data-testid="editor-save-draft" className="flex items-center gap-2 border border-[#121417] bg-white px-4 py-2.5 text-sm hover:bg-[#FAF8F3] disabled:opacity-50"><Save className="h-4 w-4" />{saving ? "Saving…" : live ? "Save changes" : "Save draft"}</button>}
          {publisher
            ? <button onClick={() => setCommit(true)} data-testid="editor-commit-publish" className="flex items-center gap-2 bg-[#F2B705] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#121417] shadow-[0_6px_0_#121417] transition-transform hover:-translate-y-0.5 active:translate-y-1 active:shadow-none"><GitCommit className="h-4 w-4" />Commit & Publish</button>
            : !locked && <span className="max-w-[220px] text-xs text-[#8A847A]" data-testid="editor-publish-note">Save your draft. An admin will review and publish it.</span>}
        </div>
      </div>
      {locked && <div className="mb-6 flex items-center gap-2 border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="editor-locked"><Lock className="h-4 w-4 shrink-0" />This article is live. Only an admin can change it, so it is read-only for you.</div>}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <textarea value={a.title} onChange={(e) => set({ title: e.target.value })} rows={2} placeholder="Headline" data-testid="editor-title-input" className="w-full resize-none bg-transparent font-display text-4xl font-bold leading-tight placeholder:text-[#CFC6B5] focus:outline-none sm:text-5xl" />
          <textarea value={a.subtitle} onChange={(e) => set({ subtitle: e.target.value })} rows={2} placeholder="Subtitle or summary" data-testid="editor-subtitle-input" className="w-full resize-none bg-transparent font-read text-xl text-[#5b574f] placeholder:text-[#CFC6B5] focus:outline-none" />
          <RichEditor key={a.client_id} initial={a.content_html} onChange={(h) => set({ content_html: h })} online={online} editable={!locked} />
        </div>
        <aside className="space-y-4">
          <div className="space-y-4 border border-[#DDD6C9] bg-white p-4">
            <CategoryPicker value={a.categories} onChange={(cats) => set({ categories: cats, category: cats[0] })} disabled={locked} />
            <label className="block"><Label>Author *</Label><input value={a.author_name} onChange={(e) => set({ author_name: e.target.value })} data-testid="editor-author-input" className={inputCls} /></label>
            <label className="block"><Label>Publication date (future = scheduled)</Label><input type="datetime-local" value={toLocalInput(a.published_at)} onChange={(e) => set({ published_at: e.target.value ? new Date(e.target.value).toISOString() : null })} data-testid="editor-date-input" className={inputCls} /></label>
            <div className="flex items-center justify-between"><span className="text-sm">Featured on homepage</span><Switch checked={a.featured} onCheckedChange={(v) => set({ featured: v })} data-testid="editor-featured-switch" /></div>
          </div>
          <div className="space-y-3 border border-[#DDD6C9] bg-white p-4">
            <Label>Featured image *</Label>
            {a.featured_image ? (
              <div className="relative"><img src={mediaUrl(a.featured_image)} alt="" className="aspect-[16/10] w-full object-cover" data-testid="editor-featured-preview" />
                <button onClick={() => set({ featured_image: "" })} data-testid="editor-featured-remove" className="absolute right-2 top-2 rounded-full bg-black/70 p-1 text-white"><X className="h-3.5 w-3.5" /></button></div>
            ) : (
              <button onClick={() => setPick(true)} disabled={!online} data-testid="editor-featured-pick" className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 border-2 border-dashed border-[#CFC6B5] text-sm text-[#8A847A] hover:border-[#121417] disabled:opacity-50"><ImagePlus className="h-6 w-6" />{online ? "Choose or upload image" : "Connect to add images"}</button>
            )}
            {a.featured_image && <button onClick={() => setPick(true)} disabled={!online} className="text-xs underline" data-testid="editor-featured-change">Change image</button>}
            <input value={a.featured_image_alt} onChange={(e) => set({ featured_image_alt: e.target.value })} placeholder="Alt text (for accessibility & SEO)" data-testid="editor-featured-alt" className={inputCls} />
            <input value={a.featured_image_caption} onChange={(e) => set({ featured_image_caption: e.target.value })} placeholder="Caption / photo credit" data-testid="editor-featured-caption" className={inputCls} />
          </div>
          <div className="space-y-2 border border-[#DDD6C9] bg-white p-4">
            <Label>Tags</Label>
            <div className="flex flex-wrap gap-1.5">{a.tags.map((t) => <span key={t} className="flex items-center gap-1 bg-[#F4F1EA] px-2 py-0.5 text-xs">#{t}<button onClick={() => set({ tags: a.tags.filter((x) => x !== t) })} aria-label={`Remove ${t}`}><X className="h-3 w-3" /></button></span>)}</div>
            <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={addTag} placeholder="Type a tag and press Enter" data-testid="editor-tag-input" className={inputCls} />
          </div>
          <div className="space-y-3 border border-[#DDD6C9] bg-white p-4">
            <Label>Search engine (SEO)</Label>
            <input value={a.seo_title} onChange={(e) => set({ seo_title: e.target.value })} placeholder="SEO title (defaults to headline)" maxLength={120} data-testid="editor-seo-title" className={inputCls} />
            <p className="text-right font-mono text-[0.6rem] text-[#8A847A]">{a.seo_title.length}/60 recommended</p>
            <textarea value={a.seo_description} onChange={(e) => set({ seo_description: e.target.value })} rows={3} maxLength={300} placeholder="SEO description (defaults to subtitle)" data-testid="editor-seo-description" className={inputCls} />
            <p className="text-right font-mono text-[0.6rem] text-[#8A847A]">{a.seo_description.length}/160 recommended</p>
          </div>
          <Revisions id={a.id} />
        </aside>
      </div>
      <MediaPicker open={pick} onClose={() => setPick(false)} onPick={(m) => { set({ featured_image: m.url, featured_image_alt: a.featured_image_alt || m.alt || a.title }); setPick(false); }} />
      <CommitDialog open={commit} onClose={() => setCommit(false)} article={a} online={online}
        onPublished={(p) => { setA({ ...a, ...p, content_html: a.content_html, pending: undefined }); setDirty(false); if (key !== p.id) nav(`/desk/editor/${p.id}`, { replace: true }); }} />
    </div>
  );
}
