"use client";

import { useCallback, useEffect, useState } from "react";
import { getPublicClient, readNextListingId, readNextOrderId } from "@/lib/escrow";
import { CHAIN, escrowAddress, explorerAddress } from "@/lib/chain";

type Live =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ok"; block: bigint; listings: bigint | null; orders: bigint | null; at: number };

const POLL_MS = 15_000;

/** Small status chip with values read straight from the diana testnet. Never shows a placeholder number. */
export function LiveChainChip() {
  const [live, setLive] = useState<Live>({ state: "loading" });
  const escrow = escrowAddress();

  const load = useCallback(async () => {
    try {
      const client = getPublicClient();
      const [block, nextListing, nextOrder] = await Promise.all([
        client.getBlockNumber(),
        escrow ? readNextListingId() : Promise.resolve(null),
        escrow ? readNextOrderId() : Promise.resolve(null),
      ]);
      setLive({
        state: "ok",
        block,
        listings: nextListing === null ? null : nextListing - 1n,
        orders: nextOrder === null ? null : nextOrder - 1n,
        at: Date.now(),
      });
    } catch (err) {
      setLive({ state: "error", message: err instanceof Error ? err.message.split("\n")[0]! : String(err) });
    }
  }, [escrow]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface-2/60 px-3 py-2 font-mono text-2xs text-muted"
    >
      {live.state === "loading" && (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-faint anim-pulse" aria-hidden />
          <span>Reading {CHAIN.name} testnet…</span>
        </>
      )}
      {live.state === "error" && (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />
          <span>Testnet RPC unreachable right now</span>
          <button type="button" onClick={() => void load()} className="text-accent hover:text-accent-strong">
            retry
          </button>
        </>
      )}
      {live.state === "ok" && (
        <>
          <span className="flex items-center gap-1.5 text-good">
            <span className="h-1.5 w-1.5 rounded-full bg-good anim-pulse" aria-hidden />
            live
          </span>
          <span>
            diana block <span className="text-ink">#{live.block.toLocaleString()}</span>
          </span>
          {live.listings !== null && escrow && (
            <a href={explorerAddress(escrow)} target="_blank" rel="noreferrer" className="hover:text-accent-strong">
              <span className="text-ink">{live.listings.toString()}</span> listings ·{" "}
              <span className="text-ink">{live.orders?.toString() ?? "—"}</span> orders on LoopEscrow
            </a>
          )}
        </>
      )}
    </div>
  );
}
