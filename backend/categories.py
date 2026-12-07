CATEGORIES = [
    {"slug": "news", "name": "Latest News", "short": "News",
     "tagline": "The fastest-moving stories across South Africa's mining sector, as they break."},
    {"slug": "mines", "name": "Mines", "short": "Mines",
     "tagline": "Shafts, pits, projects and the companies that run them."},
    {"slug": "communities", "name": "Communities & People", "short": "Communities",
     "tagline": "The towns, villages and families whose lives are bound to the mines."},
    {"slug": "illegal-mining", "name": "Illegal Mining", "short": "Illegal Mining",
     "tagline": "Zama zamas, abandoned shafts and the shadow economy beneath our feet."},
    {"slug": "mineworkers", "name": "Mineworkers", "short": "Mineworkers",
     "tagline": "Voices from the working face: labour, wages, health and safety."},
    {"slug": "government", "name": "Government & Regulations", "short": "Government",
     "tagline": "Legislation, licensing, gazettes and the regulators shaping the industry."},
    {"slug": "investigations", "name": "Investigations", "short": "Investigations",
     "tagline": "Long-form, document-driven accountability journalism."},
    {"slug": "business", "name": "Business", "short": "Business",
     "tagline": "Results, deals, commodities and the money moving through mining."},
    {"slug": "environment", "name": "Environment", "short": "Environment",
     "tagline": "Rehabilitation, water, air and the environmental legacy of mining."},
    {"slug": "opinion", "name": "Opinion & Analysis", "short": "Opinion",
     "tagline": "Arguments, commentary and analysis from writers who know the sector."},
]
CATEGORY_SLUGS = {c["slug"] for c in CATEGORIES}
CATEGORY_NAMES = {c["slug"]: c["name"] for c in CATEGORIES}
CATEGORY_BY_SLUG = {c["slug"]: c for c in CATEGORIES}
