import type { DocumentType } from "./export-proof";

export const CARDANO_NETWORK = "preprod" as const;
export const EXPORTPROOF_METADATA_LABEL = 84720 as const;
export const CARDANOSCAN_PREPROD_BASE_URL = "https://preprod.cardanoscan.io";

/**
 * Strictly bounded Cardano transaction metadata payload (each string <= 64 UTF-8 bytes)
 * stored under transaction metadata label 84720.
 */
export interface CardanoProofMetadata {
  app: "ExportProof";
  ver: "1.0";
  code: string;
  hash: string;
  type: DocumentType;
  ref: string;
  ts: string;
}

export interface OnChainTxVerification {
  txHash: string;
  network: typeof CARDANO_NETWORK;
  foundOnChain: boolean;
  metadataFound: boolean;
  hashMatchesOnChain: boolean;
  onChainHash: string | null;
  onChainProofCode: string | null;
  blockHeight: number | null;
  slot: number | null;
  blockTimeIso: string | null;
  explorerUrl: string;
  error?: string;
}

export interface WalletConnectionState {
  connected: boolean;
  walletName: string | null;
  networkId: number | null; // 0 = testnet/preprod, 1 = mainnet (must be rejected)
  address: string | null;
  lovelaceBalance: string | null;
}
