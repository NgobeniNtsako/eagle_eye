import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { api, mediaUrl } from "@/lib/api";
import { useSeo } from "@/lib/useSeo";
import { CATEGORIES } from "@/lib/categories";
import { fmtDate, fmtAgo } from "@/lib/format";
import { BrandLoader } from "@/components/site/BrandLoader";
import { Reveal, SectionHead } from "@/components/site/Reveal";
import { CatBadge, Meta, OpinionCard, RowCard, StandardCard, Img, SampleTag, href } from "@/components/site/ArticleCard";
import { Newsletter } from "@/components/site/Newsletter";

const Hero = ({ lead, side }) => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  return (
    <section ref={ref} className="relative overflow-hidden bg-[#121417] ee-grain" data-testid="home-hero">
      <div className="mx-auto grid max-w-[1400px] gap-px px-5 pb-16 pt-10 lg:grid-cols-[1.65fr_1fr] lg:gap-10 lg:px-10">
        <Link to={href(lead)} className="group relative block min-h-[520px] overflow-hidden lg:min-h-[640px]" data-testid="hero-lead-article">
          <motion.img style={{ y }} src={mediaUrl(lead.featured_image)} alt={lead.featured_image_alt} className="absolute inset-0 h-[118%] w-full object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c0e] via-[#0b0c0e]/55 to-transparent" />
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
            <div className="flex items-center gap-3"><CatBadge slug={lead.category} /><span className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-[#F2B705]">Top story</span></div>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-bold leading-[0.98] tracking-tight text-white sm:text-5xl lg:text-6xl">{lead.title}<SampleTag a={lead} /></h1>
            <p className="mt-4 max-w-2xl text-base text-[#D6D1C7] sm:text-lg">{lead.subtitle}</p>
            <div className="mt-5"><Meta a={lead} light /></div>
          </motion.div>
        </Link>
        <div className="mt-8 flex flex-col divide-y divide-[#2E3440] lg:mt-0">
          <p className="pb-4 font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#F2B705]">Major headlines</p>
          {side.map((a, i) => (
            <motion.div key={a.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 + i * 0.12, duration: 0.6 }}>
              <Link to={href(a)} className="group grid grid-cols-[1fr_96px] gap-5 py-5" data-testid={`hero-side-${i}`}>
                <div>
                  <CatBadge slug={a.category} />
                  <h3 className="mt-3 font-display text-2xl font-bold leading-tight text-white"><span className="ee-link-underline">{a.title}</span></h3>
                  <p className="mt-2 font-mono text-[0.65rem] uppercase tracking-widest text-[#8A847A]">{fmtAgo(a.published_at)}</p>
                </div>
                <Img a={a} ratio="aspect-square" />
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

const FeaturedStrip = ({ items }) => (
  <section className="mx-auto max-w-[1400px] px-5 py-20 lg:px-10" data-testid="home-featured">
    <SectionHead kicker="Editor's selection" title="Featured stories" />
    <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((a, i) => <Reveal key={a.id} delay={i * 0.08}><StandardCard a={a} /></Reveal>)}
    </div>
  </section>
);

const CategoryRail = () => {
  const [hover, setHover] = useState(0);
  return (
    <aside className="lg:sticky lg:top-32" data-testid="home-category-rail">
      <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">Explore the sections</p>
      <ul className="mt-5 divide-y divide-[#DDD6C9] border-y border-[#DDD6C9]">
        {CATEGORIES.map((c, i) => (
          <li key={c.slug} onMouseEnter={() => setHover(i)}>
            <Link to={`/category/${c.slug}`} data-testid={`rail-cat-${c.slug}`} className="group flex items-center justify-between py-3">
              <span className={`font-display text-xl font-semibold transition-[color,transform] duration-300 ${hover === i ? "translate-x-2 text-[#121417]" : "text-[#5b574f]"}`}>{c.name}</span>
              <span className={`font-mono text-[0.6rem] uppercase tracking-widest transition-opacity ${hover === i ? "text-[#C99400] opacity-100" : "opacity-0"}`}>{c.kicker} →</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-[#5b574f]">{CATEGORIES[hover].tagline}</p>
    </aside>
  );
};

const LatestFeed = ({ items }) => (
  <section className="mx-auto max-w-[1400px] px-5 pb-24 lg:px-10" data-testid="home-latest">
    <SectionHead kicker="Updated continuously" title="The latest" to="/category/news" testid="latest-view-all" />
    <div className="grid gap-16 lg:grid-cols-[1fr_360px]">
      <div className="space-y-10">
        {items.map((a, i) => (
          <Reveal key={a.id} delay={Math.min(i, 4) * 0.05}>
            <div className="grid grid-cols-[64px_1fr] gap-4">
              <div className="pt-1 text-right font-mono text-[0.62rem] uppercase leading-tight tracking-widest text-[#8A847A]">{fmtDate(a.published_at, "d MMM")}<br />{fmtDate(a.published_at, "yyyy")}</div>
              <RowCard a={a} />
            </div>
          </Reveal>
        ))}
      </div>
      <CategoryRail />
    </div>
  </section>
);

const MiningUpdates = ({ items }) => (
  <section className="bg-[#1C2026] py-24" data-testid="home-mining-updates">
    <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
      <SectionHead dark kicker="Operations & industry" title="Mining industry updates" to="/category/mines" testid="mines-view-all" />
      <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
        {items.map((a, i) => <Reveal key={a.id} delay={i * 0.08}><StandardCard a={a} light ratio="aspect-[4/5]" /></Reveal>)}
      </div>
    </div>
  </section>
);

const InvestigationBand = ({ items }) => {
  if (!items.length) return null;
  const [main, ...rest] = items;
  return (
    <section className="relative overflow-hidden bg-[#0b0c0e] py-24 ee-grain" data-testid="home-investigations">
      <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.35em] text-[#F2B705]">The Eagle Eye Files · Investigations</p>
        <Link to={href(main)} className="group mt-8 grid items-end gap-10 lg:grid-cols-[1.3fr_1fr]" data-testid="investigation-main">
          <Img a={main} ratio="aspect-[16/10]" gray />
          <div>
            <span className="font-mono text-7xl font-medium text-[#2E3440]">01</span>
            <h2 className="mt-2 font-display text-4xl font-bold leading-[1.02] text-white sm:text-5xl"><span className="ee-link-underline">{main.title}</span></h2>
            <p className="mt-5 text-lg text-[#A8B0BA]">{main.subtitle}</p>
            <div className="mt-6"><Meta a={main} light /></div>
          </div>
        </Link>
        <div className="mt-16 grid gap-8 border-t border-[#2E3440] pt-10 md:grid-cols-3">
          {rest.slice(0, 3).map((a, i) => (
            <Reveal key={a.id} delay={i * 0.1}>
              <Link to={href(a)} className="group block" data-testid={`investigation-${i}`}>
                <span className="font-mono text-sm text-[#F2B705]">0{i + 2}</span>
                <h3 className="mt-2 font-display text-2xl font-bold leading-tight text-white"><span className="ee-link-underline">{a.title}</span></h3>
                <p className="mt-2 text-sm text-[#8A847A]">{fmtDate(a.published_at)}</p>
              </Link>
            </Reveal>
          ))}
          <Link to="/category/investigations" className="flex items-center font-mono text-xs uppercase tracking-[0.25em] text-[#A8B0BA] hover:text-[#F2B705]" data-testid="investigations-view-all">All investigations →</Link>
        </div>
      </div>
    </section>
  );
};

const PeopleBand = ({ community, workers }) => (
  <section className="bg-[#F4EBDD] py-24" data-testid="home-people">
    <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
      <SectionHead kicker="Communities · Mineworkers" title="The people behind the ore" to="/category/communities" testid="people-view-all" />
      <div className="grid gap-12 lg:grid-cols-2">
        {[community, workers].map((list, col) => list[0] && (
          <div key={col} className="space-y-8">
            <Reveal><Link to={href(list[0])} className="group block" data-testid={`people-lead-${col}`}>
              <Img a={list[0]} ratio="aspect-[3/2]" className="rounded-[2px]" />
              <CatBadge slug={list[0].category} className="mt-5" />
              <h3 className="mt-3 font-display text-3xl font-bold leading-tight"><span className="ee-link-underline">{list[0].title}</span></h3>
              <p className="mt-3 font-read text-lg italic text-[#7A4E12]">“{list[0].subtitle}”</p>
            </Link></Reveal>
            {list.slice(1, 3).map((a) => <Reveal key={a.id}><RowCard a={a} /></Reveal>)}
          </div>
        ))}
      </div>
    </div>
  </section>
);

const GovBand = ({ items }) => (
  <section className="mx-auto max-w-[1400px] px-5 py-24 lg:px-10" data-testid="home-government">
    <SectionHead kicker="Policy watch" title="Government & regulatory developments" to="/category/government" testid="gov-view-all" />
    <div className="divide-y divide-[#DDD6C9] border-y border-[#DDD6C9]">
      {items.map((a, i) => (
        <Reveal key={a.id} delay={i * 0.05}>
          <Link to={href(a)} className="group grid gap-3 py-6 sm:grid-cols-[140px_1fr_160px] sm:items-center" data-testid={`gov-row-${i}`}>
            <span className="font-mono text-xs uppercase tracking-widest text-[#22324A]">Notice № {String(i + 1).padStart(3, "0")}</span>
            <div><h3 className="font-display text-2xl font-bold"><span className="ee-link-underline">{a.title}</span></h3><p className="mt-1 text-sm text-[#5b574f]">{a.subtitle}</p></div>
            <span className="font-mono text-xs text-[#8A847A] sm:text-right">{fmtDate(a.published_at)}</span>
          </Link>
        </Reveal>
      ))}
    </div>
  </section>
);

const SplitBand = ({ business, environment }) => (
  <section className="bg-[#EDEAE3] py-24" data-testid="home-business-environment">
    <div className="mx-auto grid max-w-[1400px] gap-16 px-5 lg:grid-cols-2 lg:px-10">
      {[["Business & markets", "/category/business", business, "business"], ["Environment & land", "/category/environment", environment, "environment"]].map(([t, to, list, k]) => (
        <div key={k}>
          <SectionHead kicker={k === "business" ? "Money & mining" : "Earth, water, air"} title={t} to={to} testid={`${k}-view-all`} />
          {list[0] && <Reveal><StandardCard a={list[0]} showCat={false} /></Reveal>}
          <div className="mt-10 space-y-8">{list.slice(1, 3).map((a) => <Reveal key={a.id}><RowCard a={a} /></Reveal>)}</div>
        </div>
      ))}
    </div>
  </section>
);

const OpinionBand = ({ items }) => (
  <section className="mx-auto max-w-[1400px] px-5 py-24 lg:px-10" data-testid="home-opinion">
    <SectionHead kicker="Perspectives" title="Opinion & analysis" to="/category/opinion" testid="opinion-view-all" />
    <div className="grid gap-8 md:grid-cols-3">{items.slice(0, 3).map((a, i) => <Reveal key={a.id} delay={i * 0.1}><OpinionCard a={a} /></Reveal>)}</div>
  </section>
);

export default function Home() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  useSeo({ description: "Independent South African digital news covering mining, investigations, communities, mineworkers, business, environment and regulation." });
  useEffect(() => { api.get("/home").then((r) => setData(r.data)).catch(() => setErr(true)); }, []);
  if (err) return <p className="py-40 text-center" data-testid="home-error">We couldn't load the latest stories. Please refresh.</p>;
  if (!data) return <BrandLoader label="Loading the front page" />;
  const s = data.sections;
  const lead = data.featured[0] || data.latest[0];
  if (!lead) return <p className="py-40 text-center font-display text-3xl" data-testid="home-empty">No stories published yet.</p>;
  const side = data.latest.filter((a) => a.id !== lead.id).slice(0, 3);
  const used = new Set([lead.id, ...side.map((a) => a.id)]);
  return (
    <>
      <Hero lead={lead} side={side} />
      <FeaturedStrip items={data.featured.filter((a) => !used.has(a.id)).slice(0, 4)} />
      <LatestFeed items={data.latest.filter((a) => !used.has(a.id)).slice(0, 7)} />
      <MiningUpdates items={[...s.mines, ...s.news].slice(0, 4)} />
      <InvestigationBand items={[...s.investigations, ...s["illegal-mining"]]} />
      <PeopleBand community={s.communities} workers={s.mineworkers} />
      <GovBand items={s.government.slice(0, 4)} />
      <SplitBand business={s.business} environment={s.environment} />
      <OpinionBand items={s.opinion} />
      <Newsletter />
    </>
  );
}
