import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Check } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { Reveal } from "./Reveal";

export const Newsletter = () => {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post("/newsletter", { email }); setDone(true); toast.success("You're subscribed to the Eagle Mining Eye briefing."); }
    catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <section className="relative overflow-hidden bg-[#F2B705]" data-testid="newsletter-section">
      <div className="mx-auto grid max-w-[1400px] items-center gap-10 px-5 py-20 lg:grid-cols-2 lg:px-10">
        <Reveal>
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.3em] text-[#121417]/70">The Eagle Mining Eye Briefing</p>
          <h2 className="mt-3 font-display text-4xl font-bold leading-[1.05] text-[#121417] sm:text-5xl">Mining news that matters, in your inbox.</h2>
          <p className="mt-4 max-w-md text-[#121417]/75">Investigations, policy shifts and the stories from mining communities, curated by our newsroom.</p>
        </Reveal>
        <Reveal delay={0.1}>
          {done ? (
            <div data-testid="newsletter-success" className="flex items-center gap-3 font-display text-2xl text-[#121417]"><Check className="h-7 w-7" />Thank you. You're on the list.</div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.co.za" data-testid="newsletter-email-input"
                className="h-14 flex-1 border-2 border-[#121417] bg-transparent px-5 text-[#121417] placeholder:text-[#121417]/50 focus:bg-white/30 focus:outline-none" />
              <button disabled={busy} data-testid="newsletter-submit-button" className="group flex h-14 items-center justify-center gap-2 bg-[#121417] px-8 font-mono text-xs uppercase tracking-[0.2em] text-[#F2B705] transition-colors hover:bg-black disabled:opacity-60">
                {busy ? "Subscribing…" : "Subscribe"}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
            </form>
          )}
        </Reveal>
      </div>
    </section>
  );
};
