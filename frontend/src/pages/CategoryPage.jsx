import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import { CAT } from "@/lib/categories";
import { ROBOTS_INDEX, ROBOTS_NOINDEX, useSeo } from "@/lib/useSeo";
import { BrandLoader } from "@/components/site/BrandLoader";
import { LAYOUTS } from "@/components/categories/CategoryLayouts";
import NotFound from "./NotFound";

export default function CategoryPage() {
  const { slug } = useParams();
  const cat = CAT[slug];
  const [items, setItems] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [busy, setBusy] = useState(false);
  useSeo({ title: cat?.name, description: cat && `${cat.tagline} ${cat.name} coverage from Eagle Mining Eye Projects, independent South African mining journalism.`, robots: cat ? ROBOTS_INDEX : ROBOTS_NOINDEX });

  useEffect(() => {
    if (!cat) return;
    setItems(null); setPage(1);
    api.get("/articles", { params: { category: slug, limit: 12 } }).then((r) => { setItems(r.data.items); setPages(r.data.pages); }).catch(() => setItems([]));
  }, [slug, cat]);

  const more = async () => {
    setBusy(true);
    const r = await api.get("/articles", { params: { category: slug, limit: 12, page: page + 1 } });
    setItems((x) => [...x, ...r.data.items]); setPage(page + 1); setBusy(false);
  };

  if (!cat) return <NotFound />;
  if (!items) return <BrandLoader label={`Loading ${cat.short}`} />;
  const Layout = LAYOUTS[slug];
  return (
    <div data-testid={`category-page-${slug}`}>
      {items.length ? <Layout cat={cat} items={items} /> : (
        <><Layout cat={cat} items={[]} /><p className="py-24 text-center font-display text-3xl text-[#5b574f]" data-testid="category-empty">No stories in {cat.name} yet.</p></>
      )}
      {page < pages && (
        <div className="flex justify-center bg-[#FAF8F3] py-12">
          <button onClick={more} disabled={busy} data-testid="category-load-more" className="border-2 border-[#121417] px-8 py-3 font-mono text-xs uppercase tracking-[0.25em] transition-colors hover:bg-[#121417] hover:text-[#F2B705] disabled:opacity-50">{busy ? "Loading…" : "Load more stories"}</button>
        </div>
      )}
    </div>
  );
}
