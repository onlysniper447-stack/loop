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
};

export const OrderStatusLabel = ["None", "Paid", "Delivered", "Complete", "Refunded"] as const;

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
  const row = await client.readContract({
    address: a,
    abi: loopEscrowAbi,
    functionName: "getOrder",
    args: [id],
  });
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
  };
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
  account: `0x${string}`,
  args: { priceQor: string; plaintextHash: `0x${string}`; metadataURI: string },
): Promise<Hash> {
  const price = parseEther(args.priceQor);
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "createListing",
    args: [price, args.plaintextHash, args.metadataURI],
    account,
    chain: dianaChain,
  });
}

export async function buyTx(
  client: WalletClient,
  account: `0x${string}`,
  listingId: bigint,
  price: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "buy",
    args: [listingId],
    value: price,
    account,
    chain: dianaChain,
  });
}

export async function deliverTx(
  client: WalletClient,
  account: `0x${string}`,
  args: { orderId: bigint; pointer: string; envelopeHash: `0x${string}` },
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "deliver",
    args: [args.orderId, args.pointer, args.envelopeHash],
    account,
    chain: dianaChain,
  });
}

export async function confirmTx(
  client: WalletClient,
  account: `0x${string}`,
  orderId: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "confirm",
    args: [orderId],
    account,
    chain: dianaChain,
  });
}

export async function refundTx(
  client: WalletClient,
  account: `0x${string}`,
  orderId: bigint,
): Promise<Hash> {
  return client.writeContract({
    address: addr(),
    abi: loopEscrowAbi,
    functionName: "refund",
    args: [orderId],
    account,
    chain: dianaChain,
  });
}

export { formatEther, parseEther };
