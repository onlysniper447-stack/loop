"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "@/lib/session";
import {
  confirmTx,
  deliverTx,
  formatEther,
  getPublicClient,
  OrderStatusLabel,
  readListing,
  readOrder,
  refundTx,
  type OrderView,
  type ListingView,
} from "@/lib/escrow";
import {
  bytesEqual,
  fromHex,
  hashPlaintext,
  openAsBuyer,
  outsiderCannotOpen,
  sealForBuyer,
  sealToBuyerAddress,
  signEnvelope,
  toHex,
  verifyEnvelopeSig,
  envelopeFromText,
  fromUtf8,
} from "@/lib/crypto";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { friendlyError, nextFrame, type Friendly } from "@/lib/errors";
import { Stepper, stepsAt, type Step } from "@/components/Stepper";
import { ErrorNotice, Notice } from "@/components/Notice";
import type { MessageSignature } from "@qorechain/qoresign";

const DELIVERY_TIMEOUT_S = 3600n;

const SELLER_STEPS = [
  "Load the file from this browser",
  "Fetch the buyer's ML-KEM-1024 key",
  "Seal with ML-KEM-1024 + X25519",
  "Sign the envelope",
  "Upload ciphertext",
  "Send delivery transaction",
  "Wait for block confirmation",
];
const VERIFY_STEPS = [
  "Fetch ciphertext",
  "Check envelope hash against chain",
  "Decrypt with your ML-KEM-1024 key",
  "Compute plaintext hash",
  "Verify seller signature",
];
const RELEASE_STEPS = ["Send confirm & release transaction", "Wait for block confirmation"];

type Verified = {
  expected: `0x${string}`;
  computed: `0x${string}`;
  match: boolean;
  envelopeExpected: `0x${string}`;
  envelopeComputed: `0x${string}`;
  signature: "valid" | "invalid" | "absent";
  preview: string;
  bytes: number;
  outsider: { blocked: boolean; code?: string };
};

function short(h: string) {
  return `${h.slice(0, 10)}…${h.slice(-8)}`;
}

