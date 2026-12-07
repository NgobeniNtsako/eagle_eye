import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion, useScroll } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Clock, Facebook, Link2, Linkedin, MessageCircle, Twitter } from "lucide-react";
import { api, mediaUrl, absolutizeHtml, LOGO_URL } from "@/lib/api";
import { CAT, artCats } from "@/lib/categories";
import { fmtDate, initials } from "@/lib/format";
import { ROBOTS_NOINDEX, SITE_NAME, siteUrl, useSeo } from "@/lib/useSeo";
import { BrandLoader } from "@/components/site/BrandLoader";
import { LogoMark } from "@/components/site/Logo";
import { CatBadge, StandardCard } from "@/components/site/ArticleCard";
import { Reveal } from "@/components/site/Reveal";
import NotFound from "./NotFound";

const Share = ({ a }) => {
  const url = encodeURIComponent(window.location.href);
  const t = encodeURIComponent(a.title);
  const links = [
    ["x", Twitter, `https://twitter.com/intent/tweet?url=${url}&text=${t}`],
    ["facebook", Facebook, `https://www.facebook.com/sharer/sharer.php?u=${url}`],
    ["linkedin", Linkedin, `https://www.linkedin.com/sharing/share-offsite/?url=${url}`],
    ["whatsapp", MessageCircle, `https://wa.me/?text=${t}%20${url}`],
  ];
  const copy = () => { navigator.clipboard?.writeText(window.location.href); toast.success("Link copied"); };
  return (
    <div className="flex gap-2 lg:flex-col" data-testid="share-bar">
      {links.map(([k, I, h]) => (
        <a key={k} href={h} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${k}`} data-testid={`share-${k}`}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DDD6C9] text-[#5b574f] transition-colors hover:border-[#121417] hover:bg-[#121417] hover:text-[#F2B705]"><I className="h-4 w-4" /></a>
      ))}
      <button onClick={copy} aria-label="Copy link" data-testid="share-copy" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DDD6C9] text-[#5b574f] hover:border-[#121417] hover:bg-[#121417] hover:text-[#F2B705]"><Link2 className="h-4 w-4" /></button>
    </div>
  );
};

export default function ArticlePage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const { scrollYProgress } = useScroll();
  useEffect(() => {
    setData(null); setMissing(false);
    api.get(`/articles/${slug}`).then((r) => setData(r.data)).catch(() => setMissing(true));
  }, [slug]);
  const a = data?.article;
  // Mirrors the structured data the server renders for this page (backend/seo.py).
  const jsonLd = useMemo(() => {
    if (!a) return undefined;
    const url = siteUrl(`/news/${a.slug}`);
    const cats = artCats(a);
    return {
      "@context": "https://schema.org", "@graph": [
        { "@type": "NewsArticle", "@id": `${url}#article`, mainEntityOfPage: url, url, headline: a.title.slice(0, 110), description: a.seo_description || a.subtitle,
          image: [mediaUrl(a.featured_image)], datePublished: a.published_at, dateModified: a.updated_at || a.published_at,
          author: [{ "@type": "Person", name: a.author_name, url: siteUrl("/about") }], articleSection: cats.map((c) => CAT[c]?.name || c), keywords: a.tags || [],
          inLanguage: "en-ZA", isAccessibleForFree: true, timeRequired: `PT${a.reading_time || 1}M`,
          publisher: { "@type": "NewsMediaOrganization", "@id": siteUrl("/#organization"), name: SITE_NAME, logo: { "@type": "ImageObject", url: LOGO_URL } },
          isPartOf: { "@id": siteUrl("/#website") } },
        { "@type": "BreadcrumbList", itemListElement: [["Home", siteUrl("/")], [CAT[cats[0]]?.name || "News", siteUrl(`/category/${cats[0]}`)], [a.title, url]]
          .map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
      ],
    };
  }, [a]);
  const articleMeta = useMemo(() => a && ({ published: a.published_at, modified: a.updated_at, author: a.author_name, section: CAT[artCats(a)[0]]?.name, tags: a.tags }), [a]);
  useSeo(missing
    ? { title: "Page not found", description: "This page could not be found.", robots: ROBOTS_NOINDEX }
    : { title: a ? a.seo_title || a.title : undefined, description: a ? a.seo_description || a.subtitle : undefined, image: a && mediaUrl(a.featured_image), type: "article", article: articleMeta, jsonLd });

  if (missing) return <NotFound />;
  if (!a) return <BrandLoader label="Loading story" />;
  const cat = CAT[a.category];
  return (
    <article data-testid="article-page">
      <motion.div style={{ scaleX: scrollYProgress }} className="fixed left-0 right-0 top-0 z-[70] h-1 origin-left bg-[#F2B705]" data-testid="reading-progress" />
      <header className="relative overflow-hidden bg-[#121417] ee-grain">
        <div className="mx-auto max-w-[1000px] px-5 pb-14 pt-12 lg:px-0">
          <div className="flex items-center justify-between">
            <Link to={`/category/${a.category}`} className="inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.25em] text-[#A8B0BA] hover:text-[#F2B705]" data-testid="back-to-category"><ArrowLeft className="h-3.5 w-3.5" />Back to {cat?.name}</Link>
            <LogoMark className="h-8 w-12" />
          </div>
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
            <div className="mt-10 flex flex-wrap items-center gap-3">{artCats(a).map((c) => <Link key={c} to={`/category/${c}`}><CatBadge slug={c} /></Link>)}</div>
            <h1 className="mt-6 font-display text-4xl font-bold leading-[1] tracking-tight text-white sm:text-5xl lg:text-6xl" data-testid="article-title">{a.title}</h1>
            <p className="mt-6 max-w-3xl font-read text-xl leading-relaxed text-[#D6D1C7]" data-testid="article-subtitle">{a.subtitle}</p>
            <div className="mt-8 flex flex-wrap items-center gap-5 border-t border-[#2E3440] pt-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F2B705] font-display text-lg font-bold text-[#121417]">{initials(a.author_name)}</span>
              <div><p className="font-semibold text-white" data-testid="article-author">{a.author_name}</p><p className="font-mono text-[0.65rem] uppercase tracking-widest text-[#8A847A]">Eagle Mining Eye Projects</p></div>
              <div className="ml-auto flex gap-5 font-mono text-xs uppercase tracking-widest text-[#A8B0BA]">
                <time dateTime={a.published_at} data-testid="article-date">{fmtDate(a.published_at, "d MMMM yyyy")}</time>
                <span className="inline-flex items-center gap-1" data-testid="article-reading-time"><Clock className="h-3.5 w-3.5" />{a.reading_time} min read</span>
              </div>
            </div>
          </motion.div>
        </div>
      </header>
      <motion.figure initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }} className="mx-auto -mt-px max-w-[1200px]">
        <img src={mediaUrl(a.featured_image)} alt={a.featured_image_alt || a.title} className="aspect-[16/9] w-full object-cover" data-testid="article-featured-image" />
        {a.featured_image_caption && <figcaption className="px-5 pt-3 text-sm text-[#8A847A]">{a.featured_image_caption}</figcaption>}
      </motion.figure>
      <div className="mx-auto grid max-w-[1100px] gap-10 px-5 py-16 lg:grid-cols-[60px_1fr_220px]">
        <div className="lg:sticky lg:top-32 lg:self-start"><Share a={a} /></div>
        <div className="ee-prose max-w-[680px]" data-testid="article-content" dangerouslySetInnerHTML={{ __html: absolutizeHtml(a.content_html) }} />
        <aside className="space-y-6 lg:sticky lg:top-32 lg:self-start">
          <div className="border-t-2 border-[#121417] pt-4">
            <p className="font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#8A847A]">Filed under</p>
            {artCats(a).map((c) => <Link key={c} to={`/category/${c}`} className="mt-2 block font-display text-2xl font-bold hover:text-[#C99400]">{CAT[c]?.name || c}</Link>)}
          </div>
          {!!a.tags?.length && <div className="flex flex-wrap gap-2" data-testid="article-tags">{a.tags.map((t) => <Link key={t} to={`/search?q=${encodeURIComponent(t)}`} className="border border-[#DDD6C9] px-2 py-1 font-mono text-[0.62rem] uppercase tracking-widest text-[#5b574f] hover:border-[#121417]">#{t}</Link>)}</div>}
        </aside>
      </div>
      <nav className="mx-auto grid max-w-[1100px] gap-px border-y border-[#DDD6C9] bg-[#DDD6C9] sm:grid-cols-2" data-testid="article-prev-next">
        {[["prev", data.prev, "Previous story", ArrowLeft], ["next", data.next, "Next story", ArrowRight]].map(([k, x, label, I]) => (
          x ? <Link key={k} to={`/news/${x.slug}`} data-testid={`article-${k}-link`} className={`group bg-[#FAF8F3] p-8 hover:bg-white ${k === "next" ? "text-right" : ""}`}>
            <span className={`inline-flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#C99400] ${k === "next" ? "flex-row-reverse" : ""}`}><I className="h-3.5 w-3.5" />{label}</span>
            <p className="mt-3 font-display text-2xl font-bold leading-tight"><span className="ee-link-underline">{x.title}</span></p>
          </Link> : <div key={k} className="bg-[#FAF8F3] p-8" />
        ))}
      </nav>
      {!!data.related.length && (
        <section className="mx-auto max-w-[1400px] px-5 py-20 lg:px-10" data-testid="related-articles">
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">More from {a.category_name}</p>
          <h2 className="mb-10 mt-2 font-display text-3xl font-bold">Related stories</h2>
          <div className="grid gap-10 md:grid-cols-3">{data.related.map((r, i) => <Reveal key={r.id} delay={i * 0.08}><StandardCard a={r} /></Reveal>)}</div>
        </section>
      )}
    </article>
  );
}
