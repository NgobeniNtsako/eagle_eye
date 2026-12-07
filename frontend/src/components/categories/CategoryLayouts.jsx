import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Radio, ShieldAlert, FileText, HardHat, Leaf, TrendingUp, Quote, Users, Pickaxe, Search as SearchIcon } from "lucide-react";
import { api, mediaUrl } from "@/lib/api";
import { fmtDate, fmtAgo, initials } from "@/lib/format";
import { Reveal } from "@/components/site/Reveal";
import { LogoMark } from "@/components/site/Logo";
import { Img, Meta, StandardCard, RowCard, OpinionCard, href } from "@/components/site/ArticleCard";

const Signature = ({ light }) => (
  <div className={`flex items-center gap-3 font-mono text-[0.6rem] uppercase tracking-[0.3em] ${light ? "text-[#A8B0BA]" : "text-[#8A847A]"}`}>
    <LogoMark className="h-7 w-10" /> Eagle Mining Eye Projects
  </div>
);

const Hero = ({ cat, bg, text = "text-white", sub = "text-[#A8B0BA]", icon: Icon, image, extra, children }) => (
  <section className={`relative overflow-hidden ${bg} ee-grain`} data-testid={`category-hero-${cat.slug}`}>
    {image && <img src={mediaUrl(image)} alt="" className="ee-drift absolute inset-0 h-full w-full object-cover opacity-25" />}
    <div className="relative mx-auto max-w-[1400px] px-5 py-20 lg:px-10 lg:py-28">
      <Signature light={text === "text-white"} />
      <Reveal>
        <p className="mt-10 flex items-center gap-2 font-mono text-[0.7rem] uppercase tracking-[0.35em] text-[#F2B705]">{Icon && <Icon className="h-4 w-4" />}{cat.kicker}</p>
        <h1 className={`mt-4 font-display text-5xl font-bold leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl ${text}`} data-testid="category-title">{cat.name}</h1>
        <p className={`mt-6 max-w-2xl text-base md:text-lg ${sub}`}>{cat.tagline}</p>
      </Reveal>
      {extra}
    </div>
    {children}
  </section>
);

const Wrap = ({ children, className = "" }) => <div className={`mx-auto max-w-[1400px] px-5 py-16 lg:px-10 ${className}`}>{children}</div>;

