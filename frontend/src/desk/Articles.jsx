import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { MoreHorizontal, PenSquare, Search, CloudOff } from "lucide-react";
import { errMsg, SITE_URL } from "@/lib/api";
import { CATEGORIES, artCats } from "@/lib/categories";
import { fmtAgo, fmtDate } from "@/lib/format";
import { CatBadge } from "@/components/site/ArticleCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { deskApi } from "./deskApi";
import { useLocalDrafts } from "./offline";
import { canPublish, useAuth } from "./auth";
import { PageHead } from "./Dashboard";

const VIEWS = [["all", "All"], ["published", "Published"], ["drafts", "Drafts"], ["scheduled", "Scheduled"], ["archived", "Archived"], ["deleted", "Recycle bin"]];
const STATUS = { published: "bg-emerald-100 text-emerald-800", draft: "bg-stone-200 text-stone-700", scheduled: "bg-sky-100 text-sky-800", archived: "bg-amber-100 text-amber-800" };

const LocalPanel = () => {
  const local = useLocalDrafts().filter((d) => d.pending);
  if (!local.length) return null;
  return (
    <div className="mb-6 border border-dashed border-[#C99400] bg-[#FFF8E1] p-4" data-testid="local-drafts-panel">
      <p className="flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#7A4E12]"><CloudOff className="h-3.5 w-3.5" />Saved on this device, not yet synchronised</p>
      <ul className="mt-3 space-y-1">{local.map((d) => (
        <li key={d.client_id} className="flex items-center gap-3 text-sm"><Link to={`/desk/editor/${d.client_id}`} className="font-medium underline">{d.title || "Untitled draft"}</Link>
          <span className="font-mono text-[0.6rem] uppercase text-[#7A4E12]">{d.pending === "publish" ? "queued to publish" : "draft"}{d.sync_error ? ` · ${d.sync_error}` : ""}</span></li>
      ))}</ul>
    </div>
  );
};

