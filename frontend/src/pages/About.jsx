import { useEffect, useState } from "react";
import { GraduationCap, Mail, MapPin, Phone } from "lucide-react";
import { api, mediaUrl } from "@/lib/api";
import { initials } from "@/lib/format";
import { useSeo } from "@/lib/useSeo";
import { LogoMark } from "@/components/site/Logo";
import { Reveal } from "@/components/site/Reveal";
import { SocialList } from "@/components/site/Social";
import { CATEGORIES } from "@/lib/categories";

/** "063 044 5099" -> "tel:+27630445099" (South African local numbers get the +27 prefix). */
const telHref = (phone) => { const d = (phone || "").replace(/[^\d+]/g, ""); return `tel:${d.startsWith("0") ? `+27${d.slice(1)}` : d}`; };

const TeamCard = ({ m, i }) => (
  <Reveal delay={i * 0.12}>
    <article className="group grid overflow-hidden bg-white sm:grid-cols-[240px_1fr]" data-testid={`team-card-${i}`}>
      <div className="relative aspect-[4/5] overflow-hidden bg-[#1C2026] sm:aspect-auto">
        {m.photo ? <img src={mediaUrl(m.photo)} alt={m.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover grayscale transition-[filter,transform] duration-700 group-hover:scale-105 group-hover:grayscale-0" />
          : <span className="absolute inset-0 flex items-center justify-center font-display text-6xl font-bold text-[#F2B705]">{initials(m.name)}</span>}
      </div>
      <div className="p-8">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.3em] text-[#C99400]">{m.title}</p>
        <h3 className="mt-2 font-display text-4xl font-bold leading-none">{m.name}</h3>
        {!!m.education?.length && <>
          <p className="mt-6 flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#8A847A]"><GraduationCap className="h-4 w-4" />Education</p>
          <ul className="mt-3 space-y-1.5 text-sm text-[#3a3731]">{m.education.map((e) => <li key={e} className="flex gap-2"><span className="text-[#F2B705]">◆</span>{e}</li>)}</ul>
        </>}
        {(m.phone || m.email) && <div className="mt-6 space-y-1.5 border-t border-[#EEE8DC] pt-4 text-sm">
          {m.phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-[#C99400]" /><a href={telHref(m.phone)} data-testid={`team-phone-${i}`}>{m.phone}</a></p>}
          {m.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-[#C99400]" /><a href={`mailto:${m.email}`} className="break-all hover:text-[#C99400]" data-testid={`team-email-${i}`}>{m.email}</a></p>}
        </div>}
      </div>
    </article>
  </Reveal>
);

export default function About() {
  const [team, setTeam] = useState(null);
  useEffect(() => { api.get("/team").then((r) => setTeam(r.data)).catch(() => setTeam([])); }, []);
  useSeo({ title: "About us", description: "Eagle Mining Eye Projects is an independent South African digital news platform covering the mining industry and the people and communities connected to it." });
  return (
    <div data-testid="about-page">
      <section className="relative overflow-hidden bg-[#121417] ee-grain">
        <div className="mx-auto grid max-w-[1400px] items-center gap-14 px-5 py-24 lg:grid-cols-[1fr_420px] lg:px-10">
          <Reveal>
            <p className="font-mono text-[0.7rem] uppercase tracking-[0.35em] text-[#F2B705]">About Eagle Mining Eye Projects</p>
            <h1 className="mt-5 font-display text-5xl font-bold leading-[0.98] text-white sm:text-6xl">Keeping a sharp eye on South Africa's mining industry.</h1>
            <p className="mt-8 max-w-2xl text-lg leading-relaxed text-[#C9C4BA]">Eagle Mining Eye Projects is an independent South African digital news platform covering the mining industry and the people and communities connected to it.</p>
          </Reveal>
          <Reveal delay={0.15}><LogoMark className="aspect-[1.45] w-full" testid="about-logo" /></Reveal>
        </div>
      </section>
      <section className="mx-auto grid max-w-[1400px] gap-14 px-5 py-24 lg:grid-cols-2 lg:px-10">
        <Reveal>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">Our focus</p>
          <p className="mt-4 font-read text-xl leading-relaxed">The platform focuses on mining industry developments, investigative journalism, community stories, mineworker perspectives, business developments, environmental issues and government regulations.</p>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">Our objective</p>
          <p className="mt-4 font-read text-xl leading-relaxed">To provide relevant, informative and independent coverage of the mining industry and the people whose lives are connected to it.</p>
          <div className="mt-8 flex flex-wrap gap-2">{CATEGORIES.map((c) => <span key={c.slug} className={`px-2 py-1 font-mono text-[0.6rem] uppercase tracking-widest ${c.badge}`}>{c.short}</span>)}</div>
        </Reveal>
      </section>
      {team?.length !== 0 && <section className="bg-[#EDEAE3] py-24" data-testid="team-section">
        <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">The newsroom</p>
          <h2 className="mb-12 mt-2 font-display text-4xl font-bold">Our team</h2>
          <div className="grid gap-8 xl:grid-cols-2">{(team || []).map((m, i) => <TeamCard key={m.id} m={m} i={i} />)}</div>
        </div>
      </section>}
      <section id="contact" className="mx-auto max-w-[1400px] px-5 py-24 lg:px-10" data-testid="contact-section">
        <div className="grid gap-12 border-t-4 border-[#121417] pt-10 lg:grid-cols-3">
          <h2 className="font-display text-4xl font-bold">Contact the newsroom</h2>
          <div className="space-y-4 text-lg">
            <p className="flex items-center gap-3"><Phone className="h-5 w-5 text-[#C99400]" /><a href="tel:+27630445099" data-testid="contact-phone">063 044 5099</a></p>
            <p className="flex items-center gap-3"><Mail className="h-5 w-5 text-[#C99400]" /><a href="mailto:eagleeyeprojects1@gmail.com" className="break-all hover:text-[#C99400]" data-testid="contact-email">eagleeyeprojects1@gmail.com</a></p>
            <p className="flex items-center gap-3"><MapPin className="h-5 w-5 text-[#C99400]" />Johannesburg, South Africa</p>
          </div>
          <div>
            <p className="text-[#5b574f]">Have a tip, a document or a story from your community? Reach out. Sources are protected and every lead is treated with care.</p>
            <SocialList className="mt-6" />
          </div>
        </div>
      </section>
    </div>
  );
}
