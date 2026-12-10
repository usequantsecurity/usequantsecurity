import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CaPill } from "@/components/site/CaPill";
import { GithubIcon, XIcon } from "@/components/site/Icons";
import { Mark } from "@/components/site/Mark";

const COLS = [
  { h: "Index", links: [{ href: "/index", t: "Exposure index" }, { href: "/address", t: "Check an address" }, { href: "/prove", t: "Prove an exposure" }] },
  { h: "Evidence", links: [{ href: "/evidence", t: "Contracts and tests" }, { href: "/docs", t: "How it works" }, { href: "/roadmap", t: "Roadmap" }] },
  { h: "Token", links: [{ href: "/token", t: `${BRAND.symbol}` }] },
  {
    h: "Machine readable",
    links: [
      { href: "/api/index", t: "/api/index", ext: true },
      { href: "/api/health", t: "/api/health", ext: true },
      { href: "/api/proof", t: "/api/proof", ext: true },
      { href: "/llms.txt", t: "llms.txt", ext: true },
      { href: CHAIN.explorer, t: "Explorer", ext: true },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-28 border-t border-line bg-night pb-10" data-testid="footer">
      <div className="wrap grid grid-cols-1 gap-10 pt-16 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="grid content-start justify-items-start gap-4">
          <p className="m-0 max-w-[340px] text-[15px] leading-relaxed text-mute">{BRAND.slogan}</p>
          <CaPill testid="footer-ca" />
          <div className="flex gap-2">
            {BRAND.hasX ? (
              <a className="qs-iconbtn border border-line" href={BRAND.x} target="_blank" rel="noreferrer" aria-label={`${BRAND.name} on X`}>
                <XIcon size={14} />
              </a>
            ) : null}
            {hasGithub ? (
              <a className="qs-iconbtn border border-line" href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
                <GithubIcon size={14} />
              </a>
            ) : null}
          </div>
        </div>
        {COLS.map((c) => (
          <div key={c.h}>
            <p className="mb-4 text-[17px] font-normal">{c.h}</p>
            <ul className="grid gap-2.5 text-[15px]">
              {c.links.map((l) => (
                <li key={l.href}>
                  {"ext" in l ? (
                    <a className="text-mute transition-colors hover:text-ink" href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      {l.t}
                    </a>
                  ) : (
                    <Link className="text-mute transition-colors hover:text-ink" href={l.href}>
                      {l.t}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="wrap mt-16 overflow-hidden" aria-hidden="true">
        <div className="flex items-end gap-[1.5vw] leading-none text-white/[0.92]">
          <Mark size={0} className="h-[9vw] w-[9vw] max-h-[132px] max-w-[132px]" />
          <span className="whitespace-nowrap text-[clamp(44px,10.6vw,156px)] font-light tracking-[-0.045em]">QuantSecurity</span>
        </div>
      </div>
      <div className="wrap mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-[13px] text-dim">
        <span>
          {BRAND.name} reads {CHAIN.name} (chain id {CHAIN.id}). Not financial advice; a visible key is not a loss.
        </span>
        <span>MIT licensed code. {BRAND.symbol} token: Concept utility only.</span>
      </div>
    </footer>
  );
}
