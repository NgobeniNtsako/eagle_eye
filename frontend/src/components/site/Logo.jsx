import { Link } from "react-router-dom";
import { LOGO_SRC } from "@/lib/api";

export const LogoMark = ({ className = "h-11 w-16", testid }) => (
  <span data-testid={testid} className={`inline-flex items-center justify-center ${className}`}>
    <img src={LOGO_SRC} alt="Eagle Mining Eye Projects logo" className="h-full w-full object-contain [filter:drop-shadow(0_0_1px_rgba(255,255,255,.55))_drop-shadow(0_2px_8px_rgba(0,0,0,.25))]" />
  </span>
);

export const Logo = ({ dark = true, to = "/", testid = "site-logo-link" }) => (
  <Link to={to} data-testid={testid} className="group flex items-center gap-3">
    <LogoMark className="h-14 w-[68px] transition-transform duration-300 group-hover:scale-105" />
    <span className="leading-none">
      <span className={`block whitespace-nowrap font-display text-[1.2rem] font-bold tracking-tight sm:text-[1.45rem] ${dark ? "text-white" : "text-[#121417]"}`}>Eagle Mining Eye</span>
      <span className="block font-mono text-[0.6rem] uppercase tracking-[0.32em] text-[#F2B705]">Projects</span>
    </span>
  </Link>
);
