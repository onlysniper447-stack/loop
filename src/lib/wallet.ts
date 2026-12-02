"use client";

import { CHAIN } from "./chain";

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

type QorexNative = {
  enable: (chainId: string) => Promise<void>;
  getKey: (chainId: string) => Promise<{
    bech32Address: string;
    ethAddress?: string;
    pubKey?: Uint8Array;
    algo?: string;
  }>;
  signArbitrary?: (
    chainId: string,
    signer: string,
    data: string | Uint8Array,
  ) => Promise<unknown>;
  signAndBroadcast?: (chainId: string, msgs: unknown[], fees?: unknown) => Promise<unknown>;
  capabilities?: string[];
};

declare global {
  interface Window {
    qorex?: {
      native?: QorexNative;
      evm?: Eip1193Provider;
    };
    ethereum?: Eip1193Provider;
  }
}

export type WalletConnection = {
  source: "qorex" | "eip1193" | "none";
  evm?: Eip1193Provider;
  native?: QorexNative;
  evmAddress?: `0x${string}`;
  bech32?: string;
  message?: string;
};

function discoverQorexEvm(): Eip1193Provider | undefined {
  if (typeof window === "undefined") return undefined;
  if (window.qorex?.evm) return window.qorex.evm;
  return undefined;
}

/** Prefer QoreX (EIP-6963 / window.qorex). Never invent a connection. */
export async function connectWallet(): Promise<WalletConnection> {
  if (typeof window === "undefined") {
    return { source: "none", message: "Wallet connect only runs in the browser." };
  }

  const native = window.qorex?.native;
  let evm = discoverQorexEvm();

  // EIP-6963 discovery for QoreX rdns
  if (!evm) {
    evm = await new Promise<Eip1193Provider | undefined>((resolve) => {
      const wallets = new Map<string, Eip1193Provider>();
      const onAnnounce = (event: Event) => {
        const detail = (event as CustomEvent).detail as {
          info?: { rdns?: string };
          provider?: Eip1193Provider;
        };
        if (detail?.info?.rdns && detail.provider) {
          wallets.set(detail.info.rdns, detail.provider);
        }
      };
      window.addEventListener("eip6963:announceProvider", onAnnounce);
      window.dispatchEvent(new Event("eip6963:requestProvider"));
      setTimeout(() => {
        window.removeEventListener("eip6963:announceProvider", onAnnounce);
        resolve(wallets.get("network.qore.qorex"));
      }, 400);
    });
  }

  if (!evm && !native) {
    return {
      source: "none",
      message:
        "QoreX not detected. Install the QoreX extension (or open this app in the QoreX dApp browser) and switch to testnet qorechain-diana. You can still use Local Demo Mode below.",
    };
  }

  let bech32: string | undefined;
  if (native) {
    try {
      await native.enable(CHAIN.cosmosId);
      const key = await native.getKey(CHAIN.cosmosId);
      bech32 = key.bech32Address;
    } catch (err) {
      return {
        source: "none",
        native,
        evm,
        message: `QoreX native connect refused: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  let evmAddress: `0x${string}` | undefined;
  if (evm) {
    try {
      const accounts = (await evm.request({ method: "eth_requestAccounts" })) as string[];
      if (!accounts?.[0]) {
        return {
          source: "qorex",
          evm,
          native,
          bech32,
          message: "No EVM account returned. Approve the connection in QoreX.",
        };
      }
      evmAddress = accounts[0] as `0x${string}`;
      // best-effort switch to diana
      try {
        await evm.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: CHAIN.evmIdHex }],
        });
      } catch {
        // QoreX may already be on diana or reject add; surface later on tx
      }
    } catch (err) {
      return {
        source: "qorex",
        evm,
        native,
        bech32,
        message: `EVM connect refused: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    source: evm ? "qorex" : "none",
    evm,
    native,
    evmAddress,
    bech32,
  };
}
