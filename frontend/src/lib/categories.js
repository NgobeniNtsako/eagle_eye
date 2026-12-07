export const CATEGORIES = [
  { slug: "news", name: "Latest News", short: "News", kicker: "Live Desk", tagline: "The fastest-moving stories across South Africa's mining sector, as they break.", badge: "bg-[#F2B705] text-[#121417]" },
  { slug: "mines", name: "Mines", short: "Mines", kicker: "Operations", tagline: "Shafts, pits, projects and the companies that run them.", badge: "bg-[#1C2026] text-[#F2B705] border border-[#2E3440]" },
  { slug: "communities", name: "Communities & People", short: "Communities", kicker: "Human Stories", tagline: "The towns, villages and families whose lives are bound to the mines.", badge: "bg-[#B5652B] text-[#FAF0E6]" },
  { slug: "illegal-mining", name: "Illegal Mining", short: "Illegal Mining", kicker: "Underground", tagline: "Zama zamas, abandoned shafts and the shadow economy beneath our feet.", badge: "bg-black text-[#F2B705] border border-[#F2B705]/50" },
  { slug: "mineworkers", name: "Mineworkers", short: "Mineworkers", kicker: "Labour & Safety", tagline: "Voices from the working face: labour, wages, health and safety.", badge: "bg-[#7A4E12] text-[#FCE7B2]" },
  { slug: "government", name: "Government & Regulations", short: "Government", kicker: "Policy Watch", tagline: "Legislation, licensing, gazettes and the regulators shaping the industry.", badge: "bg-[#22324A] text-[#C7D7EE]" },
  { slug: "investigations", name: "Investigations", short: "Investigations", kicker: "Eagle Mining Eye Files", tagline: "Long-form, document-driven accountability journalism.", badge: "bg-[#F2B705] text-black font-bold" },
  { slug: "business", name: "Business", short: "Business", kicker: "Markets", tagline: "Results, deals, commodities and the money moving through mining.", badge: "bg-[#0F2E2C] text-[#9FD8CF] border border-[#1F4F4A]" },
  { slug: "environment", name: "Environment", short: "Environment", kicker: "Land & Water", tagline: "Rehabilitation, water, air and the environmental legacy of mining.", badge: "bg-[#4A6B47] text-[#EAF2E3]" },
  { slug: "opinion", name: "Opinion & Analysis", short: "Opinion", kicker: "Perspectives", tagline: "Arguments, commentary and analysis from writers who know the sector.", badge: "bg-[#2A2520] text-[#EDE4D3] italic" },
];
export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));
export const catName = (s) => CAT[s]?.name || s;
/** All categories an article is filed under; the first is its main section. Falls back to the legacy single `category`. */
export const artCats = (a) => (a?.categories?.length ? a.categories : [a?.category].filter(Boolean));
