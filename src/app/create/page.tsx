"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { hashPlaintext } from "@/lib/crypto";
import { createListingTx, getPublicClient } from "@/lib/escrow";
import { escrowAddress, explorerTx } from "@/lib/chain";
import type { Account } from "viem";

export default function CreatePage() {
  const { account, evmClient, evmAccount, mode } = useSession();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState("");
  const [price, setPrice] = useState("0.1");
  const [file, setFile] = useState<File | null>(null);
  const [plaintext, setPlaintext] = useState<Uint8Array | null>(null);
  const [hash, setHash] = useState<`0x${string}` | "">("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [tx, setTx] = useState("");

  async function onFile(f: File | null) {
    setFile(f);
    if (!f) {
      setPlaintext(null);
      setHash("");
      return;
    }
    const buf = new Uint8Array(await f.arrayBuffer());
    setPlaintext(buf);
    setHash(hashPlaintext(buf));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !evmClient || !evmAccount) {
      setMsg("Create a local demo key or connect QoreX first.");
      return;
    }
    if (!escrowAddress()) {
      setMsg("Deploy LoopEscrow and set NEXT_PUBLIC_LOOP_ESCROW_ADDRESS first.");
      return;
    }
    if (!plaintext || !hash) {
      setMsg("Choose a file to sell.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      // stash plaintext for later seal (seller-only, this browser)
      // chunked base64 to avoid spread-arg limits on larger demos
      let bin = "";
      for (let i = 0; i < plaintext.length; i++) bin += String.fromCharCode(plaintext[i]!);
      sessionStorage.setItem(`loop.plaintext.${hash}`, btoa(bin));

      // Prefer data: URI so title/description survive Vercel serverless (no disk).
      const metaDoc = {
        title,
        description,
        preview,
        filename: file?.name,
        bytes: plaintext.length,
      };
      const uri =
        "data:application/json;base64," +
        btoa(unescape(encodeURIComponent(JSON.stringify(metaDoc))));
      // Best-effort mirror to API (warm cache); ignore failures.
      void fetch("/api/metadata", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(metaDoc),
      }).catch(() => undefined);

      const accountAddr =
        typeof evmAccount === "string" ? evmAccount : (evmAccount as Account).address;
      const hashTx = await createListingTx(evmClient, accountAddr, {
        priceQor: price,
        plaintextHash: hash,
        metadataURI: uri,
      });
      setTx(hashTx);
      setMsg("Waiting for confirmation…");
      await getPublicClient().waitForTransactionReceipt({ hash: hashTx });
      setMsg("Listing created.");
      router.push("/market");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Create listing</h1>
        <p className="mt-1 text-sm text-slate-400">
          File stays in this browser until a buyer pays. Only the SHA3-256 hash and public metadata
          go on chain. Mode: <span className="text-cyan-200">{mode}</span>
        </p>
      </div>
      <form className="panel space-y-5 p-6" onSubmit={submit}>
        <div>
          <label className="label">Title</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Nigeria DeFi wallet dataset" />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea className="input min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={4000} placeholder="What the buyer gets after decrypting." />
        </div>
        <div>
          <label className="label">Public preview / sample</label>
          <textarea className="input min-h-20" value={preview} onChange={(e) => setPreview(e.target.value)} maxLength={8000} placeholder="Safe sample rows or abstract — never the secret payload." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Price (test QOR)</label>
            <input className="input mono" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <div>
            <label className="label">File (plaintext)</label>
            <input
              className="input"
              type="file"
              onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
              required
            />
          </div>
        </div>
        {hash && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs">
            <div className="text-slate-400">SHA3-256 plaintext hash</div>
            <div className="mono break-all text-cyan-100">{hash}</div>
            <div className="mt-1 text-slate-500">{plaintext?.length ?? 0} bytes · {file?.name}</div>
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy || !account}>
          {busy ? "Submitting…" : "List on LoopEscrow"}
        </button>
        {msg && <p className="text-sm text-slate-300">{msg}</p>}
        {tx && (
          <a className="text-xs text-cyan-300 hover:underline" href={explorerTx(tx)} target="_blank" rel="noreferrer">
            View tx
          </a>
        )}
      </form>
    </div>
  );
}
