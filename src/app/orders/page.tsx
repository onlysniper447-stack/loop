"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import {
  formatEther,
  OrderStatusLabel,
  readNextOrderId,
  readOrder,
  type OrderView,
} from "@/lib/escrow";
import { escrowAddress } from "@/lib/chain";
import { friendlyError } from "@/lib/errors";
import { ErrorNotice, Notice } from "@/components/Notice";

export default function OrdersPage() {
  const { account, evmAddress } = useSession();
  const [error, setError] = useState("");
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const escrow = escrowAddress();

  useEffect(() => {
    const me = (evmAddress ?? account?.address.hex)?.toLowerCase();
    if (!escrow || !me) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const next = await readNextOrderId();
        const mine: OrderView[] = [];
        for (let id = 1n; id < next; id++) {
          const o = await readOrder(id);
          if (!o) continue;
          if (o.buyer.toLowerCase() === me || o.seller.toLowerCase() === me) mine.push(o);
        }
        if (!cancelled) setOrders(mine.reverse());
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [escrow, account, evmAddress]);

  const me = (evmAddress ?? account?.address.hex)?.toLowerCase();
  const nextAction = (o: OrderView, seller: boolean) =>
    o.status === 1
      ? seller
        ? "Your move: seal & deliver"
        : "Waiting for seller"
      : o.status === 2
        ? seller
          ? "Waiting for buyer review (auto-release after window)"
          : "Your move: decrypt, then confirm or dispute"
        : o.status === 5
          ? "Disputed — awaiting arbiter"
          : o.status === 3
            ? "Complete — paid to seller"
            : o.status === 4
              ? "Refunded to buyer"
              : OrderStatusLabel[o.status] ?? String(o.status);

  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-2">
        <p className="eyebrow">Orders</p>
        <h1 className="h-page">Your orders</h1>
        <p className="text-sm leading-relaxed text-muted">
          Sellers seal &amp; deliver. Buyers decrypt, check the hash, then release. Escrow only pays out after the
          buyer confirms.
        </p>
      </div>
      {!account && !evmAddress && (
        <div className="panel p-8">
          <h2 className="font-display text-2xl text-ink">No key in this browser</h2>
          <p className="mt-2 text-sm text-muted">Orders are found by your address. Set up a key to see yours.</p>
          <Link href="/keys" className="btn-primary mt-5">
            Set up a key
          </Link>
        </div>
      )}
      {!escrow && <Notice tone="warn" title="Escrow address not set" />}
      {error && <ErrorNotice error={friendlyError(error)} onRetry={() => location.reload()} />}
      {loading && (
        <div className="space-y-3" aria-busy="true" aria-label="Scanning chain for your orders">
          {[0, 1].map((i) => (
            <div key={i} className="panel h-16 animate-pulse" />
          ))}
        </div>
      )}
      <div className="space-y-3">
        {orders.map((o) => {
          const seller = o.seller.toLowerCase() === me;
          const yourMove = (seller && o.status === 1) || (!seller && o.status === 2);
          return (
            <Link
              key={o.id.toString()}
              href={`/order/${o.id}`}
              className={`panel flex flex-wrap items-center justify-between gap-4 p-4 transition hover:border-accent/40 ${yourMove ? "border-accent/30" : ""}`}
            >
              <div>
                <div className="text-sm font-medium text-ink">
                  Order #{o.id.toString()} <span className="text-faint">· listing #{o.listingId.toString()} · {seller ? "selling" : "buying"}</span>
                </div>
                <div className={`mt-1 text-xs ${yourMove ? "text-accent" : "text-muted"}`}>
                  {nextAction(o, seller)} · <span className="font-mono">{formatEther(o.price)} QOR</span>
                </div>
              </div>
              <span className="text-xs text-accent">Open →</span>
            </Link>
          );
        })}
        {!loading && !error && me && escrow && orders.length === 0 && (
          <div className="panel p-8">
            <h2 className="font-display text-2xl text-ink">No orders for this address yet</h2>
            <p className="mt-2 max-w-md text-sm text-muted">
              When you buy a listing, or someone buys yours, the order shows up here with what to do next.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/market" className="btn-primary">
                Browse the market
              </Link>
              <Link href="/create" className="btn-ghost">
                List a file
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
