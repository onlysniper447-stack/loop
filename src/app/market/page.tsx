"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchListings, formatEther, type ListingView } from "@/lib/escrow";
import { escrowAddress, CHAIN } from "@/lib/chain";
import { friendlyError } from "@/lib/errors";
import { ErrorNotice, Notice } from "@/components/Notice";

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
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl space-y-2">
          <p className="eyebrow">Market</p>
          <h1 className="h-page">Open listings</h1>
          <p className="text-sm leading-relaxed text-muted">
            Price, seller and the file&apos;s hash are on chain. The file stays with the seller until you pay and they
            seal it to your key.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/create" className="btn-primary">
            Create listing
          </Link>
          <Link href="/keys" className="btn-ghost">
            Keys
          </Link>
          <a className="btn-ghost" href={CHAIN.faucet} target="_blank" rel="noreferrer">
            Get test QOR ↗
          </a>
        </div>
      </div>

      {!escrow && (
        <Notice tone="warn" title="Escrow contract not configured">
          Set <code className="mono text-xs">NEXT_PUBLIC_LOOP_ESCROW_ADDRESS</code> after deploying LoopEscrow to diana.
        </Notice>
      )}

      {error && <ErrorNotice error={friendlyError(error)} onRetry={() => location.reload()} />}

      <section className="space-y-4" aria-busy={loading}>
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <span className="text-sm text-muted">{loading ? "Reading LoopEscrow…" : `${listings.length} active`}</span>
          <span className="font-mono text-2xs text-faint">read live from chain</span>
        </div>

        {loading && (
          <div className="grid gap-4 md:grid-cols-2" aria-hidden>
            {[0, 1].map((i) => (
              <div key={i} className="panel h-36 animate-pulse p-5">
                <div className="h-5 w-1/2 rounded bg-surface-2" />
                <div className="mt-4 h-3 w-full rounded bg-surface-2" />
                <div className="mt-2 h-3 w-4/5 rounded bg-surface-2" />
              </div>
            ))}
          </div>
        )}

        {escrow && !loading && !error && listings.length === 0 && (
          <div className="panel relative overflow-hidden p-8 md:p-10">
            <div className="lattice pointer-events-none absolute -right-6 -top-6 h-40 w-40 opacity-40 [mask-image:radial-gradient(closest-side,black,transparent)]" />
            <h2 className="font-display text-3xl text-ink">No open listings yet</h2>
            <p className="mt-2 max-w-lg text-sm text-muted">
              Try the full loop yourself with two browsers (or one normal + one private window):
            </p>
            <ol className="mt-5 grid gap-4 text-sm md:grid-cols-3">
              <li className="rounded-xl border border-line bg-bg/50 p-4">
                <div className="font-mono text-2xs text-accent">01 · both browsers</div>
                <div className="mt-1 text-ink">Generate a key and fund it</div>
                <Link href="/keys" className="mt-2 inline-block text-xs text-accent hover:underline">
                  Open Keys →
                </Link>
              </li>
              <li className="rounded-xl border border-line bg-bg/50 p-4">
                <div className="font-mono text-2xs text-accent">02 · seller</div>
                <div className="mt-1 text-ink">List a small test file</div>
                <Link href="/create" className="mt-2 inline-block text-xs text-accent hover:underline">
                  Create listing →
                </Link>
              </li>
              <li className="rounded-xl border border-line bg-bg/50 p-4">
                <div className="font-mono text-2xs text-accent">03 · buyer</div>
                <div className="mt-1 text-ink">Publish your card, then buy it here</div>
                <span className="mt-2 inline-block text-xs text-faint">It appears in this list</span>
              </li>
            </ol>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {listings.map((l) => {
            const m = meta[l.id.toString()] ?? {};
            return (
              <Link
                key={l.id.toString()}
                href={`/listing/${l.id}`}
                className="panel group block p-5 transition hover:border-accent/40"
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <h3 className="font-display text-xl leading-tight text-ink">{m.title ?? `Listing #${l.id}`}</h3>
                  <span className="shrink-0 rounded-md bg-surface-2 px-2 py-1 font-mono text-xs text-accent-strong">
                    {formatEther(l.price)} QOR
                  </span>
                </div>
                <p className="line-clamp-3 text-sm text-muted">{m.description ?? "No description"}</p>
                <div className="mt-4 flex items-center justify-between font-mono text-2xs text-faint">
                  <span>
                    {l.seller.slice(0, 8)}…{l.seller.slice(-4)}
                  </span>
                  <span>hash {l.plaintextHash.slice(0, 10)}…</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
