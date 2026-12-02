export const CHAIN = {
  cosmosId: "qorechain-diana",
  evmId: 9800,
  evmIdHex: "0x2648",
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rest: process.env.NEXT_PUBLIC_QORE_REST ?? "https://api-testnet.qore.host",
  rpc: process.env.NEXT_PUBLIC_QORE_RPC ?? "https://rpc-testnet.qore.host",
  evmRpc: process.env.NEXT_PUBLIC_QORE_EVM_RPC ?? "https://evm-testnet.qore.host",
  explorer: process.env.NEXT_PUBLIC_QORE_EXPLORER ?? "https://explore.qore.network",
  faucet: process.env.NEXT_PUBLIC_QORE_FAUCET ?? "https://dashboard.qorechain.io/faucet",
  purpose: "loop-marketplace",
} as const;

export function escrowAddress(): `0x${string}` | null {
  const a = process.env.NEXT_PUBLIC_LOOP_ESCROW_ADDRESS;
  if (!a || !/^0x[a-fA-F0-9]{40}$/.test(a)) return null;
  return a as `0x${string}`;
}

export function explorerTx(hash: string) {
  return `${CHAIN.explorer}/tx/${hash}`;
}

export function explorerAddress(addr: string) {
  return `${CHAIN.explorer}/address/${addr}`;
}
