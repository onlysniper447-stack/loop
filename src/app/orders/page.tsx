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

export default function OrdersPage() {
  const { account } = useSession();
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const escrow = escrowAddress();

  useEffect(() => {
    if (!escrow || !account) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const next = await readNextOrderId();
      const mine: OrderView[] = [];
      const me = account.address.hex.toLowerCase();
      for (let id = 1n; id < next; id++) {
        const o = await readOrder(id);
        if (!o) continue;
        if (o.buyer.toLowerCase() === me || o.seller.toLowerCase() === me) mine.push(o);
      }
      if (!cancelled) {
        setOrders(mine.reverse());
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [escrow, account]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Orders</h1>
        <p className="mt-1 text-sm text-slate-400">
          Seller: seal & deliver. Buyer: decrypt & confirm. Escrow releases only after confirm.
        </p>
      </div>
      {!account && <div className="panel p-5 text-sm text-slate-400">Create a local key or connect QoreX.</div>}
      {!escrow && <div className="panel p-5 text-sm text-amber-100">Escrow address not set.</div>}
      {loading && <div className="text-sm text-slate-500">Scanning chain…</div>}
      <div className="space-y-3">
        {orders.map((o) => {
          const role =
            account && o.seller.toLowerCase() === account.address.hex.toLowerCase() ? "Seller" : "Buyer";
          return (
            <Link key={o.id.toString()} href={`/order/${o.id}`} className="panel flex items-center justify-between gap-4 p-4 hover:border-cyan-400/30">
              <div>
                <div className="text-sm font-medium text-white">
                  Order #{o.id.toString()} · Listing #{o.listingId.toString()} · {role}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {OrderStatusLabel[o.status] ?? o.status} · {formatEther(o.price)} QOR
                </div>
              </div>
              <span className="text-xs text-cyan-300">Open →</span>
            </Link>
          );
        })}
        {!loading && account && escrow && orders.length === 0 && (
          <div className="panel p-6 text-center text-sm text-slate-400">No orders for this address yet.</div>
        )}
      </div>
    </div>
  );
}
