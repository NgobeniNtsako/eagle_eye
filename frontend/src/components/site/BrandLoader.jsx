import { motion } from "framer-motion";
import { LOGO_URL } from "@/lib/api";

export const BrandLoader = ({ full = false, label = "Loading" }) => (
  <div data-testid="brand-loader" className={`flex flex-col items-center justify-center gap-5 ${full ? "fixed inset-0 z-[100] bg-[#0d0f11]" : "py-32"}`}>
    <motion.div
      className="relative h-24 w-36 overflow-hidden rounded-sm bg-black"
      animate={{ opacity: [0.55, 1, 0.55], scale: [0.98, 1, 0.98] }}
      transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
    >
      <img src={LOGO_URL} alt="Eagle Eye Mining Projects" className="h-full w-full object-contain" />
    </motion.div>
    <div className="h-[2px] w-40 overflow-hidden bg-[#2E3440]">
      <motion.div className="h-full w-1/3 bg-[#F2B705]" animate={{ x: ["-100%", "300%"] }} transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }} />
    </div>
    <span className={`font-mono text-[0.65rem] uppercase tracking-[0.35em] ${full ? "text-[#A8B0BA]" : "text-[#8A847A]"}`}>{label}</span>
  </div>
);
