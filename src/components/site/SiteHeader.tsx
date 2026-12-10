"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV } from "@/config/nav";
import { NavWallet } from "@/components/wallet/WalletButton";
import { CloseIcon, MenuIcon } from "@/components/site/Icons";
import { Wordmark } from "@/components/site/Mark";
import { HeartbeatChip } from "@/components/site/HeartbeatChip";

export function SiteHeader() {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [solid, setSolid] = useState(false);
  const open = openAt === path;
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`sticky top-0 z-40 border-b transition-colors duration-200 ${solid || open ? "border-line bg-night/90 backdrop-blur-md" : "border-transparent bg-night"}`} data-testid="header">
      <div className="wrap flex h-16 items-center gap-3">
        <Link href="/" aria-label="QuantSecurity home" className="shrink-0">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 xl:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`rounded-full px-3 py-1.5 text-[15px] font-normal transition-colors ${active(n.href) ? "text-ink" : "text-mute hover:text-ink"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <span className="hidden md:inline-flex">
            <HeartbeatChip />
          </span>
          <NavWallet />
          <button type="button" className="qs-iconbtn xl:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpenAt(open ? null : path)} data-testid="menu-toggle">
            {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
          </button>
        </div>
      </div>
      {open ? (
        <nav aria-label="Mobile" className="border-t border-line bg-night xl:hidden" data-testid="mobile-nav" style={{ animation: "slideInRight .25s var(--ease-std)" }}>
          <div className="wrap grid gap-1 py-3">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-xl px-3 py-2.5 text-[16px] ${active(n.href) ? "bg-white/10" : "text-mute"}`}>
                {n.label}
              </Link>
            ))}
            <Link href="/roadmap" className="rounded-xl px-3 py-2.5 text-[16px] text-mute">Roadmap</Link>
            <div className="px-3 pt-2 md:hidden">
              <HeartbeatChip />
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
