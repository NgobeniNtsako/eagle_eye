import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import { CAT } from "@/lib/categories";
import { mediaUrl } from "@/lib/api";
import { fmtDate, initials } from "@/lib/format";

export const CatBadge = ({ slug, className = "" }) => (
  <span className={`inline-block px-2 py-1 font-mono text-[0.6rem] uppercase tracking-[0.2em] ${CAT[slug]?.badge || ""} ${className}`}>{CAT[slug]?.short || slug}</span>
);

export const SampleTag = ({ a }) => a?.is_placeholder ? (
  <span title="Placeholder sample content for development" className="ml-2 inline-block border border-dashed border-current px-1.5 py-0.5 font-mono text-[0.55rem] uppercase tracking-widest opacity-60">Sample</span>
) : null;

export const Meta = ({ a, light = false }) => (
  <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.68rem] uppercase tracking-[0.12em] ${light ? "text-[#A8B0BA]" : "text-[#8A847A]"}`}>
    <span>{a.author_name}</span><span>·</span><span>{fmtDate(a.published_at)}</span><span>·</span>
    <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{a.reading_time} min</span>
  </div>
);

export const Img = ({ a, className = "", ratio = "aspect-[16/10]", gray = false }) => (
  <div className={`relative overflow-hidden bg-[#1C2026] ${ratio} ${className}`}>
    <img src={mediaUrl(a.featured_image)} alt={a.featured_image_alt || a.title} loading="lazy" decoding="async"
      className={`absolute inset-0 h-full w-full object-cover transition-[transform,filter] duration-700 ease-out group-hover:scale-[1.06] ${gray ? "grayscale group-hover:grayscale-0" : ""}`} />
  </div>
);

export const href = (a) => `/news/${a.slug}`;

export const StandardCard = ({ a, light = false, showCat = true, ratio, testid }) => (
  <Link to={href(a)} data-testid={testid || `article-card-${a.slug}`} className="group block">
    <Img a={a} ratio={ratio} />
    <div className="mt-4 space-y-2">
      {showCat && <CatBadge slug={a.category} />}
      <h3 className={`font-display text-2xl font-bold leading-[1.1] ${light ? "text-white" : "text-[#121417]"}`}>
        <span className="ee-link-underline">{a.title}</span><SampleTag a={a} />
      </h3>
      <p className={`line-clamp-2 text-sm leading-relaxed ${light ? "text-[#A8B0BA]" : "text-[#5b574f]"}`}>{a.subtitle}</p>
      <Meta a={a} light={light} />
    </div>
  </Link>
);

export const RowCard = ({ a, light = false, testid }) => (
  <Link to={href(a)} data-testid={testid || `row-card-${a.slug}`} className="group grid grid-cols-[110px_1fr] gap-4 sm:grid-cols-[180px_1fr] sm:gap-6">
    <Img a={a} ratio="aspect-[4/3]" />
    <div className="space-y-2">
      <CatBadge slug={a.category} />
      <h3 className={`font-display text-xl font-bold leading-tight sm:text-2xl ${light ? "text-white" : "text-[#121417]"}`}><span className="ee-link-underline">{a.title}</span></h3>
      <p className={`hidden line-clamp-2 text-sm sm:block ${light ? "text-[#A8B0BA]" : "text-[#5b574f]"}`}>{a.subtitle}</p>
      <Meta a={a} light={light} />
    </div>
  </Link>
);

export const OpinionCard = ({ a, testid }) => (
  <Link to={href(a)} data-testid={testid || `opinion-card-${a.slug}`} className="group flex h-full flex-col justify-between border-t-4 border-[#121417] bg-white p-7 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(0,0,0,.35)]">
    <div>
      <span className="font-display text-6xl leading-none text-[#F2B705]">“</span>
      <h3 className="-mt-4 font-display text-2xl font-semibold italic leading-snug text-[#121417]"><span className="ee-link-underline">{a.title}</span></h3>
      <p className="mt-3 line-clamp-3 font-read text-[0.95rem] text-[#5b574f]">{a.subtitle}</p>
    </div>
    <div className="mt-8 flex items-center gap-3">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#121417] font-display text-lg font-bold text-[#F2B705]">{initials(a.author_name)}</span>
      <div><p className="font-semibold text-[#121417]">{a.author_name}</p><p className="font-mono text-[0.65rem] uppercase tracking-widest text-[#8A847A]">{fmtDate(a.published_at)}</p></div>
    </div>
  </Link>
);
