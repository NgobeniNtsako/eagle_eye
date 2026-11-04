import { motion } from "framer-motion";

export const Reveal = ({ children, delay = 0, y = 28, className = "", as = "div" }) => {
  const M = motion[as];
  return (
    <M className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </M>
  );
};

export const SectionHead = ({ kicker, title, to, dark = false, linkLabel = "View all", testid }) => (
  <div className="mb-10 flex items-end justify-between gap-6 border-b pb-4" style={{ borderColor: dark ? "#2E3440" : "#DDD6C9" }}>
    <div>
      <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em] text-[#C99400]">{kicker}</p>
      <h2 className={`mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl ${dark ? "text-white" : "text-[#121417]"}`}>{title}</h2>
    </div>
    {to && (
      <a href={to} data-testid={testid} className={`group shrink-0 font-mono text-xs uppercase tracking-[0.2em] ${dark ? "text-[#A8B0BA] hover:text-[#F2B705]" : "text-[#5b574f] hover:text-[#121417]"}`}>
        <span className="ee-link-underline pb-1">{linkLabel} →</span>
      </a>
    )}
  </div>
);
