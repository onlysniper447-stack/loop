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
import { nextFrame } from "@/lib/errors";

export default function DemoPage() {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function push(line: string) {
    setLog((prev) => [...prev, line]);
  }

  async function run() {
    setBusy(true);
    setLog([]);
    await nextFrame();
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
      <div className="space-y-2">
        <p className="eyebrow">Outsider demo</p>
        <h1 className="h-page">An outsider can&apos;t open it</h1>
        <p className="text-sm leading-relaxed text-muted">
          A real ML-KEM-1024 + X25519 seal and open, run in this browser. A third keypair that wasn&apos;t sealed to gets{" "}
          <code className="mono text-xs text-ink">NOT_A_RECIPIENT</code>. Same logic as{" "}
          <code className="mono text-xs text-ink">npm run prove</code>. No wallet or test QOR needed.
        </p>
      </div>
      <div className="panel space-y-4 p-6">
        <button className="btn-primary" disabled={busy} onClick={() => void run()}>
          {busy ? "Running…" : "Run seal → open → outsider check"}
        </button>
        <pre
          aria-live="polite"
          className="min-h-40 whitespace-pre-wrap break-all rounded-lg border border-line bg-bg p-4 font-mono text-xs text-accent-strong"
        >
          {log.join("\n") || "Results appear here."}
        </pre>
      </div>
    </div>
  );
}
