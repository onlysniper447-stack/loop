"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  clearIdentity,
  createIdentity,
  hydrate,
  importIdentity,
  loadIdentity,
  saveIdentity,
  type LiveAccount,
  type LoopIdentity,
} from "./identity";
import { connectWallet, type WalletConnection } from "./wallet";
import { makeRecipientCard, toHex } from "./crypto";
import { walletFromPrivateKey, walletFromProvider } from "./escrow";
import type { Account, WalletClient } from "viem";

type Session = {
  ready: boolean;
  account: LiveAccount | null;
  identity: LoopIdentity | null;
  wallet: WalletConnection | null;
  evmClient: WalletClient | null;
  evmAccount: Account | `0x${string}` | null;
  mode: "local" | "qorex" | "none";
  status: string;
  createLocal: (label?: string) => void;
  importLocal: (mnemonic: string, label?: string) => void;
  publishCard: () => Promise<void>;
  connectQorex: () => Promise<void>;
  disconnect: () => void;
  /** Drop the QoreX wallet and transact with the Loop key in this browser (creates one if missing). */
  switchToLoopKey: () => void;
  /** EVM address that actually signs escrow transactions in the current mode. */
  evmAddress: `0x${string}` | null;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [identity, setIdentity] = useState<LoopIdentity | null>(null);
  const [account, setAccount] = useState<LiveAccount | null>(null);
  const [wallet, setWallet] = useState<WalletConnection | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const id = loadIdentity();
    if (id) {
      setIdentity(id);
      const live = hydrate(id);
      try {
        live.card = makeRecipientCard({
          address: live.address.bech32,
          sealKeys: live.sealKeys,
          classicalKey: live.classical,
          pqKey: live.pq,
        });
      } catch {
        /* card optional until keys ready */
      }
      setAccount(live);
    }
    setReady(true);
  }, []);

  const createLocal = useCallback((label = "Seller") => {
    const id = createIdentity(label);
    saveIdentity(id);
    const live = hydrate(id);
    live.card = makeRecipientCard({
      address: live.address.bech32,
      sealKeys: live.sealKeys,
      classicalKey: live.classical,
      pqKey: live.pq,
    });
    setIdentity(id);
    setAccount(live);
    setStatus(`Local identity created: ${live.address.hex}`);
  }, []);

  const importLocal = useCallback((mnemonic: string, label = "Imported") => {
    const id = importIdentity(mnemonic, label);
    const live = hydrate(id);
    live.card = makeRecipientCard({
      address: live.address.bech32,
      sealKeys: live.sealKeys,
      classicalKey: live.classical,
      pqKey: live.pq,
    });
    setIdentity(id);
    setAccount(live);
    setStatus(`Imported ${live.address.hex}`);
  }, []);

  const publishCard = useCallback(async () => {
    if (!account?.card) throw new Error("No account/card");
    const sealPublic = {
      mlkemPublicKey: toHex(account.sealKeys.mlkemPublicKey),
      x25519PublicKey: toHex(account.sealKeys.x25519PublicKey),
    };
    const res = await fetch("/api/cards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        address: account.address.hex,
        bech32: account.address.bech32,
        card: account.card,
        sealPublic,
        // ML-DSA-87 public key, so buyers can check this seller's delivery signatures.
        pqPublicKey: toHex(account.pq.publicKey),
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    setStatus("Recipient card published to Loop directory");
  }, [account]);

  const connectQorex = useCallback(async () => {
    setStatus("Connecting QoreX…");
    const conn = await connectWallet();
    setWallet(conn);
    setStatus(conn.message ?? (conn.evmAddress ? `Connected ${conn.evmAddress}` : "Connected"));
  }, []);

  const switchToLoopKey = useCallback(() => {
    setWallet(null);
    if (!account) {
      const id = createIdentity("Local");
      saveIdentity(id);
      const live = hydrate(id);
      live.card = makeRecipientCard({
        address: live.address.bech32,
        sealKeys: live.sealKeys,
        classicalKey: live.classical,
        pqKey: live.pq,
      });
      setIdentity(id);
      setAccount(live);
      setStatus(`Switched to a Loop demo key: ${live.address.hex}`);
    } else {
      setStatus(`Switched to your Loop demo key: ${account.address.hex}`);
    }
  }, [account]);

  const disconnect = useCallback(() => {
    clearIdentity();
    setIdentity(null);
    setAccount(null);
    setWallet(null);
    setStatus("Disconnected");
  }, []);

  const { evmClient, evmAccount, mode } = useMemo(() => {
    if (wallet?.evm && wallet.evmAddress) {
      return {
        mode: "qorex" as const,
        evmClient: walletFromProvider(wallet.evm, wallet.evmAddress),
        evmAccount: wallet.evmAddress,
      };
    }
    if (account) {
      const pk = toHex(account.classical.privateKey) as `0x${string}`;
      const { account: acc, client } = walletFromPrivateKey(pk);
      return { mode: "local" as const, evmClient: client, evmAccount: acc };
    }
    return { mode: "none" as const, evmClient: null, evmAccount: null };
  }, [wallet, account]);

  const value: Session = {
    ready,
    account,
    identity,
    wallet,
    evmClient,
    evmAccount,
    mode,
    status,
    createLocal,
    importLocal,
    publishCard,
    connectQorex,
    disconnect,
    switchToLoopKey,
    evmAddress:
      typeof evmAccount === "string" ? evmAccount : evmAccount ? (evmAccount as Account).address : null,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession outside provider");
  return ctx;
}
