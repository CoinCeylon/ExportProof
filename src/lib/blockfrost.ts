import {
  CARDANO_NETWORK,
  EXPORTPROOF_METADATA_LABEL,
  type OnChainTxVerification,
} from "@/types/cardano";
import {
  getBlockfrostPreprodBaseUrl,
  getCardanoscanTxUrl,
  isBlockfrostConfigured,
  isValidCardanoTxHash,
} from "@/lib/cardano";
import { isValidSha256Hex, normalizeSha256Hex } from "@/lib/hash";

const BLOCKFROST_TIMEOUT_MS = 10_000;
const TARGET_METADATA_LABEL = String(EXPORTPROOF_METADATA_LABEL);

interface BlockfrostTxResponse {
  hash?: unknown;
  block_height?: unknown;
  slot?: unknown;
  block_time?: unknown;
}

interface BlockfrostMetadataEntry {
  label?: unknown;
  json_metadata?: unknown;
}

export interface BlockfrostConfigError {
  code: "UNSUPPORTED_NETWORK" | "BLOCKFROST_NOT_CONFIGURED";
  message: string;
}

export interface VerifyCardanoProofTxOptions {
  /** Optional fetch implementation override for unit tests. */
  fetchImpl?: typeof fetch;
  /** Optional timeout in milliseconds (defaults to 10s). */
  timeoutMs?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAbortOrTimeoutError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

function parseNonNegativeInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

function parseBlockTimeIso(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function createBaseVerification(txHash: string): OnChainTxVerification {
  const normalizedTxHash = txHash.trim().toLowerCase();
  return {
    txHash: normalizedTxHash,
    network: CARDANO_NETWORK,
    foundOnChain: false,
    metadataFound: false,
    hashMatchesOnChain: false,
    onChainHash: null,
    onChainProofCode: null,
    blockHeight: null,
    slot: null,
    blockTimeIso: null,
    explorerUrl: isValidCardanoTxHash(normalizedTxHash)
      ? getCardanoscanTxUrl(normalizedTxHash)
      : "",
  };
}

function mapBlockfrostHttpError(status: number): string {
  if (status === 404) {
    return "Transaction not found on Cardano Preprod yet. It may still be propagating in the mempool or the hash is unknown.";
  }
  if (status === 402 || status === 403) {
    return "Blockfrost Preprod authentication or quota error. Verify the server's Preprod API configuration.";
  }
  if (status === 418 || status === 429) {
    return "Blockfrost Preprod rate limit reached. Please retry in a few seconds.";
  }
  if (status >= 500) {
    return `Blockfrost Preprod service is temporarily unavailable (HTTP ${status}). Please retry shortly.`;
  }
  return `Blockfrost Preprod returned an unexpected response (HTTP ${status}).`;
}

/**
 * Validates server-side Blockfrost Preprod configuration without leaking secret values.
 */
export function getBlockfrostServerConfigError(): BlockfrostConfigError | null {
  const configuredNetwork = process.env.CARDANO_NETWORK?.trim().toLowerCase();
  if (configuredNetwork && configuredNetwork !== CARDANO_NETWORK) {
    return {
      code: "UNSUPPORTED_NETWORK",
      message: `ExportProof only verifies transactions on Cardano ${CARDANO_NETWORK}.`,
    };
  }

  const projectId = process.env.BLOCKFROST_PROJECT_ID?.trim();
  if (!isBlockfrostConfigured() || !projectId) {
    return {
      code: "BLOCKFROST_NOT_CONFIGURED",
      message: "Blockchain verification service is not configured for Cardano Preprod.",
    };
  }

  if (!projectId.toLowerCase().startsWith(CARDANO_NETWORK)) {
    return {
      code: "UNSUPPORTED_NETWORK",
      message: "Cardano Preprod verification requires a Preprod Blockfrost API key.",
    };
  }

  return null;
}

type ExtractedMetadataResult =
  | {
      status: "missing";
      metadataFound: false;
      onChainHash: null;
      onChainProofCode: null;
    }
  | {
      status: "invalid_format";
      metadataFound: false;
      onChainHash: null;
      onChainProofCode: null;
    }
  | {
      status: "found";
      metadataFound: true;
      onChainHash: string | null;
      onChainProofCode: string | null;
    };

function extractProofMetadata(entries: unknown[]): ExtractedMetadataResult {
  const matchingEntry = entries.find((item): item is BlockfrostMetadataEntry => {
    if (!isPlainObject(item)) {
      return false;
    }
    return String(item.label).trim() === TARGET_METADATA_LABEL;
  });

  if (!matchingEntry) {
    return {
      status: "missing",
      metadataFound: false,
      onChainHash: null,
      onChainProofCode: null,
    };
  }

  if (!isPlainObject(matchingEntry.json_metadata)) {
    return {
      status: "invalid_format",
      metadataFound: false,
      onChainHash: null,
      onChainProofCode: null,
    };
  }

  const jsonMeta = matchingEntry.json_metadata;
  const onChainHash =
    typeof jsonMeta.hash === "string" && isValidSha256Hex(jsonMeta.hash)
      ? normalizeSha256Hex(jsonMeta.hash)
      : null;

  const onChainProofCode =
    typeof jsonMeta.code === "string" && jsonMeta.code.trim().length > 0
      ? jsonMeta.code.trim()
      : null;

  return {
    status: "found",
    metadataFound: true,
    onChainHash,
    onChainProofCode,
  };
}

/**
 * Server-only helper that queries the Blockfrost Cardano Preprod API for a transaction
 * and its ExportProof metadata (label 84720), optionally comparing the on-chain SHA-256
 * fingerprint against an expected document hash.
 *
 * Never import this module in client components.
 */
export async function verifyCardanoProofTx(
  txHash: string,
  expectedSha256Hash?: string,
  options: VerifyCardanoProofTxOptions = {}
): Promise<OnChainTxVerification> {
  if (typeof window !== "undefined") {
    throw new Error(
      "verifyCardanoProofTx is server-only and must never be called from browser code."
    );
  }

  const normalizedTxHash = txHash.trim().toLowerCase();
  const base = createBaseVerification(normalizedTxHash);

  if (!isValidCardanoTxHash(normalizedTxHash)) {
    return {
      ...base,
      error: "Invalid Cardano transaction hash: must be a 64-character hexadecimal string.",
    };
  }

  const configError = getBlockfrostServerConfigError();
  if (configError) {
    return {
      ...base,
      error: configError.message,
    };
  }

  const projectId = process.env.BLOCKFROST_PROJECT_ID!.trim();

  const normalizedExpectedHash =
    typeof expectedSha256Hash === "string" && expectedSha256Hash.trim().length > 0
      ? normalizeSha256Hex(expectedSha256Hash)
      : undefined;

  if (normalizedExpectedHash !== undefined && !isValidSha256Hex(normalizedExpectedHash)) {
    return {
      ...base,
      error: "Expected SHA-256 hash must be a valid 64-character hexadecimal digest.",
    };
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? BLOCKFROST_TIMEOUT_MS;
  const baseUrl = getBlockfrostPreprodBaseUrl();
  const headers: HeadersInit = {
    project_id: projectId,
    Accept: "application/json",
  };

  let confirmedBase: OnChainTxVerification;
  try {
    const txResponse = await fetchImpl(`${baseUrl}/txs/${normalizedTxHash}`, {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!txResponse.ok) {
      return {
        ...base,
        error: mapBlockfrostHttpError(txResponse.status),
      };
    }

    let txData: BlockfrostTxResponse;
    try {
      const parsed: unknown = await txResponse.json();
      if (!isPlainObject(parsed)) {
        return {
          ...base,
          error: "Received malformed transaction payload from Blockfrost Preprod.",
        };
      }
      txData = parsed;
    } catch (parseErr) {
      if (isAbortOrTimeoutError(parseErr)) {
        throw parseErr;
      }
      return {
        ...base,
        error: "Unable to parse transaction response from Blockfrost Preprod.",
      };
    }

    confirmedBase = {
      ...base,
      foundOnChain: true,
      blockHeight: parseNonNegativeInt(txData.block_height),
      slot: parseNonNegativeInt(txData.slot),
      blockTimeIso: parseBlockTimeIso(txData.block_time),
    };
  } catch (err) {
    return {
      ...base,
      error: isAbortOrTimeoutError(err)
        ? "Timed out while contacting Blockfrost Preprod API. Please retry shortly."
        : "Unable to reach Blockfrost Preprod API. Please check network connectivity and retry.",
    };
  }

  try {
    const metadataResponse = await fetchImpl(
      `${baseUrl}/txs/${normalizedTxHash}/metadata`,
      {
        method: "GET",
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      }
    );

    if (metadataResponse.status === 404) {
      return {
        ...confirmedBase,
        error: `Transaction is confirmed on Cardano Preprod, but ExportProof metadata label ${TARGET_METADATA_LABEL} was not found.`,
      };
    }

    if (!metadataResponse.ok) {
      return {
        ...confirmedBase,
        error: mapBlockfrostHttpError(metadataResponse.status),
      };
    }

    let rawMetadata: unknown;
    try {
      rawMetadata = await metadataResponse.json();
    } catch (parseErr) {
      if (isAbortOrTimeoutError(parseErr)) {
        throw parseErr;
      }
      return {
        ...confirmedBase,
        error: "Unable to parse transaction metadata response from Blockfrost Preprod.",
      };
    }

    if (!Array.isArray(rawMetadata)) {
      return {
        ...confirmedBase,
        error: "Received malformed transaction metadata payload from Blockfrost Preprod.",
      };
    }

    const extracted = extractProofMetadata(rawMetadata);

    if (extracted.status === "missing") {
      return {
        ...confirmedBase,
        error: `Transaction is confirmed on Cardano Preprod, but ExportProof metadata label ${TARGET_METADATA_LABEL} was not found.`,
      };
    }

    if (extracted.status === "invalid_format") {
      return {
        ...confirmedBase,
        error: `Transaction contains metadata label ${TARGET_METADATA_LABEL}, but its format is invalid.`,
      };
    }

    if (!extracted.onChainHash) {
      return {
        ...confirmedBase,
        metadataFound: true,
        onChainHash: null,
        onChainProofCode: extracted.onChainProofCode,
        hashMatchesOnChain: false,
        error: `Transaction contains metadata label ${TARGET_METADATA_LABEL}, but no valid 64-character SHA-256 hash was found.`,
      };
    }

    const hashMatchesOnChain = Boolean(
      normalizedExpectedHash && extracted.onChainHash === normalizedExpectedHash
    );

    return {
      ...confirmedBase,
      metadataFound: true,
      onChainHash: extracted.onChainHash,
      onChainProofCode: extracted.onChainProofCode,
      hashMatchesOnChain,
    };
  } catch (err) {
    return {
      ...confirmedBase,
      error: isAbortOrTimeoutError(err)
        ? "Timed out while fetching transaction metadata from Blockfrost Preprod API. Please retry shortly."
        : "Unable to reach Blockfrost Preprod API for transaction metadata. Please retry shortly.",
    };
  }
}
