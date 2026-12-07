import { useState } from "react";
import { CheckCircle2, CircleDashed, Loader2, XCircle, GitCommit, ExternalLink, RotateCcw, CloudOff } from "lucide-react";
import { errMsg, SITE_URL } from "@/lib/api";
import { artCats, catName } from "@/lib/categories";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isNetworkError } from "./deskApi";
import { pushArticle, removeLocal, saveLocal } from "./offline";

const STEPS = [["validate", "Validating article"], ["upload", "Uploading content & media references"], ["process", "Processing on the server"], ["publish", "Publishing to the live site"]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function validateArticle(a) {
  const text = (a.content_html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const e = [];
  if ((a.title || "").trim().length < 5) e.push("Headline must be at least 5 characters");
  if (text.length < 50) e.push("Article body is too short (min 50 characters)");
  if (!artCats(a).length) e.push("Select at least one category");
  if (!a.featured_image) e.push("Add a featured image");
  if (!(a.author_name || "").trim()) e.push("Author is required");
  return e;
}

export default function CommitDialog({ open, onClose, article, online, onPublished }) {
  const [state, setState] = useState({});
  const [phase, setPhase] = useState("review"); // review | running | done | failed | queued
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const errors = validateArticle(article);
  const words = (article.content_html || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const images = ((article.content_html || "").match(/<img/g) || []).length + (article.featured_image ? 1 : 0);
  const catList = (a) => artCats(a).map(catName).join(", ");

  const run = async () => {
    setPhase("running"); setError(""); setState({ validate: "run" });
    await sleep(350);
    if (errors.length) { setState({ validate: "fail" }); setError(errors.join(". ")); return setPhase("failed"); }
    setState({ validate: "ok", upload: "run" });
    if (!online) { saveLocal({ ...article, pending: "publish" }); setState({ validate: "ok", upload: "fail" }); return setPhase("queued"); }
    try {
      const saved = await pushArticle(article, "draft");
      setState({ validate: "ok", upload: "ok", process: "run" }); await sleep(400);
      setState({ validate: "ok", upload: "ok", process: "ok", publish: "run" });
      const pub = await pushArticle({ ...article, id: saved.id }, "publish");
      setState({ validate: "ok", upload: "ok", process: "ok", publish: "ok" });
      removeLocal(article.client_id); setResult(pub); setPhase("done"); onPublished(pub);
    } catch (e) {
      saveLocal({ ...article, pending: "publish" });
      setState((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === "run" ? "fail" : v])));
      setError(isNetworkError(e) ? "Connection lost. Your article is preserved on this device and queued to publish." : errMsg(e));
      setPhase(isNetworkError(e) ? "queued" : "failed");
    }
  };
  const close = () => { onClose(); setTimeout(() => { setPhase("review"); setState({}); setError(""); }, 200); };
  const Icon = ({ s }) => s === "ok" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : s === "run" ? <Loader2 className="h-5 w-5 animate-spin text-[#C99400]" /> : s === "fail" ? <XCircle className="h-5 w-5 text-red-600" /> : <CircleDashed className="h-5 w-5 text-[#CFC6B5]" />;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && phase !== "running" && close()}>
      <DialogContent className="max-w-xl" data-testid="commit-dialog">
        <DialogHeader><DialogTitle className="flex items-center gap-2 font-display text-3xl"><GitCommit className="h-6 w-6 text-[#C99400]" />Commit & Publish</DialogTitle></DialogHeader>
        <div className="space-y-1 bg-[#121417] p-4 font-mono text-xs text-[#A8B0BA]" data-testid="commit-summary">
          <p><span className="text-[#F2B705]">commit</span> {(article.client_id || "").slice(0, 7)} → <span className="text-white">{catList(article)}</span></p>
          <p className="text-white">“{article.title || "Untitled"}”</p>
          <p>+ {words} words · {images} image(s) · {(article.tags || []).length} tag(s) · author: {article.author_name}</p>
          <p>{article.published_at && new Date(article.published_at) > new Date() ? `scheduled for ${new Date(article.published_at).toLocaleString()}` : "publish immediately"}{article.featured ? " · ★ featured" : ""}</p>
        </div>
        {phase === "review" && errors.length > 0 && <ul className="space-y-1 text-sm text-red-700" data-testid="commit-validation-errors">{errors.map((e) => <li key={e}>• {e}</li>)}</ul>}
        {phase !== "review" && (
          <ol className="space-y-3" data-testid="commit-steps">{STEPS.map(([k, l]) => <li key={k} className="flex items-center gap-3 text-sm" data-testid={`commit-step-${k}`}><Icon s={state[k]} />{l}</li>)}</ol>
        )}
        {phase === "done" && (
          <div className="border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900" data-testid="commit-success">
            <p className="font-semibold">{result?.status === "scheduled" ? "Scheduled successfully." : "Successfully published."}</p>
            <p>{result?.status === "scheduled" ? `It will appear in ${catList(result)}, the latest feed, search and the archive on ${new Date(result.published_at).toLocaleString()}.` : `It now appears in ${catList(result)}, the latest feed, search and the archive.`}</p>
            {result?.status === "published" && <a href={`${SITE_URL}/news/${result.slug}`} target="_blank" rel="noreferrer" data-testid="commit-view-live" className="mt-2 inline-flex items-center gap-1 font-medium underline">View live article <ExternalLink className="h-3.5 w-3.5" /></a>}
          </div>
        )}
        {phase === "queued" && <div className="flex gap-2 border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="commit-queued"><CloudOff className="h-4 w-4 shrink-0" />{error || "You're offline. The article is saved on this device and queued; it will publish when you sync."}</div>}
        {phase === "failed" && <p className="border border-red-300 bg-red-50 p-4 text-sm text-red-800" data-testid="commit-failed">Publication failed: {error}</p>}
        <div className="flex justify-end gap-2">
          {phase !== "running" && <button onClick={close} data-testid="commit-close" className="border border-[#DDD6C9] px-4 py-2 text-sm">{phase === "done" ? "Done" : "Cancel"}</button>}
          {phase === "review" && <button onClick={run} disabled={errors.length > 0} data-testid="commit-confirm" className="bg-[#F2B705] px-5 py-2 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#121417] disabled:opacity-40">Commit & Publish</button>}
          {(phase === "failed" || phase === "queued") && <button onClick={run} data-testid="commit-retry" className="flex items-center gap-2 bg-[#121417] px-5 py-2 text-sm text-[#F2B705]"><RotateCcw className="h-4 w-4" />Retry</button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
