import { escrowAddress, explorerAddress } from "@/lib/chain";

export const DEPLOYED_ESCROW = "0xA3B5129F46B347a37Fb105f6A1F83a81838a57F4";
export const REPO_URL = "https://github.com/onlysniper447-stack/loop";

export function SiteFooter() {
  const escrow = escrowAddress() ?? DEPLOYED_ESCROW;
  return (
    <footer className="relative z-[1] mx-auto mt-16 w-full max-w-shell border-t border-line px-4 pb-10 pt-6 text-xs text-faint">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 font-medium text-warn">
            Testnet only — QOR has no value
          </span>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-muted hover:text-accent-strong">
            GitHub ↗
          </a>
          <a
            href={explorerAddress(escrow)}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-muted hover:text-accent-strong"
            title="LoopEscrow on the QoreChain explorer"
          >
            LoopEscrow {escrow.slice(0, 10)}…{escrow.slice(-6)} ↗
          </a>
        </div>
        <div className="text-faint">Built for QoreChain · Build Before Q-Day</div>
      </div>
    </footer>
  );
}
