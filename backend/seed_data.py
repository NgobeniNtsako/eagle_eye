"""Sample (placeholder) articles for development. Every record is flagged is_placeholder=True."""
import math
import re
import uuid
from datetime import datetime, timezone

from categories import CATEGORY_NAMES

IMG = {
    "pit": "https://images.pexels.com/photos/2892618/pexels-photo-2892618.jpeg?auto=compress&cs=tinysrgb&w=1600",
    "drone": "https://images.pexels.com/photos/6542371/pexels-photo-6542371.jpeg?auto=compress&cs=tinysrgb&w=1600",
    "truck": "https://images.unsplash.com/photo-1523660778745-247ed0bcce31?auto=format&fit=crop&w=1600&q=80",
    "road": "https://images.unsplash.com/photo-1654461339456-66664ede67dd?auto=format&fit=crop&w=1600&q=80",
    "aerial": "https://images.unsplash.com/photo-1518620664663-35a1f6378ec6?auto=format&fit=crop&w=1600&q=80",
    "canyon": "https://images.unsplash.com/photo-1567097957353-cad2ca7ae955?auto=format&fit=crop&w=1600&q=80",
    "valley": "https://images.unsplash.com/photo-1654461339694-128902c5c075?auto=format&fit=crop&w=1600&q=80",
    "cave": "https://images.unsplash.com/photo-1681298357240-61ce20489514?auto=format&fit=crop&w=1600&q=80",
    "miner_dark": "https://images.unsplash.com/photo-1713981171819-252f6101dc60?auto=format&fit=crop&w=1600&q=80",
    "miner_tunnel": "https://images.unsplash.com/photo-1555035325-b369a24ecd7a?auto=format&fit=crop&w=1600&q=80",
    "miner_smile": "https://images.unsplash.com/photo-1679679811837-c28b2586f533?auto=format&fit=crop&w=1600&q=80",
    "community": "https://images.unsplash.com/photo-1515658323406-25d61c141a6e?auto=format&fit=crop&w=1600&q=80",
    "market": "https://images.unsplash.com/photo-1509099955921-f0b4ed0c175c?auto=format&fit=crop&w=1600&q=80",
    "street": "https://images.unsplash.com/photo-1662534263409-c7d8a58d7744?auto=format&fit=crop&w=1600&q=80",
    "girl": "https://images.unsplash.com/photo-1509099863731-ef4bff19e808?auto=format&fit=crop&w=1600&q=80",
    "gold": "https://images.pexels.com/photos/33539235/pexels-photo-33539235.jpeg?auto=compress&cs=tinysrgb&w=1600",
    "platinum": "https://images.pexels.com/photos/8442325/pexels-photo-8442325.jpeg?auto=compress&cs=tinysrgb&w=1600",
    "bars": "https://images.unsplash.com/photo-1718752773168-a44aa1601ddd?auto=format&fit=crop&w=1600&q=80",
    "bars_dark": "https://images.unsplash.com/photo-1762463176312-1757d5125c85?auto=format&fit=crop&w=1600&q=80",
}

