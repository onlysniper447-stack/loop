"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/session";
import { CHAIN, escrowAddress } from "@/lib/chain";
import { BackNav } from "@/components/BackNav";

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
    <nav className={className}>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
            linkActive(l.href, path) ? "bg-slate-800 text-cyan-200" : "text-slate-300 hover:bg-slate-900"
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { account, mode, status, connectQorex, createLocal, disconnect, ready } = useSession();
  const escrow = escrowAddress();
  const isHome = path === "/";

  return (
    <div className="loop-grid min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        {isHome ? (
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-300 to-violet-400 font-bold text-slate-950">
                L
              </span>
              <div>
                <div className="text-sm font-semibold tracking-wide">Loop</div>
                <div className="text-[11px] text-slate-400">PQ confidential data market</div>
              </div>
            </Link>
            <Link href="/market" className="btn-primary !py-1.5 !text-xs">
              Open Loop
            </Link>
          </div>
        ) : (
          <>
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-6">
                <Link href="/" className="group flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-300 to-violet-400 font-bold text-slate-950">
                    L
                  </span>
                  <div>
                    <div className="text-sm font-semibold tracking-wide">Loop</div>
                    <div className="text-[11px] text-slate-400">PQ confidential data market</div>
                  </div>
                </Link>
                <NavLinks path={path} className="hidden items-center gap-1 md:flex" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300">
                  {CHAIN.cosmosId} · EVM {CHAIN.evmId}
                </span>
                {!escrow && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                    Escrow not deployed
                  </span>
                )}
                {account ? (
                  <>
                    <span className="mono max-w-[10rem] truncate rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-cyan-100">
                      {account.address.hex.slice(0, 8)}…{account.address.hex.slice(-4)} · {mode}
                    </span>
                    <button className="btn-ghost !py-1.5 !text-xs" onClick={() => void connectQorex()}>
                      QoreX
                    </button>
                    <button className="btn-ghost !py-1.5 !text-xs" onClick={disconnect}>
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
            <div className="mx-auto max-w-6xl px-4 pb-3 md:hidden">
              <NavLinks
                path={path}
                className="flex items-center gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              />
            </div>
          </>
        )}
        {status && !isHome && (
          <div className="border-t border-slate-800/60 bg-slate-950/60 px-4 py-1.5 text-center text-[11px] text-slate-400">
            {status}
          </div>
        )}
      </header>
      <main className={isHome ? "mx-auto max-w-6xl px-4 py-12 md:py-16" : "mx-auto max-w-6xl px-4 py-8"}>
        {!isHome && <BackNav />}
        {children}
      </main>
      {!isHome && (
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-center text-xs text-slate-500">
          Plaintext never leaves the browser. Hybrid ML-KEM-1024 + X25519 via QoreSeal. Testnet only — QOR has no
          value.
          <div className="mt-1 text-slate-600">Built for QoreChain Build Before Q-Day</div>
        </footer>
      )}
    </div>
  );
}