function HashMatchPanel({ v }: { v: Verified }) {
  return (
    <section
      aria-labelledby="hash-check"
      className={`rounded-xl border p-5 ${v.match ? "border-good/40 bg-good/[0.06]" : "border-bad/45 bg-bad/[0.07]"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="hash-check" className="text-sm font-semibold text-ink">
          Does this file match what was listed?
        </h2>
        <span
          role="status"
          className={`rounded-full px-2.5 py-1 font-mono text-xs font-medium ${v.match ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}
        >
          {v.match ? "✓ Match" : "✗ Mismatch"}
        </span>
      </div>
      <dl className="mt-4 space-y-3 text-xs">
        <div>
          <dt className="text-faint">Expected — plaintext hash on the listing (on chain)</dt>
          <dd className="mt-0.5 break-all font-mono text-ink">{v.expected}</dd>
        </div>
        <div>
          <dt className="text-faint">Computed — SHA3-256 of the file you just decrypted</dt>
          <dd className={`mt-0.5 break-all font-mono ${v.match ? "text-good" : "text-bad"}`}>{v.computed}</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        {v.match
          ? "The decrypted file is byte-for-byte what the seller committed to when listing. Releasing pays the seller."
          : "The decrypted file is not what was listed. Don't release — wait for the delivery timeout and refund instead."}
      </p>
      <ul className="mt-3 space-y-1 text-xs text-muted">
        <li>
          Envelope hash {v.envelopeExpected === v.envelopeComputed ? "✓ matches" : "✗ differs from"} the on-chain
          delivery ({short(v.envelopeComputed)})
        </li>
        <li>
          Seller signature:{" "}
          {v.signature === "valid" ? "✓ valid (QoreSign)" : v.signature === "invalid" ? "✗ invalid" : "not attached to this delivery"}
        </li>
        <li>
          Outsider test: {v.outsider.blocked ? `✓ a fresh outsider key can't open it (${v.outsider.code})` : "✗ outsider opened it"}
        </li>
      </ul>
    </section>
  );
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { account, evmClient, evmAddress } = useSession();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [listing, setListing] = useState<ListingView | null>(null);
  const [loadErr, setLoadErr] = useState<Friendly | null>(null);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<{ label: string; list: Step[] } | null>(null);
  const [err, setErr] = useState<Friendly | null>(null);
  const [note, setNote] = useState("");
  const [lastTx, setLastTx] = useState("");
  const [verified, setVerified] = useState<Verified | null>(null);
  const [notFound, setNotFound] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const o = await readOrder(BigInt(id));
      setOrder(o);
      setNotFound(!o);
      if (o) setListing(await readListing(o.listingId));
      setLoadErr(null);
    } catch (e) {
      setLoadErr(friendlyError(e));
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const role = useMemo(() => {
    if (!order) return null;
    const mine = [account?.address.hex, evmAddress].filter(Boolean).map((a) => a!.toLowerCase());
    if (mine.includes(order.seller.toLowerCase())) return "seller";
    if (mine.includes(order.buyer.toLowerCase())) return "buyer";
    return "other";
  }, [account, evmAddress, order]);

  async function sealAndDeliver() {
    if (!order || !listing || !account || !evmClient || !evmAddress) return;
    setBusy(true);
    setErr(null);
    setNote("");
    let at = 0;
    const show = (i: number, notes: Record<number, string> = {}) => {
      at = i;
      setSteps({ label: "Delivery progress", list: stepsAt(SELLER_STEPS, i, "active", notes) });
      return nextFrame();
    };
    try {
      await show(0);
      const stored = sessionStorage.getItem(`loop.plaintext.${listing.plaintextHash}`);
      if (!stored) throw new Error("Plaintext not in this browser. Re-list from the same device or restore the file.");
      const plaintext = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
      if (hashPlaintext(plaintext) !== listing.plaintextHash) {
        throw new Error("Local file hash does not match listing plaintextHash");
      }

      await show(1);
      const cardRes = await fetch(`/api/cards/${order.buyer.toLowerCase()}`);
      if (!cardRes.ok) {
        throw new Error("Buyer has not published a recipient card yet. Ask them to open Keys → Publish card.");
      }
      const cardDoc = await cardRes.json();
      const buyerKeys = {
        mlkemPublicKey: fromHex(cardDoc.sealPublic.mlkemPublicKey),
        x25519PublicKey: fromHex(cardDoc.sealPublic.x25519PublicKey),
      };

      await show(2);
      const sealedOnChain = await sealToBuyerAddress({
        plaintext,
        buyerAddress: cardDoc.bech32 || order.buyer,
        orderId: order.id.toString(),
        card: cardDoc.card,
      });
      const sealed =
        sealedOnChain ??
        sealForBuyer({ plaintext, buyerKeys, orderId: order.id.toString(), buyerAddress: order.buyer });
      if (!sealedOnChain) setNote("Sealed with the buyer's Loop directory keys (on-chain KEM key not registered yet).");

      await show(3, { 2: `envelope ${sealed.envelope.length.toLocaleString()} bytes` });
      const signature = signEnvelope({
        envelopeHash: sealed.envelopeHash,
        orderId: order.id.toString(),
        signerBech32: account.address.bech32,
        classicalKey: account.classical,
        pqKey: account.pq,
      });

      await show(4, { 2: `envelope ${sealed.envelope.length.toLocaleString()} bytes` });
      const up = await fetch("/api/ciphertext", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          envelopeText: sealed.envelopeText,
          meta: {
            orderId: order.id.toString(),
            buyer: order.buyer,
            seller: order.seller,
            envelopeHash: sealed.envelopeHash,
            signature,
            sellerBech32: account.address.bech32,
          },
        }),
      });
      if (!up.ok) throw new Error(await up.text());
      const { pointer } = (await up.json()) as { pointer: string };

      await show(5, { 5: "Approve in your wallet if asked" });
      const hash = await deliverTx(evmClient, evmAddress, {
        orderId: order.id,
        pointer,
        envelopeHash: sealed.envelopeHash,
      });
      setLastTx(hash);
      await show(6, { 5: hash });
      await getPublicClient().waitForTransactionReceipt({ hash });
      setSteps({ label: "Delivery progress", list: stepsAt(SELLER_STEPS, SELLER_STEPS.length, "done", { 5: hash }) });
      await refresh();
    } catch (e) {
      setSteps({ label: "Delivery progress", list: stepsAt(SELLER_STEPS, at, "error") });
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  /** Phase 1 — decrypt and check everything locally. No transaction. */
  async function decryptAndVerify() {
    if (!order || !listing || !account) return;
    setBusy(true);
    setErr(null);
    setVerified(null);
    let at = 0;
    const show = (i: number, notes: Record<number, string> = {}) => {
      at = i;
      setSteps({ label: "Verification progress", list: stepsAt(VERIFY_STEPS, i, "active", notes) });
      return nextFrame();
    };
    try {
      await show(0);
      const res = await fetch(order.ciphertextPointer);
      if (!res.ok) throw new Error("Ciphertext not found at pointer");
      const doc = await res.json();
      const envelope = envelopeFromText(doc.envelopeText);

      await show(1);
      const envelopeComputed = toHex((await import("@noble/hashes/sha3")).sha3_256(envelope)) as `0x${string}`;
      if (envelopeComputed.toLowerCase() !== order.envelopeHash.toLowerCase()) {
        throw new Error(`Envelope hash mismatch vs on-chain: got ${envelopeComputed}`);
      }

      await show(2);
      const plaintext = openAsBuyer({
        envelope,
        keys: account.sealKeys,
        orderId: order.id.toString(),
        buyerAddress: order.buyer,
      });

      await show(3, { 2: `${plaintext.length.toLocaleString()} bytes` });
      const computed = hashPlaintext(plaintext);
      const match = bytesEqual(fromHex(computed), fromHex(listing.plaintextHash));

      await show(4, { 2: `${plaintext.length.toLocaleString()} bytes`, 3: short(computed) });
      const signature = doc.meta?.signature as MessageSignature | undefined;
      let sig: Verified["signature"] = "absent";
      if (signature && doc.meta?.sellerBech32) {
        sig = verifyEnvelopeSig({
          envelopeHash: order.envelopeHash,
          orderId: order.id.toString(),
          signerBech32: doc.meta.sellerBech32,
          signature,
        })
          ? "valid"
          : "invalid";
      }

      const outsider = outsiderCannotOpen({ envelope, orderId: order.id.toString(), buyerAddress: order.buyer });
      const list = stepsAt(VERIFY_STEPS, VERIFY_STEPS.length, "done", {
        2: `${plaintext.length.toLocaleString()} bytes`,
        3: short(computed),
      });
      if (!match) list[3] = { ...list[3]!, state: "error", note: "does not match listing" };
      if (sig === "absent") list[4] = { ...list[4]!, state: "skipped", note: "no signature attached" };
      if (sig === "invalid") list[4] = { ...list[4]!, state: "error", note: "signature invalid" };
      setSteps({ label: "Verification progress", list });
      setVerified({
        expected: listing.plaintextHash,
        computed,
        match,
        envelopeExpected: order.envelopeHash,
        envelopeComputed,
        signature: sig,
        preview: fromUtf8(plaintext).slice(0, 2000),
        bytes: plaintext.length,
        outsider,
      });
    } catch (e) {
      setSteps({ label: "Verification progress", list: stepsAt(VERIFY_STEPS, at, "error") });
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  /** Phase 2 — only reachable after a ✓ Match. */
  async function release() {
    if (!order || !evmClient || !evmAddress || !verified?.match || verified.signature === "invalid") return;
    setBusy(true);
    setErr(null);
    let at = 0;
    try {
      setSteps({ label: "Release progress", list: stepsAt(RELEASE_STEPS, 0, "active", { 0: "Approve in your wallet if asked" }) });
      const hash = await confirmTx(evmClient, evmAddress, order.id);
      setLastTx(hash);
      at = 1;
      setSteps({ label: "Release progress", list: stepsAt(RELEASE_STEPS, 1, "active", { 0: hash }) });
      await getPublicClient().waitForTransactionReceipt({ hash });
      setSteps({ label: "Release progress", list: stepsAt(RELEASE_STEPS, 2, "done", { 0: hash }) });
      await refresh();
    } catch (e) {
      setSteps({ label: "Release progress", list: stepsAt(RELEASE_STEPS, at, "error") });
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function doRefund() {
    if (!order || !evmClient || !evmAddress) return;
    setBusy(true);
    setErr(null);
    try {
      const hash = await refundTx(evmClient, evmAddress, order.id);
      setLastTx(hash);
      await getPublicClient().waitForTransactionReceipt({ hash });
      await refresh();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loadErr) return <ErrorNotice error={loadErr} onRetry={() => void refresh()} />;
  if (notFound)
    return (
      <div className="panel mx-auto max-w-xl p-8 text-center">
        <h1 className="font-display text-3xl text-ink">Order not found</h1>
        <p className="mt-2 text-sm text-muted">There&apos;s no order #{id} on LoopEscrow yet.</p>
        <Link href="/orders" className="btn-ghost mt-5">
          Your orders
        </Link>
      </div>
    );
  if (!order)
    return (
      <div className="panel mx-auto max-w-3xl animate-pulse space-y-4 p-6" aria-busy="true" aria-label="Loading order">
        <div className="h-8 w-1/3 rounded bg-surface-2" />
        <div className="h-16 rounded bg-surface-2" />
        <div className="h-24 rounded bg-surface-2" />
      </div>
    );

  const status = order.status;
  const refundAt = order.paidAt + DELIVERY_TIMEOUT_S;
  const nowS = BigInt(Math.floor(Date.now() / 1000));
  const refundMins = refundAt > nowS ? Number((refundAt - nowS + 59n) / 60n) : 0;
  const track = ["Paid", "Delivered", "Released"];
  const trackIndex = status === 3 ? 3 : status === 2 ? 2 : status === 1 ? 1 : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <p className="eyebrow">
          Order #{order.id.toString()} · {role === "seller" ? "you're the seller" : role === "buyer" ? "you're the buyer" : "view only"}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="h-page">{formatEther(order.price)} QOR</h1>
          <span className="chip text-ink">{status === 4 ? "Refunded" : OrderStatusLabel[status]}</span>
        </div>
        {status !== 4 && (
          <ol className="grid grid-cols-3 gap-2" aria-label="Order progress">
            {track.map((t, i) => (
              <li key={t} className="space-y-1.5">
                <div className={`h-1 rounded-full ${i < trackIndex ? "bg-accent" : "bg-line"}`} />
                <div className={`text-2xs ${i < trackIndex ? "text-ink" : "text-faint"}`}>{t}</div>
              </li>
            ))}
          </ol>
        )}
      </header>

      <dl className="divide-y divide-line/70 rounded-xl border border-line bg-surface text-xs">
        {[
          ["Listing", `#${order.listingId.toString()}`, `/listing/${order.listingId}`],
          ["Buyer", order.buyer, explorerAddress(order.buyer)],
          ["Seller", order.seller, explorerAddress(order.seller)],
          ...(order.ciphertextPointer ? [["Ciphertext", order.ciphertextPointer, ""]] : []),
          ...(listing ? [["Listed hash", listing.plaintextHash, ""]] : []),
        ].map(([k, v, href]) => (
          <div key={k} className="grid gap-1 p-3 sm:grid-cols-[7rem_1fr]">
            <dt className="text-faint">{k}</dt>
            <dd className="break-all font-mono text-ink">
              {href ? (
                href.startsWith("/") ? (
                  <Link href={href} className="hover:text-accent-strong">{v}</Link>
                ) : (
                  <a href={href} target="_blank" rel="noreferrer" className="hover:text-accent-strong">{v}</a>
                )
              ) : (
                v
              )}
            </dd>
          </div>
        ))}
      </dl>

      <section className="panel space-y-4 p-6" aria-busy={busy}>
        {role === "seller" && status === 1 && (
          <>
            <div>
              <h2 className="text-base font-semibold text-ink">Seal the file to the buyer</h2>
              <p className="mt-1 text-sm text-muted">
                Your browser encrypts the file to the buyer&apos;s ML-KEM-1024 key. Only ciphertext leaves this device.
              </p>
            </div>
            <button className="btn-primary w-full py-3" disabled={busy} onClick={() => void sealAndDeliver()}>
              {busy ? "Sealing & delivering…" : "Seal & deliver"}
            </button>
          </>
        )}
        {role === "seller" && status === 2 && (
          <Notice tone="info" title="Delivered — waiting for the buyer">
            The buyer decrypts, checks the hash and releases payment.
          </Notice>
        )}

        {role === "buyer" && status === 1 && (
          <>
            <Notice tone="info" title="Waiting for the seller to seal & deliver">
              Your payment is locked in LoopEscrow. If nothing arrives,{" "}
              {refundMins > 0 ? `you can refund in about ${refundMins} min.` : "you can refund now."}
            </Notice>
            <button className="btn-danger w-full" disabled={busy || refundMins > 0} onClick={() => void doRefund()}>
              {refundMins > 0 ? `Refund available in ~${refundMins} min` : "Refund my payment"}
            </button>
          </>
        )}

        {role === "buyer" && status === 2 && (
          <>
            <div>
              <h2 className="text-base font-semibold text-ink">1 · Decrypt and check</h2>
              <p className="mt-1 text-sm text-muted">Runs entirely in your browser. Nothing is sent and no payment moves.</p>
            </div>
            {!verified && (
              <button className="btn-primary w-full py-3" disabled={busy || !account} onClick={() => void decryptAndVerify()}>
                {busy ? "Decrypting…" : "Decrypt & verify"}
              </button>
            )}
          </>
        )}

        {steps && <Stepper steps={steps.list} label={steps.label} />}
        {note && <p className="text-xs text-faint">{note}</p>}
        {err && <ErrorNotice error={err} />}

        {verified && (
          <>
            <HashMatchPanel v={verified} />
            <div className="rounded-xl border border-line bg-bg/60 p-4">
              <div className="label">Decrypted file · {verified.bytes.toLocaleString()} bytes (text preview)</div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-mono text-xs text-ink/90">{verified.preview}</pre>
            </div>
            {role === "buyer" && status === 2 && (
              <div className="space-y-2 border-t border-line/70 pt-4">
                <h2 className="text-base font-semibold text-ink">2 · Release payment</h2>
                <button
                  className="btn-primary w-full py-3"
                  disabled={busy || !verified.match || verified.signature === "invalid"}
                  onClick={() => void release()}
                  aria-describedby="release-hint"
                >
                  {busy ? "Releasing…" : "Confirm & release escrow"}
                </button>
                <p id="release-hint" className="text-xs text-faint">
                  {verified.match && verified.signature !== "invalid"
                    ? "Sends the confirm transaction. The seller receives the locked QOR."
                    : "Disabled — the file didn't pass the checks above."}
                </p>
              </div>
            )}
          </>
        )}

        {status === 3 && (
          <Notice tone="good" title="Complete — escrow released to the seller" />
        )}
        {status === 4 && <Notice tone="warn" title="Refunded to the buyer" />}
        {role === "other" && (
          <Notice tone="info" title="You're not part of this order">
            Switch to the buyer or seller key in this browser to act on it.
          </Notice>
        )}
        {lastTx && (
          <a className="inline-block text-xs text-accent hover:underline" href={explorerTx(lastTx)} target="_blank" rel="noreferrer">
            Last transaction ↗
          </a>
        )}
      </section>
    </div>
  );
}