BODY = {
    "news": ["Officials confirmed the development on Tuesday morning, with stakeholders across the sector reacting within hours.",
             "Industry observers say the announcement could shift production schedules for the remainder of the financial year.",
             "Eagle Mining Eye will continue to update this story as more information becomes available from the companies and regulators involved."],
    "mines": ["The operation, which employs several thousand people directly and through contractors, has been under expansion for three years.",
              "Management says the new shaft infrastructure will extend the life of mine by more than a decade, subject to commodity prices.",
              "Contractors on site describe a complex logistical exercise, with ore hauled along newly graded roads to the processing plant."],
    "communities": ["For residents of the surrounding villages, the mine is both a lifeline and a source of deep frustration.",
                    "\"We were promised water, clinics and jobs for our children,\" one long-time resident told Eagle Mining Eye. \"Some of it came. Much of it did not.\"",
                    "Community leaders are now calling for a transparent review of social and labour plan commitments made more than a decade ago."],
    "illegal-mining": ["Disused shafts across the Witwatersrand remain open, unsealed and accessible, despite repeated pledges to rehabilitate them.",
                       "Informal miners, often referred to as zama zamas, descend for weeks at a time, relying on networks above ground for food and supplies.",
                       "Police operations have resulted in hundreds of arrests, yet experts argue enforcement alone will not address the economics driving the trade."],
    "mineworkers": ["Shift workers begin their day before dawn, travelling by bus and cage to working faces more than two kilometres underground.",
                    "Unions say heat, ventilation and fatigue remain the most pressing safety concerns, alongside wage negotiations.",
                    "\"Every worker wants to go home in the same condition they arrived,\" a shop steward said. \"That is the minimum we ask.\""],
    "government": ["The proposed amendments were published in the Government Gazette for a 60-day public comment period.",
                   "The Department of Mineral and Petroleum Resources says the changes aim to streamline licensing while strengthening compliance.",
                   "Industry bodies have welcomed parts of the draft, but warn that regulatory uncertainty continues to weigh on new investment."],
    "investigations": ["Over several months, Eagle Mining Eye reviewed documents, interviewed sources and visited sites in three provinces.",
                       "The records point to a pattern of missed deadlines, unexplained payments and rehabilitation guarantees that were never fully funded.",
                       "Several of the parties named were approached for comment. Their responses, where received, are included in full below."],
    "business": ["Shares in the group moved sharply on the JSE after the trading update, as analysts revised earnings forecasts.",
                 "Higher rand-denominated metal prices offset weaker volumes, although input costs, including electricity, rose by double digits.",
                 "The board declared an interim dividend and reiterated its capital allocation framework, prioritising balance-sheet strength."],
    "environment": ["Water samples collected downstream of the tailings facility show elevated levels of sulphates and heavy metals.",
                    "Environmental groups argue that acid mine drainage is one of South Africa's most serious long-term legacies of mining.",
                    "Rehabilitation specialists say progressive closure and community-led land use planning offer a realistic path forward."],
    "opinion": ["South Africa's mining story has always been about more than tonnes and rand. It is about people, land and the promises we make to both.",
                "If we are serious about a just transition, we must stop treating host communities as an afterthought in boardroom decisions.",
                "The coming decade will test whether policy, capital and communities can finally pull in the same direction."],
}

