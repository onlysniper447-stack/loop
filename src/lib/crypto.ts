"use client";

import { sha3_256 } from "@noble/hashes/sha3";
import {
  generateSealKeys,
  deriveSealKeys,
  recipientOf,
  seal,
  open,
  envelopeToText,
  envelopeFromText,
  isQoreSealError,
  type SealKeyPair,
  signRecipientCard,
  recipientCardFields,
  assembleRecipientCard,
  type RecipientCard,
} from "@qorechain/qoreseal";
import {
  signMessage,
  verifyMessage,
  isQoreSignError,
  parseAddress,
  deriveClassicalKey,
  deriveCanonicalPqKey,
  addressFromPublicKey,
  type MessageSignature,
  type ClassicalKey,
  type PqKeyPair,
} from "@qorechain/qoresign";
import { CHAIN } from "./chain";
import { bytesEqual, fromHex, toHex, utf8, fromUtf8 } from "./bytes";

export type { SealKeyPair, RecipientCard, MessageSignature };

export function hashPlaintext(data: Uint8Array): `0x${string}` {
  return toHex(sha3_256(data));
}

export function makeSealKeysFromMnemonic(mnemonic: string, index = 0): SealKeyPair {
  return deriveSealKeys({ mnemonic, index });
}

export function freshSealKeys(): SealKeyPair {
  return generateSealKeys();
}

export function accountFromMnemonic(mnemonic: string) {
  const classical = deriveClassicalKey({ mnemonic, type: "eth_secp256k1" });
  const address = addressFromPublicKey(classical.publicKey, "eth_secp256k1");
  const pq = deriveCanonicalPqKey({ mnemonic, address: address.bech32 });
  const sealKeys = deriveSealKeys({ mnemonic, index: 0 });
  return { classical, pq, address, sealKeys };
}

/** Associated data binds envelope to one order + buyer (PRD §9). */
export function orderAad(orderId: bigint | number | string, buyerAddress: string): Uint8Array {
  return utf8(`loop|order:${orderId}|buyer:${buyerAddress.toLowerCase()}`);
}

export function sealForBuyer(args: {
  plaintext: Uint8Array;
  buyerKeys: Pick<SealKeyPair, "mlkemPublicKey" | "x25519PublicKey">;
  orderId: bigint | number | string;
  buyerAddress: string;
}): { envelope: Uint8Array; envelopeText: string; envelopeHash: `0x${string}` } {
  const aad = orderAad(args.orderId, args.buyerAddress);
  const envelope = seal({
    chainId: CHAIN.cosmosId,
    purpose: CHAIN.purpose,
    recipients: [recipientOf(args.buyerKeys)],
    plaintext: args.plaintext,
    aad,
    mode: "hybrid",
  });
  return {
    envelope,
    envelopeText: envelopeToText(envelope),
    envelopeHash: toHex(sha3_256(envelope)),
  };
}

export function openAsBuyer(args: {
  envelope: Uint8Array | string;
  keys: SealKeyPair;
  orderId: bigint | number | string;
  buyerAddress: string;
}): Uint8Array {
  const envelope = typeof args.envelope === "string" ? envelopeFromText(args.envelope) : args.envelope;
  return open({
    chainId: CHAIN.cosmosId,
    purpose: CHAIN.purpose,
    envelope,
    keys: args.keys,
    aad: orderAad(args.orderId, args.buyerAddress),
  });
}

/** F11: outsider cannot open. */
export function outsiderCannotOpen(args: {
  envelope: Uint8Array | string;
  orderId: bigint | number | string;
  buyerAddress: string;
}): { blocked: boolean; code?: string } {
  const outsider = generateSealKeys();
  try {
    openAsBuyer({ ...args, keys: outsider });
    return { blocked: false };
  } catch (err) {
    const code = isQoreSealError(err) ? err.code : "ERROR";
    return { blocked: true, code };
  }
}