/* NEWS — live chronological feed */
const NewsLayout = ({ cat, items }) => (
  <>
    <Hero cat={cat} bg="bg-[#121417]" icon={Radio} extra={
      <div className="mt-10 inline-flex items-center gap-3 border border-red-500/40 bg-red-500/10 px-4 py-2 font-mono text-xs uppercase tracking-[0.25em] text-red-300"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />Live feed · newest first</div>} />
    {items[0] && (
      <Link to={href(items[0])} className="group block bg-[#F2B705]" data-testid="news-breaking">
        <Wrap className="!py-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-8">
          <span className="shrink-0 bg-[#121417] px-3 py-1 font-mono text-xs uppercase tracking-[0.25em] text-[#F2B705]">Breaking</span>
          <span className="font-display text-2xl font-bold text-[#121417] sm:text-3xl"><span className="ee-link-underline">{items[0].title}</span></span>
          <span className="font-mono text-xs uppercase text-[#121417]/70 sm:ml-auto">{fmtAgo(items[0].published_at)}</span>
        </Wrap>
      </Link>
    )}
    <Wrap>
      <ol className="relative border-l-2 border-[#DDD6C9] pl-8">
        {items.slice(1).map((a, i) => (
          <Reveal as="li" key={a.id} delay={Math.min(i, 5) * 0.04} className="relative pb-12">
            <span className="absolute -left-[41px] top-1 h-4 w-4 rounded-full border-4 border-[#FAF8F3] bg-[#F2B705]" />
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-[#C99400]">{fmtDate(a.published_at, "EEE d MMM yyyy · HH:mm")}</p>
            <RowCard a={a} />
          </Reveal>
        ))}
      </ol>
    </Wrap>
  </>
);

/* MINES — industrial operations grid */
const MinesLayout = ({ cat, items }) => (
  <div className="bg-[#1C2026]">
    <Hero cat={cat} bg="bg-[#121417]" icon={Pickaxe} image={items[0]?.featured_image} />
    <Wrap>
      <div className="grid gap-px bg-[#2E3440] md:grid-cols-2">
        {items.map((a, i) => (
          <Reveal key={a.id} className="bg-[#1C2026]">
            <Link to={href(a)} className="group block p-6" data-testid={`mines-card-${i}`}>
              <div className="mb-4 flex justify-between font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#8A847A]"><span>Site report #{String(i + 1).padStart(2, "0")}</span><span>{fmtDate(a.published_at)}</span></div>
              <Img a={a} ratio="aspect-[16/9]" />
              <h3 className="mt-5 font-display text-3xl font-bold leading-tight text-white"><span className="ee-link-underline">{a.title}</span></h3>
              <p className="mt-2 text-sm text-[#A8B0BA]">{a.subtitle}</p>
              <div className="mt-4 flex flex-wrap gap-2">{(a.tags || []).map((t) => <span key={t} className="border border-[#2E3440] px-2 py-0.5 font-mono text-[0.6rem] uppercase tracking-widest text-[#F2B705]">{t}</span>)}</div>
            </Link>
          </Reveal>
        ))}
      </div>
    </Wrap>
  </div>
);

/* COMMUNITIES — warm, human storytelling */
const CommunitiesLayout = ({ cat, items }) => (
  <div className="bg-[#F4EBDD]">
    <Hero cat={cat} bg="bg-[#7A3E17]" sub="text-[#F4DCC4]" icon={Users} image={items[0]?.featured_image} />
    <Wrap>
      {items[0] && (
        <Reveal><Link to={href(items[0])} className="group grid items-center gap-10 lg:grid-cols-2" data-testid="communities-lead">
          <Img a={items[0]} ratio="aspect-[4/5]" className="rounded-[28px]" />
          <div>
            <Quote className="h-10 w-10 text-[#B5652B]" />
            <h2 className="mt-4 font-display text-4xl font-bold leading-tight text-[#3B1F0E] sm:text-5xl"><span className="ee-link-underline">{items[0].title}</span></h2>
            <p className="mt-5 font-read text-xl italic leading-relaxed text-[#7A3E17]">{items[0].subtitle}</p>
            <div className="mt-6"><Meta a={items[0]} /></div>
          </div>
        </Link></Reveal>
      )}
      <div className="mt-20 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
        {items.slice(1).map((a, i) => (
          <Reveal key={a.id} delay={i * 0.06}><Link to={href(a)} className="group block rounded-[24px] bg-white p-4 shadow-[0_10px_30px_-18px_rgba(122,62,23,.5)] transition-transform duration-300 hover:-translate-y-1" data-testid={`communities-card-${i}`}>
            <Img a={a} ratio="aspect-[4/3]" className="rounded-[18px]" />
            <div className="p-3"><p className="mt-2 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#B5652B]">A story from the community</p>
              <h3 className="mt-2 font-display text-2xl font-bold leading-tight text-[#3B1F0E]">{a.title}</h3><p className="mt-2 text-sm text-[#6B5443]">{a.subtitle}</p></div>
          </Link></Reveal>
        ))}
      </div>
    </Wrap>
  </div>
);

/* ILLEGAL MINING — stark documentary noir */
const IllegalLayout = ({ cat, items }) => (
  <div className="bg-black">
    <div className="ee-hazard h-3" />
    <Hero cat={cat} bg="bg-black" icon={ShieldAlert} image={items[0]?.featured_image} />
    <div className="ee-hazard h-3" />
    <Wrap>
      {items.map((a, i) => (
        <Reveal key={a.id}><Link to={href(a)} className="group grid gap-8 border-b border-white/10 py-12 lg:grid-cols-[1fr_1.2fr] lg:items-center" data-testid={`illegal-card-${i}`}>
          <Img a={a} ratio="aspect-[16/10]" gray className={i % 2 ? "lg:order-2" : ""} />
          <div>
            <span className="inline-block bg-[#F2B705] px-2 py-1 font-mono text-[0.62rem] font-bold uppercase tracking-[0.25em] text-black">Case file {String(i + 1).padStart(2, "0")}</span>
            <h2 className="mt-5 font-sans text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-white sm:text-5xl"><span className="ee-link-underline">{a.title}</span></h2>
            <p className="mt-4 text-lg text-white/60">{a.subtitle}</p>
            <div className="mt-5"><Meta a={a} light /></div>
          </div>
        </Link></Reveal>
      ))}
    </Wrap>
  </div>
);

/* MINEWORKERS — portrait-first worker voices */
const WorkersLayout = ({ cat, items }) => (
  <div className="bg-[#FAF3E3]">
    <Hero cat={cat} bg="bg-[#3D2A0C]" sub="text-[#F3D99B]" icon={HardHat} image={items[0]?.featured_image} />
    <Wrap>
      <p className="mb-8 font-mono text-xs uppercase tracking-[0.3em] text-[#7A4E12]">Worker voices · Labour · Safety</p>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((a, i) => (
          <Reveal key={a.id} delay={(i % 4) * 0.07} className={i === 0 ? "sm:col-span-2 sm:row-span-2" : ""}>
            <Link to={href(a)} className="group relative block h-full overflow-hidden" data-testid={`workers-card-${i}`}>
              <Img a={a} ratio={i === 0 ? "aspect-[4/5] sm:h-full" : "aspect-[3/4]"} />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1f1505] via-transparent to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.25em] text-[#F2B705]">{a.author_name}</span>
                <h3 className={`mt-2 font-display font-bold leading-tight text-white ${i === 0 ? "text-4xl" : "text-xl"}`}>{a.title}</h3>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </Wrap>
  </div>
);

/* GOVERNMENT — structured gazette register */
const GovLayout = ({ cat, items }) => (
  <div className="bg-[#EEF1F5]">
    <Hero cat={cat} bg="bg-[#16233A]" sub="text-[#C7D7EE]" icon={FileText} />
    <Wrap>
      <div className="overflow-hidden border border-[#C9D3E1] bg-white">
        <div className="hidden grid-cols-[120px_1fr_160px_140px] border-b border-[#C9D3E1] bg-[#F6F8FB] px-6 py-3 font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#22324A] md:grid"><span>Ref</span><span>Development</span><span>Filed by</span><span className="text-right">Date</span></div>
        {items.map((a, i) => (
          <Reveal key={a.id}><Link to={href(a)} className="group grid gap-2 border-b border-[#E3E8EF] px-6 py-6 transition-colors hover:bg-[#F6F8FB] md:grid-cols-[120px_1fr_160px_140px] md:items-center" data-testid={`gov-card-${i}`}>
            <span className="font-mono text-xs text-[#2B6CB0]">EE/REG/{fmtDate(a.published_at, "yy")}/{String(i + 1).padStart(3, "0")}</span>
            <div><h3 className="font-display text-2xl font-bold text-[#16233A]"><span className="ee-link-underline">{a.title}</span></h3><p className="mt-1 text-sm text-[#4A5568]">{a.subtitle}</p></div>
            <span className="text-sm text-[#4A5568]">{a.author_name}</span>
            <span className="font-mono text-xs text-[#4A5568] md:text-right">{fmtDate(a.published_at)}</span>
          </Link></Reveal>
        ))}
      </div>
    </Wrap>
  </div>
);

/* INVESTIGATIONS — dramatic long-form reports */
const InvestigationsLayout = ({ cat, items }) => (
  <div className="bg-[#0F1115]">
    <Hero cat={cat} bg="bg-[#0F1115]" icon={SearchIcon} image={items[0]?.featured_image} />
    {items.map((a, i) => (
      <Reveal key={a.id}><Link to={href(a)} className="group relative block min-h-[70vh] overflow-hidden border-t border-[#2E3440]" data-testid={`investigation-card-${i}`}>
        <img src={mediaUrl(a.featured_image)} alt={a.featured_image_alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-50 grayscale transition-[transform,filter,opacity] duration-1000 group-hover:scale-105 group-hover:opacity-70 group-hover:grayscale-0" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F1115] via-[#0F1115]/70 to-transparent" />
        <div className="relative mx-auto flex min-h-[70vh] max-w-[1400px] flex-col justify-end px-5 py-16 lg:px-10">
          <span className="font-mono text-sm tracking-[0.3em] text-[#F2B705]">FILE {String(i + 1).padStart(2, "0")} · {fmtDate(a.published_at, "MMMM yyyy").toUpperCase()}</span>
          <h2 className="mt-4 max-w-4xl font-display text-5xl font-bold leading-[0.95] text-white sm:text-6xl lg:text-7xl"><span className="ee-link-underline">{a.title}</span></h2>
          <p className="mt-6 max-w-2xl text-lg text-[#C9C4BA]">{a.subtitle}</p>
          <div className="mt-6"><Meta a={a} light /></div>
        </div>
      </Link></Reveal>
    ))}
  </div>
);

/* BUSINESS — clean financial desk */
const MARKET_POLL_MS = 5 * 60 * 1000;
const STALE_AFTER_MS = 60 * 60 * 1000;
const fmtPrice = ({ unit, value }) => {
  if (unit === "R/kg") return `R${(value / 1e6).toFixed(2)}m/kg`;
  if (unit === "R/oz") return `R${Math.round(value).toLocaleString("en-ZA")}/oz`;
  return value.toFixed(2);
};
const fmtChange = (c) => (c > 0 ? `+${c.toFixed(2)}%` : `${c.toFixed(2)}%`);
const changeColor = (c) => (c > 0 ? "text-emerald-600" : c < 0 ? "text-red-600" : "text-[#6B7280]");

const MarketBar = () => {
  const [market, setMarket] = useState(null);
  useEffect(() => {
    const load = () => api.get("/markets").then((r) => setMarket(r.data)).catch(() => {});
    load();
    const t = setInterval(load, MARKET_POLL_MS);
    return () => clearInterval(t);
  }, []);
  if (!market?.items?.length) return null;
  const updated = new Date(market.updated_at);
  const stale = Date.now() - updated.getTime() > STALE_AFTER_MS;
  const time = updated.toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit", day: stale ? "numeric" : undefined, month: stale ? "short" : undefined });
  return (
    <div className="border-b border-[#E5E7EB] bg-[#F8FAF9]" data-testid="business-ticker">
      <div className="mx-auto flex max-w-[1400px] gap-8 overflow-x-auto px-5 py-4 no-scrollbar lg:px-10">
        {market.items.map((m) => (
          <div key={m.symbol} className="shrink-0"><p className="font-mono text-[0.6rem] uppercase tracking-widest text-[#6B7280]">{m.name}</p>
            <p className="font-mono text-sm font-medium text-[#0F2E2C]">{fmtPrice(m)}{" "}
              {m.change_pct != null && <span className={changeColor(m.change_pct)}>{fmtChange(m.change_pct)}</span>}</p></div>
        ))}
        <span className="shrink-0 self-center font-mono text-[0.6rem] uppercase tracking-widest text-[#9CA3AF]">
          {stale ? "Delayed" : "Live"} · updated {time} SAST · spot prices via gold-api.com
        </span>
      </div>
    </div>
  );
};

const BusinessLayout = ({ cat, items }) => (
  <div className="bg-white">
    <Hero cat={cat} bg="bg-[#0F2E2C]" sub="text-[#9FD8CF]" icon={TrendingUp} />
    <MarketBar />
    <Wrap>
      <div className="grid gap-12 lg:grid-cols-3">
        {items.map((a, i) => (
          <Reveal key={a.id} delay={(i % 3) * 0.06}><Link to={href(a)} className="group block border-t-2 border-[#0F2E2C] pt-5" data-testid={`business-card-${i}`}>
            <p className="font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#2C7A7B]">{(a.tags || [])[0] || "Markets"} · {fmtDate(a.published_at)}</p>
            <h3 className="mt-3 font-sans text-2xl font-semibold leading-snug tracking-tight text-[#0B1F1E]"><span className="ee-link-underline">{a.title}</span></h3>
            <p className="mt-2 text-sm text-[#4B5563]">{a.subtitle}</p>
            <Img a={a} ratio="aspect-[16/9]" className="mt-5" />
          </Link></Reveal>
        ))}
      </div>
    </Wrap>
  </div>
);

/* ENVIRONMENT — earth & landscape */
const EnvironmentLayout = ({ cat, items }) => (
  <div className="bg-[#EEF1E8]">
    <Hero cat={cat} bg="bg-[#243A22]" sub="text-[#D4E2CB]" icon={Leaf} image={items[0]?.featured_image}
      extra={<div className="mt-10 flex flex-wrap gap-3">{["Water", "Land rehabilitation", "Air quality", "Climate & ESG"].map((t) => <span key={t} className="rounded-full border border-[#D4E2CB]/40 px-4 py-1.5 text-sm text-[#D4E2CB]">{t}</span>)}</div>} />
    <Wrap>
      {items[0] && <Reveal><Link to={href(items[0])} className="group relative block overflow-hidden rounded-[40px_4px_40px_4px]" data-testid="environment-lead">
        <Img a={items[0]} ratio="aspect-[21/9]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1a2a18]/90 to-transparent" />
        <div className="absolute bottom-0 p-8 sm:p-12"><h2 className="max-w-3xl font-display text-4xl font-bold leading-tight text-white sm:text-5xl">{items[0].title}</h2><p className="mt-3 max-w-xl text-[#D4E2CB]">{items[0].subtitle}</p></div>
      </Link></Reveal>}
      <div className="mt-14 grid gap-10 md:grid-cols-2">
        {items.slice(1).map((a, i) => <Reveal key={a.id} delay={i * 0.06}><div className="rounded-[28px_4px_28px_4px] bg-white p-5" data-testid={`environment-card-${i}`}><StandardCard a={a} showCat={false} ratio="aspect-[16/9]" /></div></Reveal>)}
      </div>
    </Wrap>
  </div>
);

/* OPINION — magazine editorial, author-forward */
const OpinionLayout = ({ cat, items }) => (
  <div className="bg-[#F6F1E7]">
    <Hero cat={cat} bg="bg-[#2A2520]" sub="text-[#EDE4D3]" icon={Quote} />
    <Wrap>
      {items[0] && <Reveal><Link to={href(items[0])} className="group grid gap-10 border-b border-[#D8CDB8] pb-16 lg:grid-cols-[280px_1fr]" data-testid="opinion-lead">
        <div className="flex flex-col items-start gap-4">
          <span className="flex h-40 w-40 items-center justify-center rounded-full bg-[#2A2520] font-display text-6xl font-bold text-[#F2B705]">{initials(items[0].author_name)}</span>
          <div><p className="font-display text-2xl font-bold">{items[0].author_name}</p><p className="font-mono text-[0.62rem] uppercase tracking-widest text-[#8A847A]">Columnist · {fmtDate(items[0].published_at)}</p></div>
        </div>
        <div><h2 className="font-display text-5xl font-semibold italic leading-[1.02] text-[#2A2520] sm:text-6xl"><span className="ee-link-underline">{items[0].title}</span></h2>
          <p className="mt-6 border-l-4 border-[#F2B705] pl-6 font-read text-2xl italic text-[#5b574f]">{items[0].subtitle}</p></div>
      </Link></Reveal>}
      <div className="mt-16 grid gap-8 md:grid-cols-2">{items.slice(1).map((a, i) => <Reveal key={a.id} delay={i * 0.06}><OpinionCard a={a} testid={`opinion-card-${i}`} /></Reveal>)}</div>
    </Wrap>
  </div>
);

export const LAYOUTS = {
  news: NewsLayout, mines: MinesLayout, communities: CommunitiesLayout, "illegal-mining": IllegalLayout,
  mineworkers: WorkersLayout, government: GovLayout, investigations: InvestigationsLayout,
  business: BusinessLayout, environment: EnvironmentLayout, opinion: OpinionLayout,
};
export { StandardCard };
