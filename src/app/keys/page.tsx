"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { CHAIN } from "@/lib/chain";
import { toHex } from "@/lib/crypto";
import { formatEther, getPublicClient } from "@/lib/escrow";
import { friendlyError, type Friendly } from "@/lib/errors";
import { ErrorNotice, Notice } from "@/components/Notice";
import { EscrowRulesPanel } from "@/components/EscrowRules";
import { fetchKemKey } from "@qorechain/qoreseal/network";

const LOW_BALANCE_WEI = 50_000_000_000_000_000n; // 0.05 QOR — enough for a few escrow txs on diana

type Bal = { state: "idle" | "loading" } | { state: "ok"; wei: bigint } | { state: "error" };
type Card = "unknown" | "checking" | "published" | "missing";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rounded-md border border-line px-2 py-0.5 text-2xs text-muted hover:border-accent/40 hover:text-accent-strong"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
      aria-label={`Copy ${label}`}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Row({ k, v, copy }: { k: string; v: string; copy?: boolean }) {
  return (
    <div className="grid gap-1 border-t border-line/70 py-3 first:border-t-0 first:pt-0 sm:grid-cols-[8rem_1fr_auto] sm:items-center sm:gap-3">
      <dt className="text-2xs uppercase tracking-[0.14em] text-faint">{k}</dt>
      <dd className="break-all font-mono text-xs text-ink">{v}</dd>
      {copy && <CopyButton value={v} label={k} />}
    </div>
  );
}

