import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Archive, FileClock, FilePen, FileCheck2, HardDrive, Image, PenSquare, Trash2, Upload, Users, GitCommit } from "lucide-react";
import { errMsg } from "@/lib/api";
import { fmtAgo, fmtBytes } from "@/lib/format";
import { CatBadge } from "@/components/site/ArticleCard";
import { BrandLoader } from "@/components/site/BrandLoader";
import { deskApi } from "./deskApi";

export const PageHead = ({ kicker, title, children }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div><p className="font-mono text-[0.62rem] uppercase tracking-[0.3em] text-[#C99400]">{kicker}</p><h1 className="mt-1 font-display text-4xl font-bold">{title}</h1></div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

const Stat = ({ icon: I, label, value, testid, accent }) => (
  <div className={`border bg-white p-5 ${accent ? "border-[#F2B705]" : "border-[#DDD6C9]"}`} data-testid={testid}>
    <div className="flex items-center justify-between text-[#8A847A]"><span className="font-mono text-[0.6rem] uppercase tracking-[0.2em]">{label}</span><I className="h-4 w-4" /></div>
    <p className="mt-3 font-display text-4xl font-bold">{value}</p>
  </div>
);

const List = ({ title, items, testid }) => (
  <div className="border border-[#DDD6C9] bg-white" data-testid={testid}>
    <p className="border-b border-[#EEE8DC] px-5 py-3 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#8A847A]">{title}</p>
    {items.length === 0 && <p className="p-5 text-sm text-[#8A847A]">Nothing yet.</p>}
    {items.map((a) => (
      <Link key={a.id} to={`/desk/editor/${a.id}`} className="flex items-center gap-3 border-b border-[#F3EFE6] px-5 py-3 last:border-0 hover:bg-[#FAF8F3]">
        <CatBadge slug={a.category} /><span className="flex-1 truncate text-sm font-medium">{a.title || "Untitled"}</span><span className="shrink-0 font-mono text-[0.6rem] text-[#8A847A]">{fmtAgo(a.updated_at)}</span>
      </Link>
    ))}
  </div>
);

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { deskApi.get("/admin/stats").then((r) => setS(r.data)).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <p className="text-red-700" data-testid="dashboard-error">Could not load dashboard: {err}</p>;
  if (!s) return <BrandLoader label="Loading dashboard" />;
  const c = s.counts;
  return (
    <div data-testid="desk-dashboard">
      <PageHead kicker="Newsroom overview" title="Dashboard">
        <Link to="/desk/editor/new" data-testid="quick-new-article" className="flex items-center gap-2 bg-[#121417] px-4 py-2.5 text-sm text-[#F2B705] hover:bg-black"><PenSquare className="h-4 w-4" />New article</Link>
        <Link to="/desk/media" data-testid="quick-upload-media" className="flex items-center gap-2 border border-[#121417] px-4 py-2.5 text-sm hover:bg-white"><Upload className="h-4 w-4" />Upload media</Link>
        <Link to="/desk/articles?view=drafts" data-testid="quick-drafts" className="flex items-center gap-2 border border-[#121417] px-4 py-2.5 text-sm hover:bg-white"><FilePen className="h-4 w-4" />Continue a draft</Link>
      </PageHead>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-8">
        <Stat icon={FileCheck2} label="Published" value={c.published} testid="stat-published" accent />
        <Stat icon={FilePen} label="Drafts" value={c.drafts} testid="stat-drafts" />
        <Stat icon={FileClock} label="Scheduled" value={c.scheduled} testid="stat-scheduled" />
        <Stat icon={Archive} label="Archived" value={c.archived} testid="stat-archived" />
        <Stat icon={Trash2} label="Recycle bin" value={c.deleted} testid="stat-deleted" />
        <Stat icon={Image} label="Media files" value={s.media.total_files} testid="stat-media" />
        <Stat icon={HardDrive} label="Cloud storage" value={fmtBytes(s.media.total_bytes)} testid="stat-storage" />
        <Stat icon={Users} label="Subscribers" value={s.subscribers} testid="stat-subscribers" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="border border-[#DDD6C9] bg-white p-5" data-testid="chart-per-category">
          <p className="mb-4 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#8A847A]">Articles per category</p>
          <div className="h-72"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={s.per_category} margin={{ left: -20 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ fill: "#F4F1EA" }} />
              <Bar dataKey="count" radius={[2, 2, 0, 0]}>{s.per_category.map((_, i) => <Cell key={i} fill={i % 2 ? "#121417" : "#F2B705"} />)}</Bar>
            </BarChart>
          </ResponsiveContainer></div>
        </div>
        <div className="border border-[#DDD6C9] bg-[#121417] p-5 text-[#A8B0BA]" data-testid="publish-history">
          <p className="mb-4 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#F2B705]">Commit log · publishing history</p>
          {s.history.length === 0 && <p className="text-sm">No commits yet.</p>}
          <ul className="space-y-3">{s.history.map((h) => (
            <li key={h.id} className="flex gap-3 text-sm"><GitCommit className="mt-0.5 h-4 w-4 shrink-0 text-[#F2B705]" />
              <span className="min-w-0 flex-1"><span className="font-mono text-[0.65rem] uppercase text-emerald-400">{h.action}</span> <span className="text-white">{h.title}</span><span className="block font-mono text-[0.6rem] text-[#5b574f]">{h.article_id.slice(0, 7)} · {fmtAgo(h.created_at)}</span></span></li>
          ))}</ul>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <List title="Recently published" items={s.recent_published} testid="recent-published" />
        <List title="Recently edited" items={s.recent_edited} testid="recent-edited" />
      </div>
      <div className="mt-6 border border-[#DDD6C9] bg-white p-5" data-testid="media-breakdown">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#8A847A]">Media library (Cloudflare R2)</p>
        <div className="mt-3 flex flex-wrap gap-8 text-sm">{["image", "video", "document"].map((k) => <span key={k}><b className="capitalize">{k}s:</b> {s.media.by_kind[k]?.count || 0} files · {fmtBytes(s.media.by_kind[k]?.bytes || 0)}</span>)}</div>
      </div>
    </div>
  );
}
