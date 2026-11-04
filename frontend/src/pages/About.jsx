import { GraduationCap, Mail, MapPin, Phone } from "lucide-react";
import { useSeo } from "@/lib/useSeo";
import { LogoMark } from "@/components/site/Logo";
import { Reveal } from "@/components/site/Reveal";
import { CATEGORIES } from "@/lib/categories";

const TEAM = [
  { name: "Lucky Mhlongo", role: "Founder & Editor", photo: "https://images.pexels.com/photos/30133734/pexels-photo-30133734.jpeg?auto=compress&cs=tinysrgb&w=800", phone: "063 044 5099",
    edu: ["BA Journalism", "Investigative Journalism", "Media and Society", "Strategic Communications", "BA Honours Journalism, University of Johannesburg"] },
  { name: "Nonhlanhla Mhlongo", role: "Marketing & Editorial", photo: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80",
    edu: ["BA in Marketing & English"] },
];

const TeamCard = ({ m, i }) => (
  <Reveal delay={i * 0.12}>
    <article className="group grid overflow-hidden bg-white sm:grid-cols-[240px_1fr]" data-testid={`team-card-${i}`}>
      <div className="relative aspect-[4/5] overflow-hidden bg-[#1C2026] sm:aspect-auto">
        <img src={m.photo} alt={`${m.name} (placeholder photo)`} loading="lazy" className="absolute inset-0 h-full w-full object-cover grayscale transition-[filter,transform] duration-700 group-hover:scale-105 group-hover:grayscale-0" />
        <span className="absolute bottom-2 left-2 bg-black/70 px-2 py-0.5 font-mono text-[0.55rem] uppercase tracking-widest text-white/80">Placeholder photo</span>
      </div>
      <div className="p-8">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.3em] text-[#C99400]">{m.role}</p>
        <h3 className="mt-2 font-display text-4xl font-bold leading-none">{m.name}</h3>
        <p className="mt-6 flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.25em] text-[#8A847A]"><GraduationCap className="h-4 w-4" />Education</p>
        <ul className="mt-3 space-y-1.5 text-sm text-[#3a3731]">{m.edu.map((e) => <li key={e} className="flex gap-2"><span className="text-[#F2B705]">◆</span>{e}</li>)}</ul>
        <div className="mt-6 space-y-1.5 border-t border-[#EEE8DC] pt-4 text-sm">
          {m.phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-[#C99400]" /><a href="tel:+27630445099" data-testid={`team-phone-${i}`}>{m.phone}</a></p>}
          <p className="flex items-center gap-2 text-[#8A847A]"><Mail className="h-4 w-4 text-[#C99400]" />Email: to be added</p>
        </div>
      </div>
    </article>
  </Reveal>
);

export default function About() {
  useSeo({ title: "About us", description: "Eagle Eye Mining Projects is an independent South African digital news platform covering the mining industry and the people and communities connected to it." });
  return (
    <div data-testid="about-page">
      <section className="relative overflow-hidden bg-[#121417] ee-grain">
        <div className="mx-auto grid max-w-[1400px] items-center gap-14 px-5 py-24 lg:grid-cols-[1fr_420px] lg:px-10">
          <Reveal>
            <p className="font-mono text-[0.7rem] uppercase tracking-[0.35em] text-[#F2B705]">About Eagle Eye Mining Projects</p>
            <h1 className="mt-5 font-display text-5xl font-bold leading-[0.98] text-white sm:text-6xl">Keeping a sharp eye on South Africa's mining industry.</h1>
            <p className="mt-8 max-w-2xl text-lg leading-relaxed text-[#C9C4BA]">Eagle Eye Mining Projects is an independent South African digital news platform covering the mining industry and the people and communities connected to it.</p>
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
      <section className="bg-[#EDEAE3] py-24" data-testid="team-section">
        <div className="mx-auto max-w-[1400px] px-5 lg:px-10">
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">The newsroom</p>
          <h2 className="mb-12 mt-2 font-display text-4xl font-bold">Our team</h2>
          <div className="grid gap-8 xl:grid-cols-2">{TEAM.map((m, i) => <TeamCard key={m.name} m={m} i={i} />)}</div>
        </div>
      </section>
      <section id="contact" className="mx-auto max-w-[1400px] px-5 py-24 lg:px-10" data-testid="contact-section">
        <div className="grid gap-12 border-t-4 border-[#121417] pt-10 lg:grid-cols-3">
          <h2 className="font-display text-4xl font-bold">Contact the newsroom</h2>
          <div className="space-y-4 text-lg">
            <p className="flex items-center gap-3"><Phone className="h-5 w-5 text-[#C99400]" /><a href="tel:+27630445099" data-testid="contact-phone">063 044 5099</a></p>
            <p className="flex items-center gap-3"><Mail className="h-5 w-5 text-[#C99400]" />Email address to be added</p>
            <p className="flex items-center gap-3"><MapPin className="h-5 w-5 text-[#C99400]" />Johannesburg, South Africa</p>
          </div>
          <p className="text-[#5b574f]">Have a tip, a document or a story from your community? Reach out. Sources are protected and every lead is treated with care.</p>
        </div>
      </section>
    </div>
  );
}
