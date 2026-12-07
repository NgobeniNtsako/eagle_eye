import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { api, mediaUrl } from "@/lib/api";
import { CATEGORIES, catName } from "@/lib/categories";
import { fmtDate } from "@/lib/format";
import { ROBOTS_NOINDEX, useSeo } from "@/lib/useSeo";
import { RowCard } from "@/components/site/ArticleCard";
import { BrandLoader } from "@/components/site/BrandLoader";

const Sel = ({ label, value, onChange, children, testid }) => (
  <label className="flex flex-col gap-1">
    <span className="font-mono text-[0.6rem] uppercase tracking-[0.25em] text-[#8A847A]">{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} className="h-11 border border-[#DDD6C9] bg-white px-3 text-sm focus:border-[#121417] focus:outline-none">{children}</select>
  </label>
);

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const p = Object.fromEntries(params.entries());
  const [q, setQ] = useState(p.q || "");
  const [sugs, setSugs] = useState([]);
  const [showSug, setShowSug] = useState(false);
  const [res, setRes] = useState(null);
  const [meta, setMeta] = useState({ years: [], authors: [] });
  const timer = useRef();
  const skipSug = useRef(false);
  useSeo({ title: p.q ? `Search: ${p.q}` : "Search the archive", description: "Search every story ever published by Eagle Mining Eye Projects.", robots: ROBOTS_NOINDEX }); // search result pages should not be indexed

  useEffect(() => {
    setRes(null);
    api.get("/search", { params: { ...p, page: p.page || 1 } }).then((r) => { setRes(r.data); setMeta({ years: r.data.years, authors: r.data.authors }); }).catch(() => setRes({ items: [], total: 0, pages: 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);

  const onType = (v) => {
    setQ(v); clearTimeout(timer.current); skipSug.current = false;
    timer.current = setTimeout(() => api.get("/search/suggest", { params: { q: v } }).then((r) => { if (skipSug.current) return; setSugs(r.data); setShowSug(true); }).catch(() => {}), 220);
  };
  const update = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); if (k !== "page") n.delete("page"); setParams(n); };
  const submit = (e) => { e.preventDefault(); clearTimeout(timer.current); skipSug.current = true; setShowSug(false); update("q", q.trim()); };
  const clear = () => { setQ(""); setParams(new URLSearchParams()); };
  const page = Number(p.page || 1);

  return (
    <div data-testid="search-page">
      <section className="bg-[#121417] ee-grain relative">
        <div className="mx-auto max-w-[1100px] px-5 pb-16 pt-16">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.35em] text-[#F2B705]">The complete archive</p>
          <h1 className="mt-3 font-display text-4xl font-bold text-white sm:text-5xl lg:text-6xl">Search every story.</h1>
          <form onSubmit={submit} className="relative mt-10">
            <Search className="absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8A847A]" />
            <input value={q} onChange={(e) => onType(e.target.value)} onFocus={() => sugs.length && setShowSug(true)} onBlur={() => setTimeout(() => setShowSug(false), 150)}
              placeholder="Title, keyword, author or topic…" data-testid="search-input"
              className="h-16 w-full border-2 border-[#2E3440] bg-[#1C2026] pl-14 pr-36 text-lg text-white placeholder:text-[#8A847A] transition-colors focus:border-[#F2B705] focus:outline-none" />
            <button data-testid="search-submit-button" className="absolute right-2 top-2 h-12 bg-[#F2B705] px-6 font-mono text-xs uppercase tracking-[0.2em] text-[#121417] hover:bg-[#ffcb2b]">Search</button>
            <AnimatePresence>
              {showSug && sugs.length > 0 && (
                <motion.ul initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="absolute z-20 mt-2 w-full divide-y divide-[#EEE] bg-white shadow-2xl" data-testid="search-suggestions">
                  {sugs.map((s) => (
                    <li key={s.slug}><button type="button" onMouseDown={() => nav(`/news/${s.slug}`)} data-testid={`suggestion-${s.slug}`} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-[#FAF8F3]">
                      <img src={mediaUrl(s.featured_image)} alt="" className="h-12 w-16 object-cover" />
                      <span className="flex-1"><span className="block font-display text-lg font-bold leading-tight">{s.title}</span><span className="font-mono text-[0.6rem] uppercase tracking-widest text-[#8A847A]">{catName(s.category)} · {fmtDate(s.published_at)}</span></span>
                    </button></li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </form>
        </div>
      </section>
      <section className="border-b border-[#DDD6C9] bg-[#F4F1EA]">
        <div className="mx-auto grid max-w-[1100px] grid-cols-2 gap-4 px-5 py-6 md:grid-cols-6" data-testid="search-filters">
          <Sel label="Category" value={p.category || ""} onChange={(v) => update("category", v)} testid="filter-category"><option value="">All sections</option>{CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Sel>
          <Sel label="Author" value={p.author || ""} onChange={(v) => update("author", v)} testid="filter-author"><option value="">Any author</option>{meta.authors.map((a) => <option key={a}>{a}</option>)}</Sel>
          <Sel label="Year" value={p.year || ""} onChange={(v) => update("year", v)} testid="filter-year"><option value="">Any year</option>{meta.years.map((y) => <option key={y}>{y}</option>)}</Sel>
          <label className="flex flex-col gap-1"><span className="font-mono text-[0.6rem] uppercase tracking-[0.25em] text-[#8A847A]">From</span><input type="date" value={p.date_from || ""} onChange={(e) => update("date_from", e.target.value)} data-testid="filter-date-from" className="h-11 border border-[#DDD6C9] bg-white px-2 text-sm" /></label>
          <label className="flex flex-col gap-1"><span className="font-mono text-[0.6rem] uppercase tracking-[0.25em] text-[#8A847A]">To</span><input type="date" value={p.date_to || ""} onChange={(e) => update("date_to", e.target.value)} data-testid="filter-date-to" className="h-11 border border-[#DDD6C9] bg-white px-2 text-sm" /></label>
          <Sel label="Sort" value={p.sort || "newest"} onChange={(v) => update("sort", v)} testid="filter-sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="relevance">Most relevant</option></Sel>
        </div>
      </section>
      <section className="mx-auto max-w-[1100px] px-5 py-14">
        {!res ? <BrandLoader label="Searching the archive" /> : (
          <>
            <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
              <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#5b574f]" data-testid="search-result-count"><SlidersHorizontal className="h-4 w-4" />{res.total} {res.total === 1 ? "story" : "stories"} found{p.q ? ` for “${p.q}”` : ""}</p>
              {params.toString() && <button onClick={clear} data-testid="search-clear-filters" className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-widest text-[#C99400] hover:text-[#121417]"><X className="h-3.5 w-3.5" />Clear all</button>}
            </div>
            {res.items.length === 0 ? (
              <div className="py-20 text-center" data-testid="search-empty"><p className="font-display text-4xl font-bold">Nothing unearthed.</p><p className="mt-3 text-[#5b574f]">Try a broader keyword, a different year or <Link to="/category/news" className="underline">browse the latest news</Link>.</p></div>
            ) : (
              <div className="space-y-10">{res.items.map((a, i) => <motion.div key={a.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}><RowCard a={a} testid={`search-result-${i}`} /></motion.div>)}</div>
            )}
            {res.pages > 1 && (
              <div className="mt-14 flex items-center justify-center gap-4" data-testid="search-pagination">
                <button disabled={page <= 1} onClick={() => update("page", page - 1)} data-testid="search-prev-page" className="border border-[#121417] px-5 py-2 font-mono text-xs uppercase disabled:opacity-30">Prev</button>
                <span className="font-mono text-xs">{page} / {res.pages}</span>
                <button disabled={page >= res.pages} onClick={() => update("page", page + 1)} data-testid="search-next-page" className="border border-[#121417] px-5 py-2 font-mono text-xs uppercase disabled:opacity-30">Next</button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
