import { isValidCardanoTxHash } from "@/lib/cardano";
import { isValidSha256Hex, normalizeSha256Hex } from "@/lib/hash";
import {
  CARDANOSCAN_PREPROD_BASE_URL,
  type OnChainTxVerification,
} from "@/types/cardano";
import type { ExportProof } from "@/types/export-proof";

export const CONFIRMATION_POLL_INTERVAL_MS = 8_000;
export const CONFIRMATION_MAX_ATTEMPTS = 12;

/**
 * 2.00 tADA covers the 1.50 tADA self-transfer UTxO plus ~0.17–0.20 tADA network fee
 * with a small buffer so exporters get proactive faucet help before signing fails.
 */
export const MIN_RECOMMENDED_PREPROD_LOVELACE = BigInt(2_000_000);

const MAX_STATUS_MESSAGE_LENGTH = 280;

export type TxPollOutcome =
  | {
      kind: "confirmed";
      verification: OnChainTxVerification;
    }
  | {
      kind: "hash_mismatch";
      verification: OnChainTxVerification;
      message: string;
    }
  | {
      kind: "pending";
      verification: OnChainTxVerification | null;
      message: string;
    }
  | {
      kind: "fatal";
      code: string;
      message: string;
    };

export type PollPhase =
  | "polling"
  | "confirmed"
  | "hash_mismatch"
  | "max_retries"
  | "unavailable";

export interface PollTransition {
  nextPhase: PollPhase;
  shouldScheduleRetry: boolean;
  shouldSyncDb: boolean;
  message: string;
}

function sanitizeStatusMessage(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= MAX_STATUS_MESSAGE_LENGTH) {
    return cleaned;
  }
  return `${cleaned.slice(0, MAX_STATUS_MESSAGE_LENGTH - 1)}…`;
}

/**
 * Single shared predicate for whether an `ExportProof` already holds confirmed on-chain
 * Cardano Preprod block height and slot metadata.
 */
export function isProofConfirmedOnChain(
  proof: Pick<ExportProof, "cardanoBlockHeight" | "cardanoSlot">
): boolean {
  return proof.cardanoBlockHeight !== null && proof.cardanoSlot !== null;
}

/**
 * Builds the `GET /api/cardano/tx/[txHash]?expectedHash=...` URL safely.
 * Fails closed if a non-empty `expectedHash` is not a valid 64-character SHA-256 hex digest.
 */
export function buildTxConfirmationUrl(
  txHash: string,
  expectedHash?: string | null
): string {
  const normalizedTxHash = txHash.trim().toLowerCase();
  if (!isValidCardanoTxHash(normalizedTxHash)) {
    throw new Error("Invalid Cardano transaction hash.");
  }

  const basePath = `/api/cardano/tx/${encodeURIComponent(normalizedTxHash)}`;
  if (expectedHash === undefined || expectedHash === null) {
    return basePath;
  }

  const trimmedExpected = expectedHash.trim();
  if (trimmedExpected.length === 0) {
    return basePath;
  }

  if (!isValidSha256Hex(trimmedExpected)) {
    throw new Error("Invalid expected SHA-256 hash.");
  }

  const params = new URLSearchParams({
    expectedHash: normalizeSha256Hex(trimmedExpected),
  });
  return `${basePath}?${params.toString()}`;
}

/**
 * Checks whether a connected Preprod wallet's lovelace balance is below the
 * recommended minimum (2.00 tADA) needed to submit a metadata anchor cleanly.
 */
export function isLowPreprodBalance(
  lovelaceBalance: string | null | undefined
): boolean {
  if (!lovelaceBalance || !/^\d+$/.test(lovelaceBalance.trim())) {
    return false;
  }
  return BigInt(lovelaceBalance.trim()) < MIN_RECOMMENDED_PREPROD_LOVELACE;
}

/**
 * Normalizes a date string to canonical `...Z` ISO-8601 UTC format compatible with Zod `datetime()`.
 */
