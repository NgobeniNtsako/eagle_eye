import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { CATEGORIES } from "@/lib/categories";
import { LogoMark } from "./Logo";

export const Footer = () => (
  <footer data-testid="site-footer" className="relative overflow-hidden bg-[#0d0f11] text-[#A8B0BA] ee-grain">
    <div className="ee-hazard h-1.5 opacity-80" />
    <div className="mx-auto grid max-w-[1400px] gap-14 px-5 py-20 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-10">
      <div>
        <div className="flex items-center gap-4">
          <LogoMark className="h-20 w-[120px]" testid="footer-logo" />
          <div>
            <p className="font-display text-3xl font-bold text-white">Eagle Eye</p>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.32em] text-[#F2B705]">Mining Projects</p>
          </div>
        </div>
        <p className="mt-6 max-w-md text-sm leading-relaxed">An independent South African digital news platform covering the mining industry and the people, businesses and communities connected to it.</p>
        <div className="mt-6 space-y-2 text-sm">
          <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-[#F2B705]" /><a href="tel:+27630445099" data-testid="footer-phone">063 044 5099</a></p>
          <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-[#F2B705]" />Newsroom email: to be added</p>
          <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[#F2B705]" />Johannesburg, South Africa</p>
        </div>
      </div>
      <div>
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-white">Sections</p>
        <ul className="mt-5 grid grid-cols-2 gap-2 text-sm">
          {CATEGORIES.map((c) => <li key={c.slug}><Link to={`/category/${c.slug}`} className="hover:text-[#F2B705]" data-testid={`footer-cat-${c.slug}`}>{c.short}</Link></li>)}
        </ul>
      </div>
      <div>
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-white">Publication</p>
        <ul className="mt-5 space-y-2 text-sm">
          <li><Link to="/about" className="hover:text-[#F2B705]" data-testid="footer-about-link">About us & team</Link></li>
          <li><Link to="/search" className="hover:text-[#F2B705]" data-testid="footer-search-link">Search the archive</Link></li>
          <li><a href={`${process.env.REACT_APP_BACKEND_URL}/api/sitemap.xml`} className="hover:text-[#F2B705]">Sitemap</a></li>
          <li><Link to="/about#contact" className="hover:text-[#F2B705]">Contact the newsroom</Link></li>
        </ul>
      </div>
    </div>
    <div className="border-t border-[#2E3440]">
      <div className="mx-auto flex max-w-[1400px] flex-col justify-between gap-2 px-5 py-6 font-mono text-[0.65rem] uppercase tracking-[0.2em] sm:flex-row lg:px-10">
        <span>© {new Date().getFullYear()} Eagle Eye Mining Projects. Independent journalism.</span>
        <span>Stories marked “Sample” are placeholder content.</span>
      </div>
    </div>
  </footer>
);
