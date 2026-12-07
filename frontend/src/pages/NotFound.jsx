import { Link } from "react-router-dom";
import { LogoMark } from "@/components/site/Logo";
import { ROBOTS_NOINDEX, useSeo } from "@/lib/useSeo";

export default function NotFound() {
  useSeo({ title: "Page not found", description: "This page could not be found.", robots: ROBOTS_NOINDEX });
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-5 text-center" data-testid="not-found">
      <LogoMark className="h-20 w-[120px]" />
      <h1 className="font-display text-5xl font-bold">This shaft is sealed.</h1>
      <p className="text-[#5b574f]">The page you're looking for doesn't exist or has been moved.</p>
      <Link to="/" className="bg-[#121417] px-6 py-3 font-mono text-xs uppercase tracking-[0.25em] text-[#F2B705]" data-testid="not-found-home-link">Back to the front page</Link>
    </section>
  );
}
