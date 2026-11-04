import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";

export const Ticker = () => {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/articles", { params: { limit: 8 } }).then((r) => setItems(r.data.items)).catch(() => {}); }, []);
  if (!items.length) return <div className="h-8 bg-[#0b0c0e]" />;
  const loop = [...items, ...items];
  return (
    <div className="relative flex h-8 items-center overflow-hidden bg-[#0b0c0e] text-[0.72rem]" data-testid="news-ticker">
      <span className="z-10 flex h-full shrink-0 items-center gap-2 bg-[#F2B705] px-3 font-mono font-medium uppercase tracking-[0.2em] text-[#121417]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-700" />Latest
      </span>
      <div className="ee-ticker flex shrink-0 gap-10 whitespace-nowrap pl-6">
        {loop.map((a, i) => (
          <Link key={i} to={`/news/${a.slug}`} className="text-[#A8B0BA] hover:text-[#F2B705]"><span className="mr-2 text-[#F2B705]">◆</span>{a.title}</Link>
        ))}
      </div>
    </div>
  );
};
