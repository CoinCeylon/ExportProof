import {
  CARDANO_NETWORK,
  CARDANOSCAN_PREPROD_BASE_URL,
  EXPORTPROOF_METADATA_LABEL,
  type CardanoProofMetadata,
} from "@/types/cardano";
import type { DocumentType } from "@/types/export-proof";
import { isValidSha256Hex, normalizeSha256Hex } from "./hash";

const CARDANO_TX_HASH_REGEX = /^[a-f0-9]{64}$/i;
const MAX_CARDANO_METADATA_BYTES = 64;

/**
 * Truncates a string so its UTF-8 byte length never exceeds Cardano's 64-byte metadata string limit.
 */
export function truncateCardanoMetadataString(
  value: string,
  maxBytes = MAX_CARDANO_METADATA_BYTES
): string {
  const encoder = new TextEncoder();
  const trimmed = value.trim();
  if (encoder.encode(trimmed).length <= maxBytes) {
    return trimmed;
  }

  let result = "";
  for (const char of trimmed) {
    const candidate = result + char;
    if (encoder.encode(candidate).length > maxBytes) {
      break;
    }
    result = candidate;
  }
  return result;
}

/**
 * Builds the canonical ExportProof metadata payload for Cardano transaction metadata label 84720.
 * Never include confidential export document contents or sensitive buyer pricing here.
 */
export function buildCardanoProofMetadata(params: {
  proofCode: string;
  sha256Hash: string;
  documentType: DocumentType;
  documentReference: string;
  issuedAtIso?: string;
}): CardanoProofMetadata {
  const normalizedHash = normalizeSha256Hex(params.sha256Hash);
  if (!isValidSha256Hex(normalizedHash)) {
    throw new Error("Invalid SHA-256 hash: must be a 64-character hex string.");
  }

  return {
    app: "ExportProof",
    ver: "1.0",
    code: truncateCardanoMetadataString(params.proofCode.toUpperCase()),
    hash: normalizedHash,
    type: params.documentType,
    ref: truncateCardanoMetadataString(params.documentReference),
    ts: truncateCardanoMetadataString(
      params.issuedAtIso ?? new Date().toISOString()
    ),
  };
}

export function isValidCardanoTxHash(txHash: string): boolean {
  return CARDANO_TX_HASH_REGEX.test(txHash.trim());
}

export function getCardanoscanTxUrl(txHash: string): string {
  return `${CARDANOSCAN_PREPROD_BASE_URL}/transaction/${txHash.trim().toLowerCase()}`;
}

export function isPreprodNetworkId(networkId: number | null | undefined): boolean {
  // CIP-30 network IDs: 0 = Testnet (Preprod/Preview), 1 = Mainnet
  return networkId === 0;
}

export function isBlockfrostConfigured(): boolean {
  return Boolean(process.env.BLOCKFROST_PROJECT_ID);
}

export function getBlockfrostPreprodBaseUrl(): string {
  return "https://cardano-preprod.blockfrost.io/api/v0";
}

export { CARDANO_NETWORK, EXPORTPROOF_METADATA_LABEL };
