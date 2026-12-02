"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/session";
import { CHAIN, escrowAddress } from "@/lib/chain";
import { BackNav } from "@/components/BackNav";
import { LoopWordmark } from "@/components/LoopMark";
import { SiteFooter } from "@/components/SiteFooter";

const links = [
  { href: "/market", label: "Market" },
  { href: "/create", label: "Sell" },
  { href: "/orders", label: "Orders" },
  { href: "/keys", label: "Keys" },
  { href: "/demo", label: "Outsider demo" },
];

function linkActive(href: string, path: string) {
  if (href === "/market") return path === "/market" || path.startsWith("/listing/");
  if (href === "/orders") return path === "/orders" || path.startsWith("/order/");
  return path === href;
}

function NavLinks({ path, className }: { path: string; className: string }) {
  return (
    <nav aria-label="Primary" className={className}>
      {links.map((l) => {
        const active = linkActive(l.href, path);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition ${
              active ? "bg-surface-2 text-accent-strong ring-1 ring-line" : "text-muted hover:text-ink"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { account, wallet, mode, status, connectQorex, createLocal, disconnect, ready } = useSession();
  const escrow = escrowAddress();
  const isHome = path === "/";
  const shownAddr = mode === "qorex" && wallet?.evmAddress ? wallet.evmAddress : account?.address.hex;

  return (
    <div className="loop-grid flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface-2 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/75 backdrop-blur-xl">
        {isHome ? (
          <div className="mx-auto flex max-w-shell items-center justify-between gap-4 px-4 py-3">
            <Link href="/" aria-label="Loop home">
              <LoopWordmark />
            </Link>
            <div className="flex items-center gap-2">
              <Link href="/demo" className="hidden text-sm text-muted hover:text-ink sm:inline">
                Outsider demo
              </Link>
              <Link href="/market" className="btn-primary !py-1.5 !text-xs">
                Open Loop
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mx-auto flex max-w-shell flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-6">
                <Link href="/" aria-label="Loop home">
                  <LoopWordmark />
                </Link>
                <NavLinks path={path} className="hidden items-center gap-1 md:flex" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip hidden sm:inline-flex">
                  {CHAIN.cosmosId} · EVM {CHAIN.evmId}
                </span>
                {!escrow && <span className="chip border-warn/40 text-warn">Escrow not deployed</span>}
                {shownAddr ? (
                  <>
                    <span className="chip font-mono text-accent-strong" title={shownAddr}>
                      {shownAddr.slice(0, 6)}…{shownAddr.slice(-4)} · {mode === "qorex" ? "QoreX" : "demo key"}
                    </span>
                    {mode !== "qorex" && (
                      <button className="btn-ghost !py-1.5 !text-xs" onClick={() => void connectQorex()}>
                        QoreX
                      </button>
                    )}
                    <button className="btn-ghost !py-1.5 !text-xs" onClick={disconnect} title="Forget the key in this browser">
                      Reset
                    </button>
                  </>
                ) : (
                  ready && (
                    <>
                      <button className="btn-primary !py-1.5 !text-xs" onClick={() => createLocal("Local")}>
                        Local demo key
                      </button>
                      <button className="btn-ghost !py-1.5 !text-xs" onClick={() => void connectQorex()}>
                        Connect QoreX
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
            <div className="mx-auto max-w-shell px-4 pb-2.5 md:hidden">
              <NavLinks
                path={path}
                className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              />
            </div>
          </>
        )}
        <div aria-live="polite" role="status" className="empty:hidden">
          {status && !isHome && (
            <div className="border-t border-line/60 bg-bg/60 px-4 py-1.5 text-center text-2xs text-muted">{status}</div>
          )}
        </div>
      </header>
      <main
        id="main"
        className={`relative z-[1] mx-auto w-full max-w-shell flex-1 px-4 ${isHome ? "pt-10 md:pt-14" : "py-8"}`}
      >
        {!isHome && <BackNav />}
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