ARTICLES = [
    ("news", "Load-shedding reprieve lifts output at Mpumalanga coal mines", "Producers report steadier operations as grid pressure eases through winter", "Eagle Mining Eye Newsroom", "2026-05-28", "truck", True),
    ("news", "Rail freight backlog eases as Transnet clears export corridor", "Miners welcome improved line performance but warn gains remain fragile", "Nonhlanhla Mhlongo", "2026-05-20", "road", False),
    ("news", "Underground fire forces evacuation at Free State gold shaft", "All workers accounted for after overnight incident, company confirms", "Eagle Mining Eye Newsroom", "2025-11-03", "miner_dark", False),
    ("mines", "Inside the platinum belt's newest deep-level shaft", "A R12bn project promises 20 more years of production in the North West", "Lucky Mhlongo", "2026-05-15", "pit", True),
    ("mines", "Northern Cape iron ore mine expands pit after record year", "New haul roads and fleet upgrades aim to lift volumes by 15%", "Eagle Mining Eye Newsroom", "2025-08-12", "drone", False),
    ("mines", "Limpopo chrome operation resumes after safety stoppage", "Section 54 notice lifted following inspection by regulators", "Nonhlanhla Mhlongo", "2024-03-19", "aerial", False),
    ("communities", "Living in the shadow of the headgear", "Families in a Rustenburg village on decades of promises, progress and dust", "Lucky Mhlongo", "2026-05-22", "community", True),
    ("communities", "The women running a market economy around a mine gate", "Traders on how shift changes and wage days shape their livelihoods", "Nonhlanhla Mhlongo", "2025-06-09", "market", False),
    ("communities", "Youth skills centre opens in Sekhukhune mining town", "Local learners trained in welding, mechanics and digital skills", "Eagle Mining Eye Newsroom", "2023-09-14", "girl", False),
    ("illegal-mining", "Zama zamas and the abandoned shafts of the West Rand", "How unsealed mines became an underground economy worth billions", "Lucky Mhlongo", "2023-07-21", "cave", True),
    ("illegal-mining", "Police raid uncovers illegal gold processing site in Ekurhuleni", "Mercury, equipment and unprocessed ore seized in dawn operation", "Eagle Mining Eye Newsroom", "2023-02-08", "miner_tunnel", False),
    ("illegal-mining", "Stilfontein standoff: the human cost of shaft sieges", "Families wait for news as authorities and informal miners remain at an impasse", "Lucky Mhlongo", "2025-01-16", "miner_dark", False),
    ("mineworkers", "Two kilometres down: a day with a rock drill operator", "A first-person account of heat, noise and pride at the working face", "Lucky Mhlongo", "2026-05-10", "miner_smile", True),
    ("mineworkers", "Unions table new wage demands ahead of gold sector talks", "Labour seeks inflation-beating increases and improved living-out allowances", "Nonhlanhla Mhlongo", "2025-04-02", "miner_tunnel", False),
    ("mineworkers", "Silicosis claimants receive first payouts from settlement trust", "Former workers and their families on years of waiting for compensation", "Eagle Mining Eye Newsroom", "2022-10-27", "miner_dark", False),
    ("government", "Draft Mineral Resources amendment opens for public comment", "Proposed changes to licensing, ownership and compliance explained", "Nonhlanhla Mhlongo", "2026-04-30", "valley", False),
    ("government", "Parliament committee grills department on licence backlog", "MPs demand timelines as thousands of applications remain pending", "Eagle Mining Eye Newsroom", "2025-09-18", "canyon", False),
    ("government", "New mine closure regulations: what changes for operators", "Financial provisioning rules tighten in long-awaited update", "Lucky Mhlongo", "2024-06-05", "aerial", False),
    ("investigations", "The rehabilitation money that disappeared", "An Eagle Mining Eye investigation into unfunded mine closure guarantees", "Lucky Mhlongo", "2026-05-25", "drone", True),
    ("investigations", "Ghost contracts: tracing tenders at a state-linked mine", "Documents reveal payments to companies with no track record", "Lucky Mhlongo", "2024-11-12", "pit", False),
    ("investigations", "Who owns the dust? Tailings reprocessing and the missing permits", "A paper trail across three provinces", "Lucky Mhlongo", "2023-05-30", "valley", False),
    ("business", "PGM miners brace for leaner year as basket price softens", "Producers weigh cost cuts, shaft closures and capital discipline", "Nonhlanhla Mhlongo", "2026-05-18", "platinum", False),
    ("business", "Gold's record run boosts JSE-listed producers", "Rand gold price above R1.4m/kg drives strong interim results", "Eagle Mining Eye Newsroom", "2025-10-07", "gold", True),
    ("business", "Junior miners turn to battery metals for growth", "Manganese, lithium and copper projects attract new capital", "Nonhlanhla Mhlongo", "2023-11-21", "bars_dark", False),
    ("environment", "Acid mine drainage threatens Vaal River catchment", "Scientists warn treatment capacity is not keeping pace", "Lucky Mhlongo", "2026-05-05", "canyon", False),
    ("environment", "From dumps to grasslands: rehabilitating old tailings", "Inside a project returning mined land to productive use", "Nonhlanhla Mhlongo", "2025-03-11", "valley", False),
    ("environment", "Communities push back against new coal expansion in Mpumalanga", "Air quality and water concerns dominate public hearings", "Eagle Mining Eye Newsroom", "2022-08-16", "road", False),
    ("opinion", "A just transition must start with mining towns, not end there", "Policy that forgets host communities will fail", "Lucky Mhlongo", "2026-05-27", "community", False),
    ("opinion", "Why sealing abandoned shafts is a national security issue", "Illegal mining is not just a policing problem", "Lucky Mhlongo", "2024-08-22", "cave", False),
    ("opinion", "The case for publishing every social and labour plan", "Transparency is the cheapest accountability tool we have", "Nonhlanhla Mhlongo", "2023-04-13", "street", False),
]

