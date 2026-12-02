"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
import type { Account } from "viem";
import type { MessageSignature } from "@qorechain/qoresign";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { account, evmClient, evmAccount } = useSession();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [listing, setListing] = useState<ListingView | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [plainPreview, setPlainPreview] = useState("");
  const [outsider, setOutsider] = useState<{ blocked: boolean; code?: string } | null>(null);

  async function refresh() {
    const o = await readOrder(BigInt(id));
    setOrder(o);
    if (o) setListing(await readListing(o.listingId));
  }

  useEffect(() => {
    void (async () => {
      const o = await readOrder(BigInt(id));
      setOrder(o);
      if (o) setListing(await readListing(o.listingId));
    })();
  }, [id]);

  const role = useMemo(() => {
    if (!account || !order) return null;
    const me = account.address.hex.toLowerCase();
    if (order.seller.toLowerCase() === me) return "seller";
    if (order.buyer.toLowerCase() === me) return "buyer";
    return "other";
  }, [account, order]);

  async function sealAndDeliver() {
    if (!order || !listing || !account || !evmClient || !evmAccount) return;
    setBusy(true);
    setMsg("");
    try {
      const stored = sessionStorage.getItem(`loop.plaintext.${listing.plaintextHash}`);
      if (!stored) throw new Error("Plaintext not in this browser. Re-list from the same device or restore the file.");
      const plaintext = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
      if (hashPlaintext(plaintext) !== listing.plaintextHash) {
        throw new Error("Local file hash does not match listing plaintextHash");
      }

      // Load buyer's published seal keys (Loop directory). On-chain sealToAddresses also works once KEM is registered.
      const cardRes = await fetch(`/api/cards/${order.buyer.toLowerCase()}`);
      if (!cardRes.ok) {
        throw new Error("Buyer has not published a recipient card yet. Ask them to open Keys → Publish card.");
      }
      const cardDoc = await cardRes.json();
      const buyerKeys = {
        mlkemPublicKey: fromHex(cardDoc.sealPublic.mlkemPublicKey),
        x25519PublicKey: fromHex(cardDoc.sealPublic.x25519PublicKey),
      };

      const sealedOnChain = await sealToBuyerAddress({
        plaintext,
        buyerAddress: cardDoc.bech32 || order.buyer,
        orderId: order.id.toString(),
        card: cardDoc.card,
      });
      const sealed =
        sealedOnChain ??
        sealForBuyer({
          plaintext,
          buyerKeys,
          orderId: order.id.toString(),
          buyerAddress: order.buyer,
        });
      if (!sealedOnChain) {
        setMsg((m) => m || "Using directory keys (offline seal); on-chain KEM not registered yet.");
      }

      const signature = signEnvelope({
        envelopeHash: sealed.envelopeHash,
        orderId: order.id.toString(),
        signerBech32: account.address.bech32,
        classicalKey: account.classical,
        pqKey: account.pq,
      });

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

      const addr = typeof evmAccount === "string" ? evmAccount : (evmAccount as Account).address;
      const hash = await deliverTx(evmClient, addr, {
        orderId: order.id,
        pointer,
        envelopeHash: sealed.envelopeHash,
      });
      setMsg(`Delivered. Tx ${hash}`);
      await getPublicClient().waitForTransactionReceipt({ hash });
      await refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function decryptAndConfirm() {
    if (!order || !listing || !account || !evmClient || !evmAccount) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(order.ciphertextPointer);
      if (!res.ok) throw new Error("Ciphertext not found at pointer");
      const doc = await res.json();
      const envelope = envelopeFromText(doc.envelopeText);
      const localHash = toHex((await import("@noble/hashes/sha3")).sha3_256(envelope));
      if (localHash !== order.envelopeHash) throw new Error("Envelope hash mismatch vs on-chain");

      const plaintext = openAsBuyer({
        envelope,
        keys: account.sealKeys,
        orderId: order.id.toString(),
        buyerAddress: order.buyer,
      });
      const h = hashPlaintext(plaintext);
      if (!bytesEqual(fromHex(h), fromHex(listing.plaintextHash))) {
        throw new Error(`Plaintext hash mismatch: got ${h}`);
      }

      const signature = doc.meta?.signature as MessageSignature | undefined;
      if (signature && doc.meta?.sellerBech32) {
        const ok = verifyEnvelopeSig({
          envelopeHash: order.envelopeHash,
          orderId: order.id.toString(),
          signerBech32: doc.meta.sellerBech32,
          signature,
        });
        if (!ok) throw new Error("Seller envelope signature failed verification");
      }

      setPlainPreview(fromUtf8(plaintext).slice(0, 2000));
      setOutsider(
        outsiderCannotOpen({
          envelope,
          orderId: order.id.toString(),
          buyerAddress: order.buyer,
        }),
      );

      const addr = typeof evmAccount === "string" ? evmAccount : (evmAccount as Account).address;
      const hash = await confirmTx(evmClient, addr, order.id);
      setMsg(`Confirmed — escrow released. Tx ${hash}`);
      await getPublicClient().waitForTransactionReceipt({ hash });
      await refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function doRefund() {
    if (!order || !evmClient || !evmAccount) return;
    setBusy(true);
    try {
      const addr = typeof evmAccount === "string" ? evmAccount : (evmAccount as Account).address;
      const hash = await refundTx(evmClient, addr, order.id);
      await getPublicClient().waitForTransactionReceipt({ hash });
      setMsg(`Refunded. ${hash}`);
      await refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!order) return <div className="panel p-6 text-sm text-slate-400">Loading order…</div>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="panel space-y-3 p-6">
        <h1 className="text-2xl font-semibold text-white">Order #{order.id.toString()}</h1>
        <p className="text-sm text-slate-400">
          Status: <span className="text-cyan-200">{OrderStatusLabel[order.status]}</span> ·{" "}
          {formatEther(order.price)} QOR
        </p>
        <dl className="grid gap-2 text-xs text-slate-400">
          <div className="flex justify-between"><dt>Buyer</dt><dd className="mono text-slate-200">{order.buyer}</dd></div>
          <div className="flex justify-between"><dt>Seller</dt><dd className="mono text-slate-200">{order.seller}</dd></div>
          <div className="flex justify-between"><dt>Listing</dt><dd>#{order.listingId.toString()}</dd></div>
          {order.ciphertextPointer && (
            <div className="flex justify-between gap-3"><dt>Pointer</dt><dd className="mono break-all text-slate-200">{order.ciphertextPointer}</dd></div>
          )}
        </dl>

        {role === "seller" && order.status === 1 && (
          <button className="btn-primary w-full" disabled={busy} onClick={() => void sealAndDeliver()}>
            {busy ? "Sealing…" : "Seal to buyer & deliver"}
          </button>
        )}
        {role === "buyer" && order.status === 2 && (
          <button className="btn-primary w-full" disabled={busy} onClick={() => void decryptAndConfirm()}>
            {busy ? "Decrypting…" : "Decrypt, verify & confirm release"}
          </button>
        )}
        {role === "buyer" && order.status === 1 && (
          <button className="btn-danger w-full" disabled={busy} onClick={() => void doRefund()}>
            Refund after timeout
          </button>
        )}
        {msg && <p className="text-sm text-slate-300">{msg}</p>}
        {plainPreview && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="label text-emerald-200">Decrypted plaintext (preview)</div>
            <pre className="whitespace-pre-wrap text-xs text-emerald-50">{plainPreview}</pre>
          </div>
        )}
        {outsider && (
          <div className={`rounded-xl border p-4 text-sm ${outsider.blocked ? "border-emerald-500/30 text-emerald-100" : "border-rose-500/30 text-rose-100"}`}>
            Outsider open attempt: {outsider.blocked ? `blocked (${outsider.code})` : "UNEXPECTEDLY SUCCEEDED"}
          </div>
        )}
      </div>
    </div>
  );
}
