"use client";

import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseEther,
  formatEther,
  type Account,
  type WalletClient,
  type PublicClient,
  type Hash,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { loopEscrowAbi } from "./abi/LoopEscrow";
import { CHAIN, escrowAddress } from "./chain";
import type { Eip1193Provider } from "./wallet";

export const dianaChain = {
  id: CHAIN.evmId,
  name: CHAIN.name,
  nativeCurrency: CHAIN.nativeCurrency,
  rpcUrls: { default: { http: [CHAIN.evmRpc] } },
} as const;

export function getPublicClient(): PublicClient {
  return createPublicClient({
    chain: dianaChain,
    transport: http(CHAIN.evmRpc),
  });
}

/**
 * Who signs an escrow transaction.
 * - Loop demo key: a viem local `Account` → viem signs in the browser and sends `eth_sendRawTransaction`.
 * - Injected wallet (QoreX / MetaMask): the address → viem asks the wallet via `eth_sendTransaction`.
 */
export type Signer = Account | `0x${string}`;

/**
 * Never hand viem a bare address when the client holds a local key for it: a string `account`
 * overrides the client's local account and turns the call into RPC-side signing
 * (`eth_sendTransaction`), which public RPCs reject.
 */
export function signerFor(client: WalletClient, account: Signer): Signer {
  if (typeof account !== "string") return account;
  const own = client.account;
  if (own && own.type === "local" && own.address.toLowerCase() === account.toLowerCase()) return own;
  return account;
}

export function walletFromPrivateKey(pk: `0x${string}`): { account: Account; client: WalletClient } {
  const account = privateKeyToAccount(pk);
  const client = createWalletClient({
    account,
    chain: dianaChain,
    transport: http(CHAIN.evmRpc),
  });
  return { account, client };
}

export function walletFromProvider(provider: Eip1193Provider, address: `0x${string}`): WalletClient {
  return createWalletClient({
    account: address,
    chain: dianaChain,
    transport: custom(provider),
  });
}

export type ListingView = {
  id: bigint;
  seller: `0x${string}`;
  price: bigint;
  plaintextHash: `0x${string}`;
  metadataURI: string;
  active: boolean;
};

export type OrderView = {
  id: bigint;
  listingId: bigint;
  buyer: `0x${string}`;
  seller: `0x${string}`;
  price: bigint;
  status: number;
  ciphertextPointer: string;
  envelopeHash: `0x${string}`;
  paidAt: bigint;
  /** 0 until delivered (and always 0 on the legacy v1 contract). */
  deliveredAt: bigint;
  /** SHA3-256 the buyer computed when disputing; zero hash otherwise. */
  disputedHash: `0x${string}`;
};

/** Mirrors LoopEscrow.OrderStatus. Complete = paid to seller; Refunded = paid back to buyer. */
export const OrderStatus = { None: 0, Paid: 1, Delivered: 2, Complete: 3, Refunded: 4, Disputed: 5 } as const;
export const OrderStatusLabel = ["None", "Paid", "Delivered", "Complete", "Refunded", "Disputed"] as const;

export const ZERO_HASH = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

/** Fallbacks when the contract can't be read (match the deploy script defaults). */
export const DEFAULT_RULES = { deliveryTimeout: 3600n, reviewWindow: 3600n } as const;

// v1 contract (no review window) returned an 8-field Order. Kept so the UI still reads it.
const legacyGetOrderAbi = [
  {
    type: "function",
    name: "getOrder",
    stateMutability: "view",
    inputs: [{ name: "orderId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "listingId", type: "uint256" },
          { name: "buyer", type: "address" },
          { name: "seller", type: "address" },
          { name: "price", type: "uint256" },
          { name: "status", type: "uint8" },
          { name: "ciphertextPointer", type: "string" },
          { name: "envelopeHash", type: "bytes32" },
          { name: "paidAt", type: "uint256" },
        ],
      },
    ],
  },
] as const;

export type EscrowRules = {
  /** true when the deployed contract has review window / dispute / auto-release. */
  v2: boolean;
  deliveryTimeout: bigint;
  reviewWindow: bigint | null;
  arbiter: `0x${string}` | null;
  /** true when values were read from chain (false = fallback constants). */
  live: boolean;
};

let rulesCache: Promise<EscrowRules> | null = null;

/** Read deliveryTimeout / reviewWindow / arbiter from chain once per page load. */
export function readEscrowRules(): Promise<EscrowRules> {
  if (rulesCache) return rulesCache;
  rulesCache = (async (): Promise<EscrowRules> => {
    const a = escrowAddress();
    if (!a) return { v2: false, deliveryTimeout: DEFAULT_RULES.deliveryTimeout, reviewWindow: DEFAULT_RULES.reviewWindow, arbiter: null, live: false };
    const c = getPublicClient();
    let deliveryTimeout: bigint = DEFAULT_RULES.deliveryTimeout;
    let live = false;
    try {
      deliveryTimeout = await c.readContract({ address: a, abi: loopEscrowAbi, functionName: "deliveryTimeout" });
      live = true;
    } catch {
      /* fallback */
    }
    try {
      const [reviewWindow, arbiter] = await Promise.all([
        c.readContract({ address: a, abi: loopEscrowAbi, functionName: "reviewWindow" }),
        c.readContract({ address: a, abi: loopEscrowAbi, functionName: "arbiter" }),
      ]);
      return { v2: true, deliveryTimeout, reviewWindow, arbiter, live };
    } catch {
      return { v2: false, deliveryTimeout, reviewWindow: null, arbiter: null, live };
    }
  })();
  rulesCache.catch(() => (rulesCache = null));
  return rulesCache;
}