export default function Articles() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "all";
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [data, setData] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const { user } = useAuth();
  const pub = canPublish(user);
  const isLive = (a) => ["published", "scheduled"].includes(a.status);

  const load = useCallback(() => {
    deskApi.get("/admin/articles", { params: { view, q, category: cat || undefined, limit: 100 } }).then((r) => setData(r.data)).catch((e) => toast.error(errMsg(e)));
  }, [view, q, cat]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const act = async (a, action) => {
    try {
      if (action === "purge") await deskApi.delete(`/admin/articles/${a.id}`);
      else await deskApi.post(`/admin/articles/${a.id}/${action}`);
      toast.success({ publish: "Republished", unpublish: "Unpublished (moved to drafts)", archive: "Archived", delete: "Moved to recycle bin", restore: "Restored", purge: "Permanently deleted" }[action]);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div data-testid="desk-articles">
      <PageHead kicker="Content management" title="Articles">
        <Link to="/desk/editor/new" data-testid="articles-new-button" className="flex items-center gap-2 bg-[#121417] px-4 py-2.5 text-sm text-[#F2B705]"><PenSquare className="h-4 w-4" />New article</Link>
      </PageHead>
      <LocalPanel />
      <div className="mb-4 flex flex-wrap gap-1 border-b border-[#DDD6C9]">
        {VIEWS.map(([k, l]) => (
          <button key={k} onClick={() => setParams({ view: k })} data-testid={`articles-tab-${k}`}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm ${view === k ? "border-[#F2B705] font-semibold" : "border-transparent text-[#8A847A] hover:text-[#121417]"}`}>
            {l} <span className="ml-1 font-mono text-[0.65rem] text-[#8A847A]">{data?.counts?.[k] ?? ""}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847A]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, author, tag…" data-testid="articles-search-input" className="h-10 w-full border border-[#DDD6C9] bg-white pl-9 pr-3 text-sm focus:border-[#121417] focus:outline-none" /></div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} data-testid="articles-category-filter" className="h-10 border border-[#DDD6C9] bg-white px-3 text-sm"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
      </div>
      <div className="overflow-x-auto border border-[#DDD6C9] bg-white">
        <table className="w-full min-w-[760px] text-sm" data-testid="articles-table">
          <thead className="bg-[#FAF8F3] text-left font-mono text-[0.6rem] uppercase tracking-[0.2em] text-[#8A847A]"><tr><th className="px-4 py-3">Headline</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Publish date</th><th className="px-4 py-3">Edited</th><th /></tr></thead>
          <tbody>
            {!data && <tr><td colSpan={6} className="p-8 text-center text-[#8A847A]">Loading…</td></tr>}
            {data?.items.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-[#8A847A]" data-testid="articles-empty">No articles in this view.</td></tr>}
            {data?.items.map((a) => (
              <tr key={a.id} className="border-t border-[#F3EFE6] hover:bg-[#FAF8F3]" data-testid={`article-row-${a.id}`}>
                <td className="max-w-[360px] px-4 py-3"><Link to={`/desk/editor/${a.id}`} className="font-medium hover:underline">{a.title || "Untitled"}</Link>{a.featured && <span className="ml-2 font-mono text-[0.55rem] uppercase text-[#C99400]">★ featured</span>}<p className="truncate text-xs text-[#8A847A]">{a.author_name}</p></td>
                <td className="px-4 py-3"><div className="flex max-w-[220px] flex-wrap gap-1">{artCats(a).map((c) => <CatBadge key={c} slug={c} />)}</div></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs ${a.deleted ? "bg-red-100 text-red-800" : STATUS[a.status]}`}>{a.deleted ? "deleted" : a.status}</span></td>
                <td className="px-4 py-3 text-xs">{fmtDate(a.published_at) || "—"}</td>
                <td className="px-4 py-3 text-xs text-[#8A847A]">{fmtAgo(a.updated_at)}</td>
                <td className="px-4 py-3 text-right">
                  <DropdownMenu><DropdownMenuTrigger data-testid={`article-actions-${a.id}`} className="rounded p-1 hover:bg-[#EEE8DC]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {!a.deleted && <DropdownMenuItem asChild><Link to={`/desk/editor/${a.id}`} data-testid="action-edit">Edit</Link></DropdownMenuItem>}
                      {!a.deleted && a.status === "published" && <DropdownMenuItem onClick={() => window.open(`${SITE_URL}/news/${a.slug}`, "_blank")} data-testid="action-view">View live</DropdownMenuItem>}
                      {pub && !a.deleted && isLive(a) && <DropdownMenuItem onClick={() => act(a, "unpublish")} data-testid="action-unpublish">Unpublish</DropdownMenuItem>}
                      {pub && !a.deleted && ["draft", "archived"].includes(a.status) && <DropdownMenuItem onClick={() => act(a, "publish")} data-testid="action-republish">Publish / Republish</DropdownMenuItem>}
                      {!a.deleted && a.status !== "archived" && (pub || !isLive(a)) && <DropdownMenuItem onClick={() => act(a, "archive")} data-testid="action-archive">Archive</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                      {!a.deleted && (pub || !isLive(a)) && <DropdownMenuItem className="text-red-700" onClick={() => act(a, "delete")} data-testid="action-delete">Move to recycle bin</DropdownMenuItem>}
                      {a.deleted && (pub || !isLive(a)) && <DropdownMenuItem onClick={() => act(a, "restore")} data-testid="action-restore">Restore</DropdownMenuItem>}
                      {a.deleted && <DropdownMenuItem className="text-red-700" onClick={() => setConfirm(a)} data-testid="action-purge">Delete forever</DropdownMenuItem>}
                    </DropdownMenuContent></DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete permanently?</AlertDialogTitle>
          <AlertDialogDescription>“{confirm?.title}” will be removed forever. Revision history is kept for audit, but the article cannot be restored.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel data-testid="purge-cancel">Cancel</AlertDialogCancel><AlertDialogAction data-testid="purge-confirm" className="bg-red-700" onClick={() => { act(confirm, "purge"); setConfirm(null); }}>Delete forever</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
