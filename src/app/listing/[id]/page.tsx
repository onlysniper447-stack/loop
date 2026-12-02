"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import {
  buyTx,
  formatEther,
  getPublicClient,
  readListing,
  type ListingView,
} from "@/lib/escrow";
import type { Account } from "viem";

type Meta = { title?: string; description?: string; preview?: string; filename?: string; bytes?: number };

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { evmClient, evmAccount, account } = useSession();
  const router = useRouter();
  const [listing, setListing] = useState<ListingView | null>(null);
  const [meta, setMeta] = useState<Meta>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const listingId = BigInt(id);
    void (async () => {
      const row = await readListing(listingId);
      setListing(row);
      if (row?.metadataURI) {
        const res = await fetch(row.metadataURI);
        if (res.ok) setMeta(await res.json());
      }
    })();
  }, [id]);

  async function buy() {
    if (!listing || !evmClient || !evmAccount) {
      setMsg("Connect a key first.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const addr = typeof evmAccount === "string" ? evmAccount : (evmAccount as Account).address;
      const hash = await buyTx(evmClient, addr, listing.id, listing.price);
      setMsg(`Tx ${hash} — waiting…`);
      await getPublicClient().waitForTransactionReceipt({ hash });
      setMsg("Paid — escrow locked. Open Orders to track delivery.");
      router.push("/orders");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!listing) {
    return <div className="panel p-6 text-sm text-slate-400">Loading listing…</div>;
  }

  const isSeller =
    account && listing.seller.toLowerCase() === account.address.hex.toLowerCase();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="panel space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold text-white">{meta.title ?? `Listing #${listing.id}`}</h1>
          <span className="mono rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-cyan-200">
            {formatEther(listing.price)} QOR
          </span>
        </div>
        <p className="text-sm leading-relaxed text-slate-300">{meta.description}</p>
        {meta.preview && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="label">Public preview</div>
            <pre className="whitespace-pre-wrap text-xs text-slate-300">{meta.preview}</pre>
          </div>
        )}
        <dl className="grid gap-2 text-xs text-slate-400">
          <div className="flex justify-between gap-3">
            <dt>Seller</dt>
            <dd className="mono text-slate-200">{listing.seller}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>Plaintext hash</dt>
            <dd className="mono break-all text-slate-200">{listing.plaintextHash}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>File</dt>
            <dd>
              {meta.filename ?? "—"} {meta.bytes ? `(${meta.bytes} bytes)` : ""}
            </dd>
          </div>
        </dl>
        {!isSeller ? (
          <button className="btn-primary w-full" disabled={busy || !account} onClick={() => void buy()}>
            {busy ? "Buying…" : "Buy — lock payment in escrow"}
          </button>
        ) : (
          <p className="text-sm text-amber-200">This is your listing. Wait for a buyer, then seal & deliver from Orders.</p>
        )}
        {msg && <p className="text-sm text-slate-300">{msg}</p>}
      </div>
    </div>
  );
}
