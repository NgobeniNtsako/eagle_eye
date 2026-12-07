import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Search, X } from "lucide-react";
import { CATEGORIES } from "@/lib/categories";
import { Logo } from "./Logo";
import { Ticker } from "./Ticker";
import { SocialLinks } from "./Social";

const SearchOverlay = ({ onClose }) => {
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const submit = (e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); onClose(); };
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-[#0d0f11]/95 backdrop-blur-xl" data-testid="search-overlay">
      <button onClick={onClose} data-testid="search-overlay-close" className="absolute right-6 top-6 text-white/70 hover:text-[#F2B705]"><X className="h-7 w-7" /></button>
      <motion.form onSubmit={submit} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="mx-auto mt-[22vh] max-w-3xl px-6">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#F2B705]">Search the archive</p>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} data-testid="search-overlay-input" placeholder="Illegal mining, Stilfontein, platinum…"
          className="mt-4 w-full border-b-2 border-[#2E3440] bg-transparent pb-4 font-display text-4xl text-white placeholder:text-white/25 focus:border-[#F2B705] focus:outline-none sm:text-5xl" />
        <p className="mt-4 text-sm text-[#A8B0BA]">Press Enter to search every story we have ever published.</p>
      </motion.form>
    </motion.div>
  );
};

export const Header = () => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const linkCls = ({ isActive }) => `relative whitespace-nowrap py-3 font-mono text-[0.68rem] uppercase tracking-[0.18em] transition-colors ${isActive ? "text-[#F2B705]" : "text-[#A8B0BA] hover:text-white"}`;
  return (
    <>
      <Ticker />
      <header data-testid="site-header" className={`sticky top-0 z-50 border-b border-[#2E3440] transition-[background-color] duration-300 ${scrolled ? "bg-[#121417]/90 backdrop-blur-xl" : "bg-[#121417]"}`}>
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-6 px-5 py-3 lg:px-10">
          <Logo />
          <div className="flex items-center gap-2">
            <SocialLinks size="sm" className="mr-2 hidden xl:flex" testid="header-social" />
            <Link to="/about" data-testid="nav-about-link" className="hidden px-3 font-mono text-[0.7rem] uppercase tracking-[0.2em] text-[#A8B0BA] hover:text-white md:block">About</Link>
            <button onClick={() => setSearch(true)} data-testid="nav-search-button" aria-label="Search" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2E3440] text-white transition-colors hover:border-[#F2B705] hover:text-[#F2B705]"><Search className="h-4 w-4" /></button>
            <button onClick={() => setOpen(!open)} data-testid="nav-menu-toggle" aria-label="Menu" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2E3440] text-white lg:hidden">{open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</button>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-[1400px] gap-6 overflow-x-auto px-10 no-scrollbar lg:flex" data-testid="category-nav">
          <NavLink to="/" end className={linkCls} data-testid="nav-home-link">Home</NavLink>
          {CATEGORIES.map((c) => (
            <NavLink key={c.slug} to={`/category/${c.slug}`} className={linkCls} data-testid={`nav-cat-${c.slug}`}>{c.short}</NavLink>
          ))}
        </nav>
        <AnimatePresence>
          {open && (
            <motion.nav initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden border-t border-[#2E3440] lg:hidden" data-testid="mobile-nav">
              <div className="grid grid-cols-2 gap-1 px-5 py-4">
                {[{ slug: "", short: "Home" }, ...CATEGORIES, { slug: "about", short: "About Us" }].map((c) => (
                  <Link key={c.short} to={c.slug === "" ? "/" : c.slug === "about" ? "/about" : `/category/${c.slug}`} data-testid={`mobile-nav-${c.slug || "home"}`} className="py-2 font-mono text-xs uppercase tracking-[0.18em] text-[#A8B0BA] hover:text-[#F2B705]">{c.short}</Link>
                ))}
              </div>
              <SocialLinks className="border-t border-[#2E3440] px-5 py-4" testid="mobile-social" />
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
      <AnimatePresence>{search && <SearchOverlay onClose={() => setSearch(false)} />}</AnimatePresence>
    </>
  );
};
