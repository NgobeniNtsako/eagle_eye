CATEGORIES = [
    {"slug": "news", "name": "Latest News", "short": "News"},
    {"slug": "mines", "name": "Mines", "short": "Mines"},
    {"slug": "communities", "name": "Communities & People", "short": "Communities"},
    {"slug": "illegal-mining", "name": "Illegal Mining", "short": "Illegal Mining"},
    {"slug": "mineworkers", "name": "Mineworkers", "short": "Mineworkers"},
    {"slug": "government", "name": "Government & Regulations", "short": "Government"},
    {"slug": "investigations", "name": "Investigations", "short": "Investigations"},
    {"slug": "business", "name": "Business", "short": "Business"},
    {"slug": "environment", "name": "Environment", "short": "Environment"},
    {"slug": "opinion", "name": "Opinion & Analysis", "short": "Opinion"},
]
CATEGORY_SLUGS = {c["slug"] for c in CATEGORIES}
CATEGORY_NAMES = {c["slug"]: c["name"] for c in CATEGORIES}
