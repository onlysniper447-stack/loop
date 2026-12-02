"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "@/lib/session";
import {
  confirmTx,
  deliverTx,
  disputeTx,
  OrderStatus,
  releaseTx,
  resolveTx,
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
  pqFingerprint,
  envelopeFromText,
  fromUtf8,
} from "@/lib/crypto";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { friendlyError, nextFrame, type Friendly } from "@/lib/errors";
import { Stepper, stepsAt, type Step } from "@/components/Stepper";
import { ErrorNotice, Notice } from "@/components/Notice";
import { EscrowRulesPanel, formatDuration, useEscrowRules } from "@/components/EscrowRules";
import type { MessageSignature } from "@qorechain/qoresign";

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms);
    return () => clearInterval(t);
  }, [ms]);
  return BigInt(now);
}

function countdown(secs: bigint) {
  const s = Number(secs);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}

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
const DISPUTE_STEPS = ["Send dispute with your computed hash", "Wait for block confirmation"];
const CLAIM_STEPS = ["Send release transaction", "Wait for block confirmation"];
const RESOLVE_STEPS = ["Send arbiter resolution", "Wait for block confirmation"];

type Verified = {
  expected: `0x${string}`;
  computed: `0x${string}`;
  match: boolean;
  envelopeExpected: `0x${string}`;
  envelopeComputed: `0x${string}`;
  /** valid: both layers verify · unverified: classical OK, no seller PQ key to check the ML-DSA-87 layer · invalid: blocks release. */
  signature: "valid" | "unverified" | "invalid" | "absent";
  sigNote?: string;
  /** Fingerprint of the ML-DSA-87 key used, and where it came from. */
  pqKey?: { fingerprint: string; source: "card+envelope" | "envelope" | "card" };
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
          : "The decrypted file is not what the seller committed to. Don't release — dispute it inside the review window so the payment stays frozen for the arbiter."}
      </p>
      <ul className="mt-3 space-y-1 text-xs text-muted">
        <li>
          Envelope hash {v.envelopeExpected === v.envelopeComputed ? "✓ matches" : "✗ differs from"} the on-chain
          delivery ({short(v.envelopeComputed)})
        </li>
        <li>
          Seller signature:{" "}
          {v.signature === "valid"
            ? "✓ valid (QoreSign: secp256k1 + ML-DSA-87)"
            : v.signature === "unverified"
              ? "⚠ signature unverified (no seller PQ key) — the classical part checks out, the ML-DSA-87 part couldn't be checked"
              : v.signature === "invalid"
                ? `✗ ${v.sigNote ?? "invalid"}`
                : "not attached to this delivery"}
        </li>
        {v.pqKey && (
          <li>
            Seller ML-DSA-87 key: <span className="font-mono text-ink">{v.pqKey.fingerprint}</span>{" "}
            {v.pqKey.source === "card+envelope"
              ? "(matches the seller's published Loop key card)"
              : v.pqKey.source === "card"
                ? "(from the seller's published Loop key card)"
                : "(from the delivery; seller has no published key card to compare — check the fingerprint with them)"}
          </li>
        )}
        <li>
          Outsider test: {v.outsider.blocked ? `✓ a fresh outsider key can't open it (${v.outsider.code})` : "✗ outsider opened it"}
        </li>
      </ul>
    </section>
  );
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { account, evmClient, evmAddress, evmAccount } = useSession();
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
  const rules = useEscrowRules();
  const now = useNow();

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
    if (!order || !listing || !account || !evmClient || !evmAccount || !evmAddress) return;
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
            // ML-DSA-87 public key, so the buyer can verify the PQ layer of the signature.
            sellerPqPublicKey: toHex(account.pq.publicKey),
          },
        }),
      });
      if (!up.ok) throw new Error(await up.text());
      const { pointer } = (await up.json()) as { pointer: string };

      await show(5, { 5: "Approve in your wallet if asked" });
      const hash = await deliverTx(evmClient, evmAccount, {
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
      let sigNote: string | undefined;
      let pqKey: Verified["pqKey"];
      if (signature && doc.meta?.sellerBech32) {
        // Seller's ML-DSA-87 key: from the delivery, cross-checked against their published Loop key card.
        const hexRe = /^(0x)?[0-9a-fA-F]+$/;
        const envPqHex = typeof doc.meta.sellerPqPublicKey === "string" && hexRe.test(doc.meta.sellerPqPublicKey)
          ? (doc.meta.sellerPqPublicKey as string) : undefined;
        let cardPqHex: string | undefined;
        try {
          const cr = await fetch(`/api/cards/${order.seller.toLowerCase()}`);
          if (cr.ok) {
            const cd = await cr.json();
            if (typeof cd?.pqPublicKey === "string" && hexRe.test(cd.pqPublicKey)) cardPqHex = cd.pqPublicKey;
          }
        } catch {
          /* key card optional */
        }
        const norm = (h: string) => (h.startsWith("0x") ? h : `0x${h}`).toLowerCase() as `0x${string}`;
        if (envPqHex && cardPqHex && norm(envPqHex) !== norm(cardPqHex)) {
          sig = "invalid";
          sigNote = "ML-DSA-87 key in the delivery differs from the seller's published key card";
        } else {
          const keyHex = envPqHex ?? cardPqHex;
          const pk = keyHex ? fromHex(norm(keyHex)) : undefined;
          sig = verifyEnvelopeSig({
            envelopeHash: order.envelopeHash,
            orderId: order.id.toString(),
            signerBech32: doc.meta.sellerBech32,
            signature,
            pqPublicKey: pk,
            expectedSigner: order.seller,
          });
          if (pk) {
            pqKey = {
              fingerprint: pqFingerprint(pk),
              source: envPqHex && cardPqHex ? "card+envelope" : envPqHex ? "envelope" : "card",
            };
          }
          if (sig === "unverified") sigNote = "signature unverified (no seller PQ key)";
          if (sig === "invalid") sigNote = "signature invalid";
        }
      }

      const outsider = outsiderCannotOpen({ envelope, orderId: order.id.toString(), buyerAddress: order.buyer });
      const list = stepsAt(VERIFY_STEPS, VERIFY_STEPS.length, "done", {
        2: `${plaintext.length.toLocaleString()} bytes`,
        3: short(computed),
      });
      if (!match) list[3] = { ...list[3]!, state: "error", note: "does not match listing" };
      if (sig === "absent") list[4] = { ...list[4]!, state: "skipped", note: "no signature attached" };
      if (sig === "invalid") list[4] = { ...list[4]!, state: "error", note: sigNote ?? "signature invalid" };
      if (sig === "unverified") list[4] = { ...list[4]!, state: "skipped", note: sigNote };
      if (sig === "valid" && pqKey) list[4] = { ...list[4]!, note: `ML-DSA-87 ${pqKey.fingerprint}` };
      setSteps({ label: "Verification progress", list });
      setVerified({
        expected: listing.plaintextHash,
        computed,
        match,
        envelopeExpected: order.envelopeHash,
        envelopeComputed,
        signature: sig,
        sigNote,
        pqKey,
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
    if (!order || !evmClient || !evmAccount || !evmAddress || !verified?.match || verified.signature === "invalid") return;
    setBusy(true);
    setErr(null);
    let at = 0;
    try {
      setSteps({ label: "Release progress", list: stepsAt(RELEASE_STEPS, 0, "active", { 0: "Approve in your wallet if asked" }) });
      const hash = await confirmTx(evmClient, evmAccount, order.id);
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

  /** Shared two-step tx runner (send → confirm) with stepper + friendly errors. */
  async function runTx(label: string, labels: string[], send: () => Promise<`0x${string}`>) {
    setBusy(true);
    setErr(null);
    let at = 0;
    try {
      setSteps({ label, list: stepsAt(labels, 0, "active", { 0: "Approve in your wallet if asked" }) });
      const hash = await send();
      setLastTx(hash);
      at = 1;
      setSteps({ label, list: stepsAt(labels, 1, "active", { 0: hash }) });
      await getPublicClient().waitForTransactionReceipt({ hash });
      setSteps({ label, list: stepsAt(labels, 2, "done", { 0: hash }) });
      await refresh();
    } catch (e) {
      setSteps({ label, list: stepsAt(labels, at, "error") });
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  function dispute() {
    if (!order || !evmClient || !evmAccount || !evmAddress || !verified || verified.match) return;
    void runTx("Dispute progress", DISPUTE_STEPS, () => disputeTx(evmClient, evmAccount, order.id, verified.computed));
  }

  function claim() {
    if (!order || !evmClient || !evmAccount || !evmAddress) return;
    void runTx("Release progress", CLAIM_STEPS, () => releaseTx(evmClient, evmAccount, order.id));
  }

  function resolve(refundBuyer: boolean) {
    if (!order || !evmClient || !evmAccount || !evmAddress) return;
    void runTx("Resolution progress", RESOLVE_STEPS, () => resolveTx(evmClient, evmAccount, order.id, refundBuyer));
  }

  async function doRefund() {
    if (!order || !evmClient || !evmAccount || !evmAddress) return;
    setBusy(true);
    setErr(null);
    try {
      const hash = await refundTx(evmClient, evmAccount, order.id);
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
  const deliveryTimeout = rules?.deliveryTimeout ?? 3600n;
  const refundAt = order.paidAt + deliveryTimeout;
  const refundLeft = refundAt > now ? refundAt - now : 0n;
  const v2 = !!rules?.v2 && order.deliveredAt > 0n;
  const releaseAt = v2 && rules?.reviewWindow ? order.deliveredAt + rules.reviewWindow : null;
  const releaseLeft = releaseAt !== null && releaseAt > now ? releaseAt - now : 0n;
  const windowOpen = releaseAt !== null && releaseLeft > 0n;
  const isArbiter = !!rules?.arbiter && !!evmAddress && rules.arbiter.toLowerCase() === evmAddress.toLowerCase();
  const track = status === OrderStatus.Disputed ? ["Paid", "Delivered", "Disputed"] : ["Paid", "Delivered", "Released"];
  const trackIndex = status === 3 || status === OrderStatus.Disputed ? 3 : status === 2 ? 2 : status === 1 ? 1 : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <p className="eyebrow">
          Order #{order.id.toString()} · {role === "seller" ? "you're the seller" : role === "buyer" ? "you're the buyer" : isArbiter ? "you're the arbiter" : "view only"}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="h-page">{formatEther(order.price)} QOR</h1>
          <span className={`chip ${status === OrderStatus.Disputed ? "border-warn/40 text-warn" : "text-ink"}`}>
            {status === OrderStatus.Complete ? "Paid to seller" : status === OrderStatus.Refunded ? "Refunded to buyer" : OrderStatusLabel[status]}
          </span>
        </div>
        {status !== 4 && (
          <ol className="grid grid-cols-3 gap-2" aria-label="Order progress">
            {track.map((t, i) => (
              <li key={t} className="space-y-1.5">
                <div className={`h-1 rounded-full ${i < trackIndex ? (t === "Disputed" ? "bg-warn" : "bg-accent") : "bg-line"}`} />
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
        {status === 2 && releaseAt !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 p-4" aria-live="polite">
            <div>
              <div className="text-2xs uppercase tracking-[0.14em] text-faint">Review window</div>
              <div className="mt-1 font-mono text-lg text-ink">
                {windowOpen ? `Auto-release in ${countdown(releaseLeft)}` : "Ended — release available"}
              </div>
              <p className="mt-1 text-xs text-muted">
                {windowOpen
                  ? "Until then the buyer can confirm or dispute. With no dispute, the payment goes to the seller."
                  : "No dispute was filed. Anyone can now release the payment to the seller."}
              </p>
            </div>
          </div>
        )}
        {role === "seller" && status === 2 && (
          <>
            <Notice tone="info" title="Delivered — waiting for the buyer">
              The buyer decrypts and checks the file against your committed hash, then confirms or disputes.
              {!v2 && " This escrow version has no review window, so payment needs the buyer's confirm."}
            </Notice>
            {v2 && (
              <button className="btn-primary w-full py-3" disabled={busy || windowOpen} onClick={claim}>
                {windowOpen ? `Claim payment available in ${countdown(releaseLeft)}` : "Claim payment (auto-release)"}
              </button>
            )}
          </>
        )}
        {role === "other" && status === 2 && v2 && !windowOpen && (
          <button className="btn-ghost w-full" disabled={busy || !evmAddress} onClick={claim}>
            Release payment to seller
          </button>
        )}

        {role === "buyer" && status === 1 && (
          <>
            <Notice tone="info" title="Waiting for the seller to seal & deliver">
              Your payment is locked in LoopEscrow. If nothing arrives,{" "}
              {refundLeft > 0n ? `you can refund in ${countdown(refundLeft)} (delivery timeout).` : "you can refund now."}
            </Notice>
            <button className="btn-danger w-full" disabled={busy || refundLeft > 0n} onClick={() => void doRefund()}>
              {refundLeft > 0n ? `Refund available in ${countdown(refundLeft)}` : "Refund my payment"}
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
                  {!verified.match
                    ? "Disabled — the decrypted file doesn't match the listing hash."
                    : verified.signature === "invalid"
                      ? "Disabled — the seller signature on this delivery is invalid."
                      : verified.signature === "unverified" || verified.signature === "absent"
                        ? "The hash matches. The seller signature couldn't be fully checked, so confirm only if you're satisfied. Sends the confirm transaction; the seller receives the locked QOR."
                        : "Sends the confirm transaction. The seller receives the locked QOR."}
                </p>
                {!verified.match && (
                  <div className="space-y-2 pt-2">
                    <button
                      className="btn-danger w-full py-3"
                      disabled={busy || !v2 || !windowOpen}
                      onClick={dispute}
                      aria-describedby="dispute-hint"
                    >
                      {busy ? "Disputing…" : "Dispute (hash mismatch)"}
                    </button>
                    <p id="dispute-hint" className="text-xs text-faint">
                      {!v2
                        ? "This escrow version has no dispute path. Don't confirm."
                        : windowOpen
                          ? `Records your computed hash on chain and freezes the payment for the arbiter. ${countdown(releaseLeft)} left in the review window.`
                          : "The review window has closed, so a dispute is no longer accepted."}
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {status === OrderStatus.Disputed && (
          <section className="space-y-4 rounded-xl border border-warn/40 bg-warn/[0.06] p-5" aria-labelledby="disputed">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="disputed" className="text-sm font-semibold text-ink">
                Disputed — awaiting arbiter
              </h2>
              <span className="rounded-full bg-warn/15 px-2.5 py-1 font-mono text-xs text-warn">✗ Mismatch reported</span>
            </div>
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-faint">Seller&apos;s commitment — plaintext hash on the listing</dt>
                <dd className="mt-0.5 break-all font-mono text-ink">{listing?.plaintextHash ?? "…"}</dd>
              </div>
              <div>
                <dt className="text-faint">Buyer&apos;s computed hash — recorded on chain with the dispute</dt>
                <dd className="mt-0.5 break-all font-mono text-bad">{order.disputedHash}</dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-muted">
              The payment stays locked. The testnet arbiter compares the commitment, the seller-signed envelope
              ({short(order.envelopeHash)}) and the buyer&apos;s hash, then pays the buyer or the seller.
            </p>
            {isArbiter && (
              <div className="grid gap-2 border-t border-warn/25 pt-4 sm:grid-cols-2">
                <button className="btn-danger" disabled={busy} onClick={() => resolve(true)}>
                  Resolve: refund buyer
                </button>
                <button className="btn-ghost" disabled={busy} onClick={() => resolve(false)}>
                  Resolve: pay seller
                </button>
              </div>
            )}
          </section>
        )}

        {status === 3 && <Notice tone="good" title="Complete — escrow paid to the seller" />}
        {status === 4 && <Notice tone="warn" title="Refunded to the buyer" />}
        {role === "other" && !isArbiter && (
          <Notice tone="info" title="You're not part of this order">
            Switch to the buyer or seller key in this browser to act on it.
          </Notice>
        )}
        {rules && rules.v2 && (status === 1 || status === 2) && (
          <p className="text-2xs text-faint">
            Rules: refund after {formatDuration(rules.deliveryTimeout)} if undelivered · {formatDuration(rules.reviewWindow ?? 3600n)} review window
            after delivery, then auto-release.
          </p>
        )}
        {lastTx && (
          <a className="inline-block text-xs text-accent hover:underline" href={explorerTx(lastTx)} target="_blank" rel="noreferrer">
            Last transaction ↗
          </a>
        )}
      </section>
      <EscrowRulesPanel showSentences={false} />
    </div>
  );
}