export function normalizeIsoUtc(
  iso: string | null | undefined,
  fallbackIso?: string
): string {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  if (fallbackIso) {
    const fallbackParsed = new Date(fallbackIso);
    if (!Number.isNaN(fallbackParsed.getTime())) {
      return fallbackParsed.toISOString();
    }
  }
  return new Date().toISOString();
}

/**
 * Formats an ISO-8601 UTC timestamp for display in confirmation cards.
 * Returns `"—"` for missing or unparseable timestamps.
 */
export function formatConfirmationUtc(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }
  return `${parsed.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullOrNonNegativeInt(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= 0)
  );
}

function isValidOnChainTxVerification(
  value: unknown,
  expectedTxHash: string
): value is OnChainTxVerification {
  if (!isRecord(value)) {
    return false;
  }

  if (
    typeof value.txHash !== "string" ||
    value.txHash.trim().toLowerCase() !== expectedTxHash
  ) {
    return false;
  }

  if (value.network !== "preprod") {
    return false;
  }

  if (
    typeof value.foundOnChain !== "boolean" ||
    typeof value.metadataFound !== "boolean" ||
    typeof value.hashMatchesOnChain !== "boolean"
  ) {
    return false;
  }

  if (
    !isNullOrNonNegativeInt(value.blockHeight) ||
    !isNullOrNonNegativeInt(value.slot)
  ) {
    return false;
  }

  if (value.blockTimeIso !== null && typeof value.blockTimeIso !== "string") {
    return false;
  }

  if (
    value.onChainHash !== null &&
    (typeof value.onChainHash !== "string" ||
      !isValidSha256Hex(value.onChainHash))
  ) {
    return false;
  }

  if (
    value.onChainProofCode !== null &&
    typeof value.onChainProofCode !== "string"
  ) {
    return false;
  }

  if (
    typeof value.explorerUrl !== "string" ||
    !value.explorerUrl.startsWith(`${CARDANOSCAN_PREPROD_BASE_URL}/`)
  ) {
    return false;
  }

  if (value.error !== undefined && typeof value.error !== "string") {
    return false;
  }

  return true;
}

/**
 * Pure state-transition resolver for confirmation polling attempts.
 * Guarantees DB sync ONLY occurs on verified hash-matching confirmations.
 */
export function resolveNextPollAction(
  outcome: TxPollOutcome,
  attemptNumber: number,
  maxAttempts: number,
  metadataLabel = 84720
): PollTransition {
  if (outcome.kind === "confirmed") {
    return {
      nextPhase: "confirmed",
      shouldScheduleRetry: false,
      shouldSyncDb: true,
      message: `Confirmed on Cardano Preprod with verified label ${metadataLabel} fingerprint.`,
    };
  }

  if (outcome.kind === "hash_mismatch") {
    return {
      nextPhase: "hash_mismatch",
      shouldScheduleRetry: false,
      shouldSyncDb: false,
      message: outcome.message,
    };
  }

  if (outcome.kind === "fatal") {
    return {
      nextPhase: "unavailable",
      shouldScheduleRetry: false,
      shouldSyncDb: false,
      message: outcome.message,
    };
  }

  if (attemptNumber >= maxAttempts) {
    return {
      nextPhase: "max_retries",
      shouldScheduleRetry: false,
      shouldSyncDb: false,
      message: outcome.message,
    };
  }

  return {
    nextPhase: "polling",
    shouldScheduleRetry: true,
    shouldSyncDb: false,
    message: outcome.message,
  };
}

const FATAL_ERROR_CODES = new Set([
  "BLOCKFROST_NOT_CONFIGURED",
  "UNSUPPORTED_NETWORK",
  "NOT_IMPLEMENTED",
  "INVALID_TX_HASH",
  "INVALID_EXPECTED_HASH",
]);

/**
 * Queries `GET /api/cardano/tx/[txHash]?expectedHash=...` once and classifies
 * the result into `confirmed`, `hash_mismatch`, `pending` (retryable), or `fatal` (stop auto-polling).
 */
export async function fetchTxConfirmationOnce(params: {
  txHash: string;
  expectedHash?: string | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<TxPollOutcome> {
  const { txHash, expectedHash, signal, fetchImpl = globalThis.fetch } = params;

  const normalizedTxHash = txHash.trim().toLowerCase();
  const normalizedExpectedHash =
    expectedHash && expectedHash.trim().length > 0
      ? expectedHash.trim().toLowerCase()
      : null;

  let url: string;
  try {
    url = buildTxConfirmationUrl(normalizedTxHash, normalizedExpectedHash);
  } catch (error) {
    return {
      kind: "fatal",
      code: "INVALID_REQUEST",
      message:
        error instanceof Error
          ? sanitizeStatusMessage(error.message)
          : "Invalid confirmation request parameters.",
    };
  }

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    });

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errorObj =
        isRecord(parsed) && isRecord(parsed.error) ? parsed.error : null;
      const code =
        typeof errorObj?.code === "string"
          ? errorObj.code
          : `HTTP_${response.status}`;
      const message =
        typeof errorObj?.message === "string" && errorObj.message.trim()
          ? sanitizeStatusMessage(errorObj.message)
          : `Unable to check Cardano Preprod status (HTTP ${response.status}).`;

      // Stop auto-polling on permanent config/validation errors, but retry generic transient 503s
      if (
        response.status === 400 ||
        response.status === 501 ||
        FATAL_ERROR_CODES.has(code)
      ) {
        return { kind: "fatal", code, message };
      }

      return { kind: "pending", verification: null, message };
    }

    if (!isRecord(parsed) || parsed.ok !== true || !isRecord(parsed.data)) {
      return {
        kind: "pending",
        verification: null,
        message: "Received unexpected verification response. Retrying shortly...",
      };
    }

    // Fail closed immediately on non-Preprod network responses
    if (
      typeof parsed.data.network === "string" &&
      parsed.data.network !== "preprod"
    ) {
      return {
        kind: "fatal",
        code: "UNSUPPORTED_NETWORK",
        message: "Rejected non-Preprod blockchain response. Only Cardano Preprod is supported.",
      };
    }

    if (!isValidOnChainTxVerification(parsed.data, normalizedTxHash)) {
      return {
        kind: "pending",
        verification: null,
        message: "Received malformed verification payload. Retrying shortly...",
      };
    }

    const verification = parsed.data;

    if (verification.foundOnChain && verification.metadataFound) {
      const verifiedHashMatch =
        verification.hashMatchesOnChain === true &&
        verification.onChainHash !== null &&
        (normalizedExpectedHash === null ||
          normalizeSha256Hex(verification.onChainHash) === normalizedExpectedHash);

      if (!verifiedHashMatch) {
        return {
          kind: "hash_mismatch",
          verification,
          message: verification.error
            ? sanitizeStatusMessage(verification.error)
            : "Confirmed on Cardano Preprod, but on-chain label 84720 hash does not match this proof's SHA-256 fingerprint.",
        };
      }

      return { kind: "confirmed", verification };
    }

    // Confirmed on-chain, but label 84720 metadata is definitively absent or malformed
    if (
      verification.foundOnChain &&
      !verification.metadataFound &&
      typeof verification.error === "string" &&
      (verification.error.includes("was not found") ||
        verification.error.includes("format is invalid"))
    ) {
      return {
        kind: "fatal",
        code: "METADATA_MISSING",
        message: sanitizeStatusMessage(verification.error),
      };
    }

    return {
      kind: "pending",
      verification,
      message: verification.error
        ? sanitizeStatusMessage(verification.error)
        : "Transaction is propagating in the Cardano Preprod mempool...",
    };
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      throw error;
    }

    if (error instanceof Error && error.name === "TimeoutError") {
      return {
        kind: "pending",
        verification: null,
        message:
          "Timed out checking Cardano Preprod confirmation. Retrying shortly...",
      };
    }

    return {
      kind: "pending",
      verification: null,
      message:
        "Temporary network error checking Cardano Preprod confirmation. Retrying...",
    };
  }
}
