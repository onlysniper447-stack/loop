"use client";

import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { accountFromMnemonic, type SealKeyPair, type RecipientCard } from "./crypto";
import type { ClassicalKey, PqKeyPair, AccountAddress } from "@qorechain/qoresign";

const STORAGE_KEY = "loop.identity.v1";

export type LoopIdentity = {
  label: string;
  mnemonic: string;
  bech32: string;
  hex: `0x${string}`;
};

export type LiveAccount = {
  label: string;
  mnemonic: string;
  classical: ClassicalKey;
  pq: PqKeyPair;
  address: AccountAddress;
  sealKeys: SealKeyPair;
  card?: RecipientCard;
};

export function createIdentity(label = "Local"): LoopIdentity {
  const mnemonic = generateMnemonic(wordlist, 128);
  const { address } = accountFromMnemonic(mnemonic);
  return {
    label,
    mnemonic,
    bech32: address.bech32,
    hex: address.hex as `0x${string}`,
  };
}

export function hydrate(identity: LoopIdentity): LiveAccount {
  const derived = accountFromMnemonic(identity.mnemonic);
  return {
    label: identity.label,
    mnemonic: identity.mnemonic,
    ...derived,
  };
}

export function loadIdentity(): LoopIdentity | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LoopIdentity;
  } catch {
    return null;
  }
}

export function saveIdentity(id: LoopIdentity) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(id));
}

export function clearIdentity() {
  localStorage.removeItem(STORAGE_KEY);
}

export function importIdentity(mnemonic: string, label = "Imported"): LoopIdentity {
  const cleaned = mnemonic.trim().replace(/\s+/g, " ");
  const { address } = accountFromMnemonic(cleaned);
  const id: LoopIdentity = {
    label,
    mnemonic: cleaned,
    bech32: address.bech32,
    hex: address.hex as `0x${string}`,
  };
  saveIdentity(id);
  return id;
}