export default function KeysPage() {
  const {
    ready,
    account,
    wallet,
    mode,
    evmAddress,
    createLocal,
    importLocal,
    publishCard,
    connectQorex,
    switchToLoopKey,
  } = useSession();
  const [mnemonic, setMnemonic] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [lookup, setLookup] = useState("");
  const [lookupResult, setLookupResult] = useState("");
  const [err, setErr] = useState<Friendly | null>(null);
  const [busy, setBusy] = useState<"" | "publish" | "qorex">("");
  const [bal, setBal] = useState<Bal>({ state: "idle" });
  const [card, setCard] = useState<Card>("unknown");

  const loadBalance = useCallback(async () => {
    if (!evmAddress) return setBal({ state: "idle" });
    setBal({ state: "loading" });
    try {
      setBal({ state: "ok", wei: await getPublicClient().getBalance({ address: evmAddress }) });
    } catch {
      setBal({ state: "error" });
    }
  }, [evmAddress]);

  const checkCard = useCallback(async () => {
    if (!account) return setCard("unknown");
    setCard("checking");
    try {
      const r = await fetch(`/api/cards/${account.address.hex.toLowerCase()}`);
      setCard(r.ok ? "published" : "missing");
    } catch {
      setCard("unknown");
    }
  }, [account]);

  useEffect(() => {
    void loadBalance();
  }, [loadBalance]);
  useEffect(() => {
    void checkCard();
  }, [checkCard]);

  async function onPublish() {
    setErr(null);
    setBusy("publish");
    try {
      await publishCard();
      setCard("published");
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy("");
    }
  }

  async function onQorex() {
    setErr(null);
    setBusy("qorex");
    try {
      await connectQorex();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy("");
    }
  }

  async function onLookup() {
    setLookupResult("Looking up…");
    try {
      const dir = await fetch(`/api/cards/${lookup.trim().toLowerCase()}`);
      if (dir.ok) {
        const doc = await dir.json();
        setLookupResult(
          `Directory card found for ${doc.address}\nbech32: ${doc.bech32}\nmlkem: ${doc.sealPublic.mlkemPublicKey.slice(0, 18)}…\nx25519: ${doc.sealPublic.x25519PublicKey}`,
        );
        return;
      }
      const statusKem = await fetchKemKey({ rest: CHAIN.rest, address: lookup.trim() });
      if (!statusKem.registered || !statusKem.publicKey) {
        setLookupResult("No directory card and no on-chain KEM key for that address.");
        return;
      }
      setLookupResult(
        `On-chain KEM registered\nalgorithm: ${statusKem.algorithmName}\npk: ${toHex(statusKem.publicKey).slice(0, 42)}…\nheight: ${statusKem.registeredHeight}`,
      );
    } catch (e) {
      setLookupResult(friendlyError(e).detail);
    }
  }

  const low = bal.state === "ok" && bal.wei < LOW_BALANCE_WEI;
  const qorexWithoutEvm = !!wallet && !wallet.evmAddress;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Keys</p>
        <h1 className="h-page">Your keys</h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          A Loop key holds two things: ML-KEM-1024 seal keys so sellers can encrypt files to you, and an EVM key that
          signs escrow transactions. Everything stays in this browser.
        </p>
      </header>

      {/* mode tabs: what's active right now */}
      <div className="grid gap-3 sm:grid-cols-3" role="list" aria-label="Key status">
        {[
          { id: "none", t: "No key", d: "Nothing set up in this browser yet." },
          { id: "local", t: "Loop demo key", d: "Signs escrow txs and holds your seal keys." },
          { id: "qorex", t: "QoreX connected", d: "QoreX signs txs; seal keys still come from Loop." },
        ].map((m) => {
          const on = ready && (mode === m.id || (m.id === "none" && mode === "none"));
          return (
            <div
              key={m.id}
              role="listitem"
              aria-current={on ? "true" : undefined}
              className={`rounded-xl border p-4 ${on ? "border-accent/50 bg-accent/[0.07]" : "border-line bg-surface"}`}
            >
              <div className="flex items-center gap-2 text-sm font-medium text-ink">
                <span className={`h-2 w-2 rounded-full ${on ? "bg-accent" : "bg-line-strong"}`} aria-hidden />
                {m.t}
              </div>
              <p className="mt-1 text-xs text-muted">{m.d}</p>
            </div>
          );
        })}
      </div>

      {err && <ErrorNotice error={err} />}

      {!ready ? (
        <div className="panel p-6 text-sm text-muted">Loading keys from this browser…</div>
      ) : !account && mode !== "qorex" ? (
        <section className="panel space-y-5 p-6">
          <div>
            <h2 className="text-base font-semibold text-ink">Start with a demo key</h2>
            <p className="mt-1 text-sm text-muted">
              Fastest way to try Loop. Use one browser as the seller and another (or a private window) as the buyer —
              each gets its own key.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => createLocal("Local")}>
              Generate Loop demo key
            </button>
            <button className="btn-ghost" disabled={busy === "qorex"} onClick={() => void onQorex()}>
              {busy === "qorex" ? "Connecting…" : "Connect QoreX"}
            </button>
            <button className="btn-ghost" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}>
              Import mnemonic
            </button>
          </div>
          {showImport && (
            <div>
              <label className="label" htmlFor="mnemonic">
                BIP-39 mnemonic (testnet only)
              </label>
              <textarea
                id="mnemonic"
                className="input mono min-h-20"
                value={mnemonic}
                onChange={(e) => setMnemonic(e.target.value)}
                placeholder="twelve or twenty-four words — never a real wallet phrase"
              />
              <button
                className="btn-ghost mt-2"
                onClick={() => {
                  try {
                    importLocal(mnemonic.trim(), "Imported");
                    setMnemonic("");
                  } catch (e) {
                    setErr(friendlyError(e));
                  }
                }}
                disabled={!mnemonic.trim()}
              >
                Import
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="panel space-y-6 p-6">
          {mode === "qorex" && (
            <Notice tone="info" title="QoreX is signing your escrow transactions">
              QoreX must use an <span className="text-ink">Ethereum account (coin 60)</span>. If a transaction fails
              with &ldquo;coin 118… cannot send on QoreChain&apos;s EVM lane&rdquo;, add a coin 60 account in QoreX (Your
              accounts → Add an Ethereum account), or{" "}
              <button type="button" className="text-accent underline-offset-2 hover:underline" onClick={switchToLoopKey}>
                switch to a Loop demo key
              </button>
              .
            </Notice>
          )}
          {qorexWithoutEvm && (
            <Notice tone="warn" title="QoreX didn't share an EVM account">
              {wallet?.message ?? "Approve the EVM connection in QoreX, or use a Loop demo key."}
            </Notice>
          )}

          <dl>
            {evmAddress && <Row k={mode === "qorex" ? "QoreX EVM" : "EVM address"} v={evmAddress} copy />}
            {account && <Row k="Bech32" v={account.address.bech32} copy />}
            {account && <Row k="ML-KEM-1024" v={`${toHex(account.sealKeys.mlkemPublicKey).slice(0, 42)}…`} />}
          </dl>

          {/* balance */}
          {evmAddress && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/50 p-4">
              <div aria-live="polite">
                <div className="text-2xs uppercase tracking-[0.14em] text-faint">Balance on diana EVM</div>
                <div className="mt-1 font-mono text-lg text-ink">
                  {bal.state === "ok"
                    ? `${Number(formatEther(bal.wei)).toLocaleString(undefined, { maximumFractionDigits: 4 })} QOR`
                    : bal.state === "error"
                      ? "Couldn't read balance"
                      : "Reading…"}
                </div>
                {low && (
                  <p className="mt-1 text-xs text-warn">
                    Needs test QOR — send some to the EVM address (or its qor1 Bech32) before listing or buying.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <a className={low ? "btn-primary" : "btn-ghost"} href={CHAIN.faucet} target="_blank" rel="noreferrer">
                  Faucet ↗
                </a>
                <button className="btn-ghost" onClick={() => void loadBalance()} aria-label="Refresh balance">
                  Refresh
                </button>
              </div>
            </div>
          )}

          {/* recipient card */}
          {account ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/50 p-4">
              <div>
                <div className="text-sm font-medium text-ink">Recipient card</div>
                <p className="mt-0.5 text-xs text-muted" aria-live="polite">
                  {card === "published"
                    ? "Published ✓ — sellers can seal files to you."
                    : card === "checking"
                      ? "Checking the Loop directory…"
                      : card === "missing"
                        ? "Not published yet. Buyers must publish before a seller can deliver."
                        : "Status unknown."}
                </p>
              </div>
              <button
                className={card === "published" ? "btn-ghost" : "btn-primary"}
                disabled={busy === "publish"}
                onClick={() => void onPublish()}
              >
                {busy === "publish" ? "Publishing…" : card === "published" ? "Re-publish" : "Publish recipient card"}
              </button>
            </div>
          ) : (
            <Notice tone="warn" title="No seal keys in this browser">
              QoreX signs transactions, but receiving a sealed file needs a Loop key here.{" "}
              <button type="button" className="text-accent hover:underline" onClick={() => createLocal("Local")}>
                Generate one
              </button>{" "}
              and publish its card.
            </Notice>
          )}

          {mode === "local" && (
            <div className="flex flex-wrap gap-2 border-t border-line/70 pt-5">
              <button className="btn-ghost" disabled={busy === "qorex"} onClick={() => void onQorex()}>
                {busy === "qorex" ? "Connecting…" : "Connect QoreX instead"}
              </button>
            </div>
          )}
        </section>
      )}

      <EscrowRulesPanel />

      <section className="panel space-y-3 p-6">
        <h2 className="text-sm font-semibold text-ink">Look up someone&apos;s recipient key</h2>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void onLookup();
          }}
        >
          <label htmlFor="lookup" className="sr-only">
            Address
          </label>
          <input
            id="lookup"
            className="input mono"
            placeholder="0x… or qor1…"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
          />
          <button className="btn-ghost shrink-0" disabled={!lookup.trim()}>
            Look up
          </button>
        </form>
        {lookupResult && (
          <pre aria-live="polite" className="whitespace-pre-wrap rounded-lg bg-bg p-3 font-mono text-xs text-muted">
            {lookupResult}
          </pre>
        )}
      </section>
    </div>
  );
}
