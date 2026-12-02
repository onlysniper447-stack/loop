"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchListings, formatEther, type ListingView } from "@/lib/escrow";
import { escrowAddress, CHAIN } from "@/lib/chain";

type Meta = { title?: string; description?: string; preview?: string };

export default function MarketPage() {
  const [listings, setListings] = useState<ListingView[]>([]);
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const escrow = escrowAddress();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!escrow) {
        setLoading(false);
        return;
      }
      try {
        const rows = await fetchListings();
        if (cancelled) return;
        setListings(rows);
        const entries = await Promise.all(
          rows.map(async (l) => {
            try {
              const res = await fetch(l.metadataURI);
              if (!res.ok) return [l.id.toString(), {}] as const;
              return [l.id.toString(), (await res.json()) as Meta] as const;
            } catch {
              return [l.id.toString(), {}] as const;
            }
          }),
        );
        if (!cancelled) setMeta(Object.fromEntries(entries));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [escrow]);

  return (
    <div className="space-y-8">
      <section className="panel overflow-hidden p-8">
        <div className="max-w-2xl space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300/80">
            Encrypted Apps · QoreChain Diana
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
            Sell data, not your secrets.
          </h1>
          <p className="text-base leading-relaxed text-slate-300">
            Loop seals every file to its buyer with{" "}
            <span className="text-cyan-200">ML-KEM-1024</span> (QoreSeal hybrid). Payment sits in
            escrow until the sealed delivery is confirmed. The platform never sees plaintext.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/create" className="btn-primary">
              Create listing
            </Link>
            <Link href="/keys" className="btn-ghost">
              Register encryption key
            </Link>
            <a className="btn-ghost" href={CHAIN.faucet} target="_blank" rel="noreferrer">
              Get test QOR
            </a>
          </div>
        </div>
      </section>

      {!escrow && (
        <div className="panel border-amber-500/30 p-5 text-sm text-amber-100">
          <strong className="text-amber-200">Escrow contract not configured.</strong> Set{" "}
          <code className="mono text-xs">NEXT_PUBLIC_LOOP_ESCROW_ADDRESS</code> after deploying{" "}
          <code className="mono text-xs">LoopEscrow</code> to diana. Listings will appear here once
          the address is wired.
        </div>
      )}

      {error && <div className="panel border-rose-500/30 p-4 text-sm text-rose-200">{error}</div>}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">Open listings</h2>
          <span className="text-xs text-slate-500">{loading ? "Loading…" : `${listings.length} active`}</span>
        </div>
        {escrow && !loading && listings.length === 0 && (
          <div className="panel p-8 text-center text-sm text-slate-400">
            No active listings yet. Be the first —{" "}
            <Link href="/create" className="text-cyan-300 hover:underline">
              create one
            </Link>
            .
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {listings.map((l) => {
            const m = meta[l.id.toString()] ?? {};
            return (
              <Link key={l.id.toString()} href={`/listing/${l.id}`} className="panel block p-5 transition hover:border-cyan-400/30">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <h3 className="text-base font-semibold text-white">{m.title ?? `Listing #${l.id}`}</h3>
                  <span className="mono rounded-lg bg-slate-900 px-2 py-1 text-xs text-cyan-200">
                    {formatEther(l.price)} QOR
                  </span>
                </div>
                <p className="line-clamp-3 text-sm text-slate-400">{m.description ?? "No description"}</p>
                <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="mono">
                    {l.seller.slice(0, 8)}…{l.seller.slice(-4)}
                  </span>
                  <span className="mono">hash {l.plaintextHash.slice(0, 10)}…</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
