"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { hashPlaintext } from "@/lib/crypto";
import { createListingTx, getPublicClient } from "@/lib/escrow";
import { escrowAddress, explorerTx } from "@/lib/chain";
import { friendlyError, nextFrame, plainError, type Friendly } from "@/lib/errors";
import { Stepper, stepsAt, type Step } from "@/components/Stepper";
import { ErrorNotice, Notice } from "@/components/Notice";

const STEPS = ["Keep file in this browser", "Send listing transaction", "Wait for block confirmation"];

const EXAMPLES = [
  {
    title: "Lagos FX street-rate dataset (weekly CSV)",
    description:
      "Parallel-market naira/USD buy and sell rates collected across Lagos markets, one row per market per day. Updated weekly.",
    preview: "date,market,buy,sell\n(sample rows only — the full file is sealed to the buyer)",
  },
  {
    title: "Audited smart-contract findings (pre-disclosure)",
    description:
      "Security review findings for a protocol team, shared before public disclosure. PDF with severity, PoC notes and fix status.",
    preview: "Scope and severity summary only. Findings detail is sealed to the buyer.",
  },
];

export default function CreatePage() {
  const { account, evmClient, evmAddress, evmAccount } = useSession();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState("");
  const [price, setPrice] = useState("0.01");
  const [file, setFile] = useState<File | null>(null);
  const [plaintext, setPlaintext] = useState<Uint8Array | null>(null);
  const [hash, setHash] = useState<`0x${string}` | "">("");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [err, setErr] = useState<Friendly | null>(null);
  const [done, setDone] = useState(false);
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
    setErr(null);
    if (!account || !evmClient || !evmAccount || !evmAddress) {
      setErr(plainError("You need a key first", "Create a Loop demo key or connect QoreX on the Keys page."));
      return;
    }
    if (!escrowAddress()) {
      setErr(plainError("Escrow not configured", "LoopEscrow address is not set for this deployment."));
      return;
    }
    if (!plaintext || !hash) {
      setErr(plainError("Choose a file to sell"));
      return;
    }
    setBusy(true);
    setDone(false);
    let at = 0;
    try {
      setSteps(stepsAt(STEPS, 0));
      await nextFrame();
      // stash plaintext for later seal (seller-only, this browser tab session)
      let bin = "";
      for (let i = 0; i < plaintext.length; i++) bin += String.fromCharCode(plaintext[i]!);
      sessionStorage.setItem(`loop.plaintext.${hash}`, btoa(bin));

      // data: URI so title/description survive Vercel serverless (no disk).
      const metaDoc = { title, description, preview, filename: file?.name, bytes: plaintext.length };
      const uri = "data:application/json;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(metaDoc))));
      void fetch("/api/metadata", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(metaDoc),
      }).catch(() => undefined);

      at = 1;
      setSteps(stepsAt(STEPS, 1, "active", { 1: "Approve in your wallet if asked" }));
      const hashTx = await createListingTx(evmClient, evmAccount, {
        priceQor: price,
        plaintextHash: hash,
        metadataURI: uri,
      });
      setTx(hashTx);
      at = 2;
      setSteps(stepsAt(STEPS, 2, "active", { 1: hashTx }));
      await getPublicClient().waitForTransactionReceipt({ hash: hashTx });
      setSteps(stepsAt(STEPS, 3, "done", { 1: hashTx }));
      setDone(true);
      setTimeout(() => router.push("/market"), 1400);
    } catch (e2) {
      setSteps(stepsAt(STEPS, at, "error"));
      setErr(friendlyError(e2));
    } finally {
      setBusy(false);
    }
  }

  const noKey = !account;

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <p className="eyebrow">Sell</p>
        <h1 className="h-page">Create a listing</h1>
        <p className="text-sm leading-relaxed text-muted">
          Only the file&apos;s SHA3-256 hash and the public details below go on chain. The file stays in this browser
          tab until a buyer pays and you seal it to them.
        </p>
        <Notice tone="warn" title="Everything in these fields is public">
          Title, description, preview and filename are readable by anyone on chain. Don&apos;t put secrets — or your
          own name in a filename — here.
        </Notice>
        <div>
          <div className="label">Start from an example</div>
          <div className="flex flex-col gap-2">
            {EXAMPLES.map((x) => (
              <button
                key={x.title}
                type="button"
                className="btn-ghost justify-start text-left !text-xs"
                onClick={() => {
                  setTitle(x.title);
                  setDescription(x.description);
                  setPreview(x.preview);
                }}
              >
                {x.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      <form className="panel space-y-5 p-6 lg:col-span-8" onSubmit={submit} aria-busy={busy}>
        {noKey && (
          <Notice tone="info" title="You need a key to list">
            <Link href="/keys" className="text-accent hover:underline">
              Set up a key
            </Link>{" "}
            first — it takes one click.
          </Notice>
        )}
        <div>
          <label className="label" htmlFor="title">Title</label>
          <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Lagos FX street-rate dataset (weekly CSV)" />
        </div>
        <div>
          <label className="label" htmlFor="desc">Description</label>
          <textarea id="desc" className="input min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={4000} placeholder="What the buyer gets after decrypting." />
        </div>
        <div>
          <label className="label" htmlFor="preview">Public preview / sample</label>
          <textarea id="preview" className="input min-h-20" value={preview} onChange={(e) => setPreview(e.target.value)} maxLength={8000} placeholder="Safe sample rows or an abstract — never the secret payload." />
        </div>
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <div>
            <label className="label" htmlFor="price">Price (test QOR)</label>
            <input id="price" className="input mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="file">File</label>
            <input
              id="file"
              className="input file:mr-3 file:rounded-md file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-xs file:text-ink"
              type="file"
              onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
              required
            />
          </div>
        </div>
        {hash && (
          <div className="rounded-lg border border-line bg-bg/70 p-3 text-xs">
            <div className="text-faint">SHA3-256 of your file — this goes on chain</div>
            <div className="mono mt-1 break-all text-accent-strong">{hash}</div>
            <div className="mt-1 text-faint">
              {plaintext?.length.toLocaleString() ?? 0} bytes · {file?.name}
            </div>
          </div>
        )}
        <button className="btn-primary w-full py-3" disabled={busy || noKey}>
          {busy ? "Listing…" : "List on LoopEscrow"}
        </button>
        {steps && <Stepper steps={steps} label="Listing progress" />}
        {err && <ErrorNotice error={err} />}
        {done && (
          <Notice tone="good" title="Listing created">
            Taking you to the market…{" "}
            {tx && (
              <a className="text-accent hover:underline" href={explorerTx(tx)} target="_blank" rel="noreferrer">
                View transaction ↗
              </a>
            )}
          </Notice>
        )}
      </form>
    </div>
  );
}