export function signEnvelope(args: {
  envelopeHash: `0x${string}`;
  orderId: bigint | number | string;
  signerBech32: string;
  classicalKey: ClassicalKey;
  pqKey: Pick<PqKeyPair, "secretKey">;
}): MessageSignature {
  const data = utf8(`loop-envelope|order:${args.orderId}|hash:${args.envelopeHash}`);
  return signMessage({
    chainId: CHAIN.cosmosId,
    signer: args.signerBech32,
    data,
    classicalKey: args.classicalKey,
    pqKey: args.pqKey,
  });
}

export type EnvelopeSigStatus =
  /** Classical + ML-DSA-87 layers both verify. */
  | "valid"
  /** Classical layer verifies, but no seller ML-DSA-87 public key was available to check the PQ layer. */
  | "unverified"
  /** A layer fails, or the key is not the seller's. */
  | "invalid";

/**
 * Verify a delivery signature. Unlike a bare boolean, this distinguishes
 * "we could not check the PQ layer" (no seller key) from "the signature is wrong".
 */
export function verifyEnvelopeSig(args: {
  envelopeHash: `0x${string}`;
  orderId: bigint | number | string;
  signerBech32: string;
  signature: MessageSignature;
  pqPublicKey?: Uint8Array;
  /** On-chain seller (0x…). The signer must be this account, not just any valid signer. */
  expectedSigner?: string;
}): EnvelopeSigStatus {
  try {
    if (args.expectedSigner && parseAddress(args.signerBech32).hex.toLowerCase() !== args.expectedSigner.toLowerCase()) {
      return "invalid";
    }
    verifyMessage({
      chainId: CHAIN.cosmosId,
      signer: args.signerBech32,
      data: utf8(`loop-envelope|order:${args.orderId}|hash:${args.envelopeHash}`),
      signature: args.signature,
      pqPublicKey: args.pqPublicKey,
      requirePq: true,
    });
    return "valid";
  } catch (err) {
    // verifyMessage checks the classical layer first, so KEY_NOT_REGISTERED means
    // the classical signature already verified and only the PQ key is missing.
    if (!args.pqPublicKey && isQoreSignError(err, "KEY_NOT_REGISTERED")) return "unverified";
    return "invalid";
  }
}

/** Short, human-checkable fingerprint of an ML-DSA-87 public key (SHA3-256, first 8 bytes). */
export function pqFingerprint(pk: Uint8Array): string {
  const h = toHex(sha3_256(pk)).slice(2, 18);
  return h.match(/.{4}/g)!.join(":");
}

export function makeRecipientCard(args: {
  address: string;
  sealKeys: SealKeyPair;
  classicalKey: ClassicalKey;
  pqKey: Pick<PqKeyPair, "secretKey">;
}): RecipientCard {
  return signRecipientCard({
    chainId: CHAIN.cosmosId,
    address: args.address,
    keys: args.sealKeys,
    classicalKey: args.classicalKey,
    pqKey: args.pqKey,
  });
}

export function cardFieldsForWallet(address: string, sealKeys: SealKeyPair) {
  return recipientCardFields({
    chainId: CHAIN.cosmosId,
    address,
    keys: sealKeys,
  });
}

export { assembleRecipientCard, recipientOf, envelopeToText, envelopeFromText, fromHex, toHex, fromUtf8, utf8, bytesEqual, generateSealKeys };


export async function sealToBuyerAddress(args: {
  plaintext: Uint8Array;
  buyerAddress: string;
  orderId: bigint | number | string;
  card?: RecipientCard;
}): Promise<{ envelope: Uint8Array; envelopeText: string; envelopeHash: `0x${string}` } | null> {
  try {
    const { sealToAddresses } = await import("@qorechain/qoreseal/network");
    const aad = orderAad(args.orderId, args.buyerAddress);
    const envelope = await sealToAddresses({
      rest: CHAIN.rest,
      chainId: CHAIN.cosmosId,
      purpose: CHAIN.purpose,
      recipients: [{ address: args.buyerAddress, card: args.card }],
      plaintext: args.plaintext,
      aad,
      mode: "hybrid",
    });
    return {
      envelope,
      envelopeText: envelopeToText(envelope),
      envelopeHash: toHex(sha3_256(envelope)),
    };
  } catch {
    return null; // fall back to offline seal with published directory keys
  }
}
