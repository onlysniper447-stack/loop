"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { buyTx, formatEther, getPublicClient, readListing, type ListingView } from "@/lib/escrow";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { friendlyError, plainError, type Friendly } from "@/lib/errors";
import { Stepper, stepsAt, type Step } from "@/components/Stepper";
import { ErrorNotice, Notice } from "@/components/Notice";

type Meta = { title?: string; description?: string; preview?: string; filename?: string; bytes?: number };

const STEPS = ["Send payment to LoopEscrow", "Wait for block confirmation"];

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { evmClient, evmAddress, evmAccount, account } = useSession();
  const router = useRouter();
  const [listing, setListing] = useState<ListingView | null>(null);
  const [loadErr, setLoadErr] = useState<Friendly | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [meta, setMeta] = useState<Meta>({});
  const [err, setErr] = useState<Friendly | null>(null);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasCard, setHasCard] = useState<boolean | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const row = await readListing(BigInt(id));
        if (!row) return setNotFound(true);
        setListing(row);
        if (row.metadataURI) {
          try {
            const res = await fetch(row.metadataURI);
            if (res.ok) setMeta(await res.json());
          } catch {
            /* metadata optional */
          }
        }
      } catch (e) {
        setLoadErr(friendlyError(e));
      }
    })();
  }, [id]);

  useEffect(() => {
    if (!evmAddress) return setHasCard(null);
    fetch(`/api/cards/${evmAddress.toLowerCase()}`)
      .then((r) => setHasCard(r.ok))
      .catch(() => setHasCard(null));
  }, [evmAddress]);

  async function buy() {
    setErr(null);
    if (!listing || !evmClient || !evmAccount || !evmAddress) {
      setErr(plainError("You need a key first", "Create a Loop demo key or connect QoreX on the Keys page."));
      return;
    }
    setBusy(true);
    let at = 0;
    try {
      setSteps(stepsAt(STEPS, 0, "active", { 0: `${formatEther(listing.price)} QOR + gas` }));
      const hash = await buyTx(evmClient, evmAccount, listing.id, listing.price);
      at = 1;
      setSteps(stepsAt(STEPS, 1, "active", { 0: hash }));
      await getPublicClient().waitForTransactionReceipt({ hash });
      setSteps(stepsAt(STEPS, 2, "done", { 0: hash }));
      setTimeout(() => router.push("/orders"), 900);
    } catch (e) {
      setSteps(stepsAt(STEPS, at, "error"));
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loadErr) return <ErrorNotice error={loadErr} onRetry={() => location.reload()} />;
  if (notFound)
    return (
      <div className="panel mx-auto max-w-xl p-8 text-center">
        <h1 className="font-display text-3xl text-ink">Listing not found</h1>
        <p className="mt-2 text-sm text-muted">There&apos;s no listing #{id} on LoopEscrow.</p>
        <Link href="/market" className="btn-ghost mt-5">
          Back to market
        </Link>
      </div>
    );
  if (!listing)
    return (
      <div className="panel mx-auto max-w-2xl animate-pulse space-y-4 p-6" aria-busy="true" aria-label="Loading listing">
        <div className="h-8 w-2/3 rounded bg-surface-2" />
        <div className="h-4 w-full rounded bg-surface-2" />
        <div className="h-4 w-5/6 rounded bg-surface-2" />
        <div className="h-24 rounded bg-surface-2" />
      </div>
    );

  const me = evmAddress?.toLowerCase();
  const isSeller = !!me && listing.seller.toLowerCase() === me;

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <article className="space-y-6 lg:col-span-7">
        <div>
          <p className="eyebrow">Listing #{listing.id.toString()}</p>
          <h1 className="mt-2 font-display text-display-sm text-ink">{meta.title ?? `Listing #${listing.id}`}</h1>
        </div>
        {meta.description && <p className="text-base leading-relaxed text-ink/85">{meta.description}</p>}
        {meta.preview && (
          <div className="rounded-xl border border-line bg-bg/70 p-4">
            <div className="label">Public preview</div>
            <pre className="whitespace-pre-wrap font-mono text-xs text-muted">{meta.preview}</pre>
          </div>
        )}
        <section aria-labelledby="commitment" className="rounded-xl border border-accent/35 bg-accent/[0.06] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="commitment" className="text-sm font-semibold text-ink">
              Seller&apos;s commitment
            </h2>
            <span className="font-mono text-2xs text-faint">SHA3-256 · on chain since listing</span>
          </div>
          <p className="mt-3 break-all font-mono text-sm text-accent-strong">{listing.plaintextHash}</p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            The seller fixed this hash of the file before anyone paid. After delivery your browser decrypts the file and
            compares its hash to this one: a match lets you release payment, a mismatch lets you dispute.
          </p>
        </section>
        <dl className="divide-y divide-line/70 rounded-xl border border-line text-xs">
          <div className="grid gap-1 p-3 sm:grid-cols-[9rem_1fr]">
            <dt className="text-faint">Seller</dt>
            <dd>
              <a className="break-all font-mono text-ink hover:text-accent-strong" href={explorerAddress(listing.seller)} target="_blank" rel="noreferrer">
                {listing.seller}
              </a>
            </dd>
          </div>
          <div className="grid gap-1 p-3 sm:grid-cols-[9rem_1fr]">
            <dt className="text-faint">File</dt>
            <dd className="text-ink">
              {meta.filename ?? "—"} {meta.bytes ? `· ${meta.bytes.toLocaleString()} bytes` : ""}
            </dd>
          </div>
        </dl>
      </article>

      <aside className="lg:col-span-5">
        <div className="panel sticky top-28 space-y-5 p-6">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Price</span>
            <span className="font-mono text-2xl text-ink">{formatEther(listing.price)} QOR</span>
          </div>
          <ol className="space-y-1.5 text-xs text-muted">
            <li>1. Your payment is locked in LoopEscrow — not sent to the seller.</li>
            <li>2. The seller seals the file to your ML-KEM-1024 key.</li>
            <li>3. You decrypt and check the hash against the commitment, then confirm — or dispute a mismatch.</li>
            <li>4. Silence after the review window releases payment to the seller.</li>
          </ol>
          {!listing.active ? (
            <Notice tone="warn" title="This listing is no longer active" />
          ) : isSeller ? (
            <Notice tone="info" title="This is your listing">
              Wait for a buyer, then seal &amp; deliver from{" "}
              <Link href="/orders" className="text-accent hover:underline">
                Orders
              </Link>{" "}
              in this same browser.
            </Notice>
          ) : (
            <>
              {!account && (
                <Notice tone="info" title="Set up a key to buy">
                  <Link href="/keys" className="text-accent hover:underline">
                    Generate a Loop demo key
                  </Link>{" "}
                  and publish your recipient card first.
                </Notice>
              )}
              {account && hasCard === false && (
                <Notice tone="warn" title="Publish your recipient card first">
                  The seller can only seal to you after you publish it on{" "}
                  <Link href="/keys" className="text-accent hover:underline">
                    Keys
                  </Link>
                  .
                </Notice>
              )}
              <button className="btn-primary w-full py-3" disabled={busy || !account} onClick={() => void buy()}>
                {busy ? "Locking payment…" : "Buy — lock payment in escrow"}
              </button>
            </>
          )}
          {steps && <Stepper steps={steps} label="Purchase progress" />}
          {steps?.every((s) => s.state === "done") && (
            <Notice tone="good" title="Payment locked in escrow">
              Taking you to Orders…{" "}
              {steps[0]?.note && (
                <a className="text-accent hover:underline" href={explorerTx(steps[0].note)} target="_blank" rel="noreferrer">
                  View tx ↗
                </a>
              )}
            </Notice>
          )}
          {err && <ErrorNotice error={err} onRetry={() => void buy()} />}
        </div>
      </aside>
    </div>
  );
}
