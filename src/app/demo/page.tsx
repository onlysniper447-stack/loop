"use client";

import { useState } from "react";
import {
  freshSealKeys,
  sealForBuyer,
  openAsBuyer,
  outsiderCannotOpen,
  fromUtf8,
  utf8,
  hashPlaintext,
} from "@/lib/crypto";

export default function DemoPage() {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function push(line: string) {
    setLog((prev) => [...prev, line]);
  }

  async function run() {
    setBusy(true);
    setLog([]);
    try {
      const buyer = freshSealKeys();
      const sample = utf8("Loop outsider demo — confidential brief ALPHA");
      push(`plaintext hash ${hashPlaintext(sample)}`);
      const sealed = sealForBuyer({
        plaintext: sample,
        buyerKeys: buyer,
        orderId: "demo-1",
        buyerAddress: "0xbuyer",
      });
      push(`envelope ${sealed.envelope.length} bytes · hash ${sealed.envelopeHash}`);
      const opened = openAsBuyer({
        envelope: sealed.envelope,
        keys: buyer,
        orderId: "demo-1",
        buyerAddress: "0xbuyer",
      });
      push(`buyer opened: ${fromUtf8(opened)}`);
      const result = outsiderCannotOpen({
        envelope: sealed.envelope,
        orderId: "demo-1",
        buyerAddress: "0xbuyer",
      });
      push(
        result.blocked
          ? `outsider blocked ✓ (${result.code})`
          : "outsider opened — FAILURE",
      );
    } catch (err) {
      push(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Outsider can&apos;t open it</h1>
        <p className="mt-1 text-sm text-slate-400">
          Live ML-KEM-1024 hybrid seal → open in this browser. A third keypair gets{" "}
          <code className="mono text-xs">NOT_A_RECIPIENT</code>. Same logic as{" "}
          <code className="mono text-xs">npm run prove</code>.
        </p>
      </div>
      <div className="panel space-y-4 p-6">
        <button className="btn-primary" disabled={busy} onClick={() => void run()}>
          {busy ? "Running…" : "Run seal → open → outsider check"}
        </button>
        <pre className="min-h-40 whitespace-pre-wrap rounded-xl bg-slate-950 p-4 text-xs text-cyan-100">
          {log.join("\n") || "Results appear here."}
        </pre>
      </div>
    </div>
  );
}