function addr() {
  const a = escrowAddress();
  if (!a) throw new Error("NEXT_PUBLIC_LOOP_ESCROW_ADDRESS is not set. Deploy LoopEscrow first.");
  return a;
}

export async function readListing(id: bigint): Promise<ListingView | null> {
  const client = getPublicClient();
  const a = escrowAddress();
  if (!a) return null;
  const row = await client.readContract({
    address: a,
    abi: loopEscrowAbi,
    functionName: "getListing",
    args: [id],
  });
  if (!row.seller || row.seller === "0x0000000000000000000000000000000000000000") return null;
  return {
    id,
    seller: row.seller,
    price: row.price,
    plaintextHash: row.plaintextHash,
    metadataURI: row.metadataURI,
    active: row.active,
  };
}

export async function readOrder(id: bigint): Promise<OrderView | null> {
  const client = getPublicClient();
  const a = escrowAddress();
  if (!a) return null;
  try {
    const row = await client.readContract({ address: a, abi: loopEscrowAbi, functionName: "getOrder", args: [id] });
    if (row.status === 0) return null;
    return {
      id,
      listingId: row.listingId,
      buyer: row.buyer,
      seller: row.seller,
      price: row.price,
      status: row.status,
      ciphertextPointer: row.ciphertextPointer,
      envelopeHash: row.envelopeHash,
      paidAt: row.paidAt,
      deliveredAt: row.deliveredAt,
      disputedHash: row.disputedHash,
    };
  } catch (err) {
    // Fall back to the v1 layout if this address is the legacy contract.
    let row;
    try {
      row = await client.readContract({ address: a, abi: legacyGetOrderAbi, functionName: "getOrder", args: [id] });
    } catch {
      throw err;
    }
    if (row.status === 0) return null;
    return { id, ...row, deliveredAt: 0n, disputedHash: ZERO_HASH };
  }
}

export async function readNextListingId(): Promise<bigint> {
  const a = escrowAddress();
  if (!a) return 1n;
  return getPublicClient().readContract({
    address: a,
    abi: loopEscrowAbi,
    functionName: "nextListingId",
  });
}

export async function readNextOrderId(): Promise<bigint> {
  const a = escrowAddress();
  if (!a) return 1n;
  return getPublicClient().readContract({
    address: a,
    abi: loopEscrowAbi,
    functionName: "nextOrderId",
  });
}

export async function fetchListings(maxScan = 50): Promise<ListingView[]> {
  const next = await readNextListingId();
  const out: ListingView[] = [];
  const start = next > BigInt(maxScan) ? next - BigInt(maxScan) : 1n;
  for (let id = start; id < next; id++) {
    const listing = await readListing(id);
    if (listing?.active) out.push(listing);
  }
  return out.reverse();
}

export async function createListingTx(
  client: WalletClient,
  account: Signer,
  args: { priceQor: string; plaintextHash: `0x${string}`; metadataURI: string },
): Promise<Hash> {
  const price = parseEther(args.priceQor);
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "createListing",
    args: [price, args.plaintextHash, args.metadataURI],
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

export async function buyTx(
  client: WalletClient,
  account: Signer,
  listingId: bigint,
  price: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "buy",
    args: [listingId],
    value: price,
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

export async function deliverTx(
  client: WalletClient,
  account: Signer,
  args: { orderId: bigint; pointer: string; envelopeHash: `0x${string}` },
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "deliver",
    args: [args.orderId, args.pointer, args.envelopeHash],
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

export async function confirmTx(
  client: WalletClient,
  account: Signer,
  orderId: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "confirm",
    args: [orderId],
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

export async function refundTx(
  client: WalletClient,
  account: Signer,
  orderId: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "refund",
    args: [orderId],
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

function write(
  client: WalletClient,
  account: Signer,
  functionName: "dispute" | "release" | "resolve",
  args: readonly unknown[],
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName,
    // viem narrows args per function; the wrappers below are the typed surface.
    args: args as never,
    account: signerFor(client, account),
    chain: dianaChain,
  });
}

/** Buyer, inside the review window: record the mismatching SHA3-256 and freeze the order. */
export function disputeTx(client: WalletClient, account: Signer, orderId: bigint, computedHash: `0x${string}`) {
  return write(client, account, "dispute", [orderId, computedHash]);
}

/** Anyone, after deliveredAt + reviewWindow: pay the seller. */
export function releaseTx(client: WalletClient, account: Signer, orderId: bigint) {
  return write(client, account, "release", [orderId]);
}

/** Arbiter only: settle a Disputed order. */
export function resolveTx(client: WalletClient, account: Signer, orderId: bigint, refundBuyer: boolean) {
  return write(client, account, "resolve", [orderId, refundBuyer]);
}

export { formatEther, parseEther };