TAGS = {
    "news": ["breaking", "production"], "mines": ["operations", "platinum"], "communities": ["community", "social labour plan"],
    "illegal-mining": ["zama zamas", "illegal mining", "gauteng"], "mineworkers": ["labour", "safety", "unions"],
    "government": ["DMPR", "regulation", "policy"], "investigations": ["investigation", "accountability"],
    "business": ["JSE", "markets", "commodities"], "environment": ["water", "rehabilitation", "ESG"],
    "opinion": ["analysis", "just transition"],
}


def _body(cat: str, title: str, img: str) -> str:
    p = BODY[cat]
    return (
        f"<p>{p[0]} This placeholder report on <em>{title.lower()}</em> is sample content used during development.</p>"
        f"<p>{p[1]}</p><h2>What we know so far</h2><p>{p[2]}</p>"
        f"<figure><img src=\"{IMG[img]}\" alt=\"{title}\"><figcaption>Placeholder photograph. Image for illustration only.</figcaption></figure>"
        "<blockquote><p>Mining touches every part of South African life, from the rand in your pocket to the water in your tap.</p></blockquote>"
        "<ul><li>Key stakeholders have been approached for comment.</li><li>Figures quoted are illustrative placeholders.</li><li>This story will be updated.</li></ul>"
        f"<p>{p[0]} {p[2]}</p>"
    )


def build_articles():
    out = []
    for cat, title, sub, author, date, img, featured in ARTICLES:
        html = _body(cat, title, img)
        text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()
        ts = f"{date}T08:30:00+00:00"
        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:80]
        out.append({
            "id": str(uuid.uuid4()), "client_id": None, "slug": slug, "title": title, "subtitle": sub,
            "content_html": html, "content_text": text, "featured_image": IMG[img], "featured_image_alt": title,
            "featured_image_caption": "Placeholder photograph", "category": cat, "categories": [cat], "category_name": CATEGORY_NAMES[cat],
            "tags": TAGS[cat], "author_name": author, "seo_title": title, "seo_description": sub, "featured": featured,
            "reading_time": max(1, math.ceil(len(text.split()) / 220)), "status": "published", "published_at": ts,
            "created_at": ts, "updated_at": datetime.now(timezone.utc).isoformat(), "version": 1,
            "deleted": False, "deleted_at": None, "is_placeholder": True,
        })
    return out


# The original About-page team, seeded once so it can be edited from the desk's Team page.
TEAM = [
    ("Lucky Mhlongo", "Founder & Editor", "https://images.pexels.com/photos/30133734/pexels-photo-30133734.jpeg?auto=compress&cs=tinysrgb&w=800", "063 044 5099",
     ["BA Journalism", "Investigative Journalism", "Media and Society", "Strategic Communications", "BA Honours Journalism, University of Johannesburg"]),
    ("Nonhlanhla Mhlongo", "Marketing & Editorial", "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80", "",
     ["BA in Marketing & English"]),
]


def build_team():
    now = datetime.now(timezone.utc).isoformat()
    return [{"id": str(uuid.uuid4()), "name": name, "title": title, "photo": photo, "phone": phone, "email": "eagleeyeprojects1@gmail.com",
             "education": edu, "order": i, "created_at": now, "updated_at": now}
            for i, (name, title, photo, phone, edu) in enumerate(TEAM)]
