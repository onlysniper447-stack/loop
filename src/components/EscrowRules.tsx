"use client";

import { useEffect, useState } from "react";
import { DEFAULT_RULES, readEscrowRules, type EscrowRules } from "@/lib/escrow";
import { explorerAddress } from "@/lib/chain";

export function formatDuration(seconds: bigint | number): string {
  const s = Number(seconds);
  if (s % 3600 === 0) return `${s / 3600} ${s === 3600 ? "hour" : "hours"}`;
  if (s % 60 === 0) return `${s / 60} min`;
  return `${s} s`;
}

/** The two-sentence trust model. Durations come from the contract when readable. */
export function TrustSentences({ rules, className = "" }: { rules: EscrowRules | null; className?: string }) {
  const review = formatDuration(rules?.reviewWindow ?? DEFAULT_RULES.reviewWindow);
  const delivery = formatDuration(rules?.deliveryTimeout ?? DEFAULT_RULES.deliveryTimeout);
  return (
    <p className={className}>
      At listing, the seller commits the file&apos;s SHA3-256 hash on chain; at delivery, your browser decrypts the
      sealed file and checks it against that commitment before you can release payment. If the hash doesn&apos;t
      match, you dispute within the {review} review window; if you stay silent, the escrow auto-releases to the seller,
      and an order that&apos;s never delivered refunds to you after the {delivery} delivery timeout.
    </p>
  );
}

export function useEscrowRules() {
  const [rules, setRules] = useState<EscrowRules | null>(null);
  useEffect(() => {
    let on = true;
    readEscrowRules()
      .then((r) => on && setRules(r))
      .catch(() => on && setRules(null));
    return () => {
      on = false;
    };
  }, []);
  return rules;
}

/** Compact "Escrow rules" panel. Values are read from LoopEscrow, with the deploy defaults as fallback. */
export function EscrowRulesPanel({ showSentences = true, className = "" }: { showSentences?: boolean; className?: string }) {
  const rules = useEscrowRules();
  const delivery = formatDuration(rules?.deliveryTimeout ?? DEFAULT_RULES.deliveryTimeout);
  const review = formatDuration(rules?.reviewWindow ?? DEFAULT_RULES.reviewWindow);
  const source = !rules ? "reading contract…" : rules.live ? "read from LoopEscrow on chain" : "deploy defaults (chain unreachable)";

  const rows = [
    {
      k: "Delivery timeout",
      v: delivery,
      d: "Seller never delivers → after this, the buyer can refund the full price.",
    },
    {
      k: "Review window",
      v: review,
      d: "After delivery the buyer decrypts and checks the hash, then confirms (pays the seller) or disputes with the hash they computed. Once it ends with no dispute, anyone can release the payment to the seller.",
    },
    {
      k: "Arbiter",
      v: "testnet · trusted",
      d: "Resolves disputes to the buyer or the seller. Decryption happens off-chain, so the contract can't prove a bad file by itself; the committed hash, the seller-signed envelope and the buyer's computed hash are the evidence.",
    },
  ];

  return (
    <section aria-labelledby="escrow-rules" className={`rounded-2xl border border-line bg-surface p-6 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="escrow-rules" className="eyebrow">
          Escrow rules
        </h2>
        <span className="font-mono text-2xs text-faint" aria-live="polite">
          {source}
        </span>
      </div>
      {showSentences && <TrustSentences rules={rules} className="mt-4 text-sm leading-relaxed text-ink/90" />}
      {rules && rules.live && !rules.v2 && (
        <p className="mt-3 rounded-lg border border-warn/30 bg-warn/[0.07] p-3 text-xs text-warn">
          The escrow at this address is the earlier version without the review window, dispute or auto-release. The
          rules below describe the upgraded contract.
        </p>
      )}
      <dl className="mt-5 divide-y divide-line/70">
        {rows.map((r) => (
          <div key={r.k} className="grid gap-1 py-3 sm:grid-cols-[9rem_8rem_1fr] sm:gap-4">
            <dt className="text-sm font-medium text-ink">{r.k}</dt>
            <dd className="font-mono text-xs text-accent sm:pt-0.5">{r.v}</dd>
            <dd className="text-xs leading-relaxed text-muted">
              {r.d}
              {r.k === "Arbiter" && rules?.arbiter && (
                <>
                  {" "}
                  <a
                    href={explorerAddress(rules.arbiter)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-faint hover:text-accent-strong"
                  >
                    {rules.arbiter.slice(0, 8)}…{rules.arbiter.slice(-4)} ↗
                  </a>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
