"use client";

import { CHAIN } from "@/lib/chain";
import { type Friendly } from "@/lib/errors";
import { useSession } from "@/lib/session";

type Tone = "info" | "good" | "warn" | "bad";

const tones: Record<Tone, string> = {
  info: "border-line bg-surface-2/60 text-ink/90",
  good: "border-good/35 bg-good/[0.07] text-ink",
  warn: "border-warn/35 bg-warn/[0.07] text-ink",
  bad: "border-bad/35 bg-bad/[0.07] text-ink",
};

export function Notice({ tone = "info", title, children }: { tone?: Tone; title?: string; children?: React.ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`rounded-xl border p-4 text-sm ${tones[tone]}`}>
      {title && <div className="font-medium">{title}</div>}
      {children && <div className={`${title ? "mt-1" : ""} leading-relaxed text-muted`}>{children}</div>}
    </div>
  );
}

/** Friendly error with the right next actions. Always keeps the raw message one click away. */
export function ErrorNotice({ error, onRetry }: { error: Friendly; onRetry?: () => void }) {
  const { switchToLoopKey, connectQorex } = useSession();
  return (
    <div role="alert" className="rounded-xl border border-bad/35 bg-bad/[0.06] p-4 text-sm">
      <div className="font-medium text-ink">{error.title}</div>
      <p className="mt-1 leading-relaxed text-muted">{error.detail}</p>

      {error.kind === "qorex-coin118" && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary !py-2 !text-xs" onClick={switchToLoopKey}>
              Use a Loop demo key
            </button>
            <button type="button" className="btn-ghost !py-2 !text-xs" onClick={() => void connectQorex()}>
              I added a coin 60 account — reconnect
            </button>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted">
            <li>In QoreX, open <span className="text-ink">Your accounts</span>.</li>
            <li>
              Tap <span className="text-ink">Add an Ethereum account (coin 60)</span> and switch to it.
            </li>
            <li>Send it some test QOR, then reconnect QoreX here and retry.</li>
          </ol>
        </div>
      )}
      {(error.kind === "insufficient-funds" || error.kind === "unauthorized") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {error.kind === "insufficient-funds" && (
            <a className="btn-ghost !py-2 !text-xs" href={CHAIN.faucet} target="_blank" rel="noreferrer">
              Open faucet ↗
            </a>
          )}
          {error.kind === "unauthorized" && (
            <button type="button" className="btn-ghost !py-2 !text-xs" onClick={switchToLoopKey}>
              Use a Loop demo key
            </button>
          )}
          {onRetry && (
            <button type="button" className="btn-ghost !py-2 !text-xs" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      {onRetry && !["insufficient-funds", "unauthorized", "qorex-coin118"].includes(error.kind) && (
        <button type="button" className="btn-ghost mt-3 !py-2 !text-xs" onClick={onRetry}>
          Retry
        </button>
      )}
      {error.raw && error.raw !== error.detail && (
        <details className="mt-3 text-2xs text-faint">
          <summary className="cursor-pointer select-none hover:text-muted">Technical details</summary>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono">{error.raw}</pre>
        </details>
      )}
    </div>
  );
}
