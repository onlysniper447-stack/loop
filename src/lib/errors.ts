export type FriendlyKind =
  | "qorex-coin118"
  | "rejected"
  | "unauthorized"
  | "insufficient-funds"
  | "network"
  | "no-card"
  | "no-plaintext"
  | "other";

export type Friendly = { kind: FriendlyKind; title: string; detail: string; raw: string };

/** Map wallet/RPC/viem errors to something a person can act on. Raw text is kept for the details toggle. */
export function friendlyError(err: unknown): Friendly {
  const raw = err instanceof Error ? err.message : String(err);
  const t = raw.toLowerCase();

  if (t.includes("coin 118") || (t.includes("qorex") && t.includes("evm lane"))) {
    return {
      kind: "qorex-coin118",
      title: "This QoreX account can't pay on the EVM side",
      detail:
        "You're connected with QoreX's native QoreChain account (coin 118). LoopEscrow lives on QoreChain's EVM lane, which needs an Ethereum-style account (coin 60). Use a Loop demo key, or add a coin 60 account in QoreX.",
      raw,
    };
  }
  if (t.includes("user rejected") || t.includes("user denied") || t.includes("rejected the request") || t.includes("4001")) {
    return { kind: "rejected", title: "Request cancelled", detail: "The wallet request was rejected. Nothing was sent.", raw };
  }
  if (t.includes("not been authorized") || t.includes("unauthorized") || t.includes("4100")) {
    return {
      kind: "unauthorized",
      title: "Wallet hasn't authorised this account",
      detail: "Open your wallet, approve Loop for this account, then try again. Or switch to a Loop demo key.",
      raw,
    };
  }
  if (t.includes("insufficient funds") || t.includes("exceeds the balance") || t.includes("insufficient balance")) {
    return {
      kind: "insufficient-funds",
      title: "Not enough test QOR",
      detail: "This address needs test QOR for the price plus gas. Top it up from the faucet, wait a few seconds, then retry.",
      raw,
    };
  }
  if (t.includes("reviewwindowopen")) {
    return { kind: "other", title: "Review window still open", detail: "The buyer can still confirm or dispute. Auto-release unlocks when the countdown ends.", raw };
  }
  if (t.includes("reviewwindowclosed")) {
    return { kind: "other", title: "Review window has closed", detail: "Disputes are only accepted inside the review window. The payment can now be released to the seller.", raw };
  }
  if (t.includes("hashmatchescommitment")) {
    return { kind: "other", title: "Nothing to dispute", detail: "The hash you computed matches the seller's commitment, so the file is what was listed.", raw };
  }
  if (t.includes("notarbiter")) {
    return { kind: "other", title: "Only the arbiter can resolve disputes", detail: "Switch to the arbiter account to settle this order.", raw };
  }
  if (t.includes("timeoutnotelapsed")) {
    return { kind: "other", title: "Delivery timeout not reached", detail: "Refunds open once the delivery timeout has passed since payment.", raw };
  }
  if (t.includes("buyer has not published")) {
    return {
      kind: "no-card",
      title: "Buyer hasn't published a recipient card",
      detail: "Ask the buyer to open Keys and press Publish recipient card, then seal again.",
      raw,
    };
  }
  if (t.includes("plaintext not in this browser")) {
    return {
      kind: "no-plaintext",
      title: "The file isn't in this browser",
      detail:
        "Loop keeps the plaintext only in the browser tab session that created the listing. Deliver from that browser, or re-list the file here.",
      raw,
    };
  }
  if (t.includes("fetch failed") || t.includes("failed to fetch") || t.includes("network") || t.includes("timeout")) {
    return { kind: "network", title: "Network problem", detail: "Couldn't reach the testnet RPC or Loop API. Check your connection and retry.", raw };
  }
  return { kind: "other", title: "Something went wrong", detail: raw.split("\n")[0]!.slice(0, 280), raw };
}

/** Yield to the browser so step changes paint before heavy synchronous crypto runs. */
export function nextFrame(): Promise<void> {
  return new Promise((r) => {
    if (typeof requestAnimationFrame === "undefined") return setTimeout(r, 0);
    requestAnimationFrame(() => setTimeout(r, 0));
  });
}

/** A plain validation/precondition message shaped like a Friendly error. */
export function plainError(title: string, detail = ""): Friendly {
  return { kind: "other", title, detail, raw: "" };
}
