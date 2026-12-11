import { randomBytes } from "node:crypto";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { EXPORTPROOF_METADATA_LABEL, isValidCardanoTxHash } from "@/lib/cardano";
import { isValidSha256Hex, normalizeSha256Hex } from "@/lib/hash";
import { getSupabaseServerClient, SupabaseConfigError } from "@/lib/supabase";
import { proofCodeSchema } from "@/lib/validation";
import type { ListProofsResponse } from "@/types/api";
import {
  DOCUMENT_TYPES,
  PROOF_STATUSES,
  VERIFICATION_RESULTS,
  type CreateProofInput,
  type DocumentType,
  type ExportProof,
  type ProofStatus,
  type UpdateProofAnchorInput,
  type VerificationEvent,
  type VerificationResult,
} from "@/types/export-proof";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROOF_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const PROOF_CODE_SUFFIX_LENGTH = 4;
const MAX_CODE_GENERATION_RETRIES = 5;
const MAX_SEARCH_QUERY_LENGTH = 120;
const DEFAULT_VERIFICATION_EVENTS_LIMIT = 10;
const MAX_VERIFICATION_EVENTS_LIMIT = 50;

export type ProofRepoErrorCode =
  | "SUPABASE_UNCONFIGURED"
  | "CONFLICT"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "DATABASE_ERROR";

export class ProofRepoError extends Error {
  readonly code: ProofRepoErrorCode;
  readonly statusCode: number;

  constructor(code: ProofRepoErrorCode, message: string, statusCode: number) {
    super(message);
    this.name = "ProofRepoError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ExportProofRow {
  id: string;
  proof_code: string;
  exporter_id: string | null;
  exporter_name: string;
  buyer_name: string;
  buyer_country: string;
  document_type: string;
  document_reference: string;
  shipment_reference: string | null;
  file_name: string;
  file_size_bytes: number | string;
  file_mime_type: string;
  sha256_hash: string;
  status: string;
  cardano_network: string;
  cardano_tx_hash: string | null;
  cardano_block_height: number | string | null;
  cardano_slot: number | string | null;
  metadata_label: number | string;
  anchored_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface VerificationEventRow {
  id: string;
  proof_id: string;
  submitted_hash: string | null;
  result: string;
  on_chain_checked: boolean;
  on_chain_match: boolean | null;
  verifier_note: string | null;
  verified_at: string;
}

export interface ListProofsFilters {
  status?: ProofStatus;
  q?: string;
  hash?: string;
}

export interface LogVerificationEventInput {
  proofId: string;
  submittedHash?: string | null;
  result: VerificationResult;
  onChainChecked?: boolean;
  onChainMatch?: boolean | null;
  verifierNote?: string | null;
}

export interface ProofRepoOptions {
  client?: SupabaseClient;
}

function resolveClient(options?: ProofRepoOptions): SupabaseClient {
  if (options?.client) {
    return options.client;
  }

  try {
    return getSupabaseServerClient();
  } catch (error) {
    if (error instanceof SupabaseConfigError) {
      throw new ProofRepoError("SUPABASE_UNCONFIGURED", error.message, 503);
    }
    throw error;
  }
}

function toRequiredNumber(value: number | string, fieldName: string): number {
  if (typeof value === "string" && value.trim() === "") {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Invalid numeric value received for ${fieldName}.`,
      500
    );
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Invalid numeric value received for ${fieldName}.`,
      500
    );
  }
  return parsed;
}

function toNullableNumber(
  value: number | string | null | undefined,
  fieldName: string
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return toRequiredNumber(value, fieldName);
}

function isDocumentType(value: string): value is DocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value);
}

function isProofStatus(value: string): value is ProofStatus {
  return (PROOF_STATUSES as readonly string[]).includes(value);
}

function isVerificationResult(value: string): value is VerificationResult {
  return (VERIFICATION_RESULTS as readonly string[]).includes(value);
}

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

/**
 * Maps a snake_case `export_proofs` PostgreSQL row into the shared camelCase `ExportProof` contract.
 */
export function mapExportProofRow(row: ExportProofRow): ExportProof {
  if (!isDocumentType(row.document_type)) {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Unsupported document_type stored in database: ${row.document_type}`,
      500
    );
  }

  if (!isProofStatus(row.status)) {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Unsupported status stored in database: ${row.status}`,
      500
    );
  }

  if (row.cardano_network !== "preprod") {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Unsupported cardano_network stored in database: ${row.cardano_network}`,
      500
    );
  }

  return {
    id: row.id,
    proofCode: row.proof_code,
    exporterId: row.exporter_id ?? null,
    exporterName: row.exporter_name,
    buyerName: row.buyer_name,
    buyerCountry: row.buyer_country,
    documentType: row.document_type,
    documentReference: row.document_reference,
    shipmentReference: row.shipment_reference ?? null,
    fileName: row.file_name,
    fileSizeBytes: toRequiredNumber(row.file_size_bytes, "file_size_bytes"),
    fileMimeType: row.file_mime_type,
    sha256Hash: row.sha256_hash.toLowerCase(),
    status: row.status,
    cardanoNetwork: "preprod",
    cardanoTxHash: row.cardano_tx_hash ? row.cardano_tx_hash.toLowerCase() : null,
    cardanoBlockHeight: toNullableNumber(
      row.cardano_block_height,
      "cardano_block_height"
    ),
    cardanoSlot: toNullableNumber(row.cardano_slot, "cardano_slot"),
    metadataLabel: toRequiredNumber(row.metadata_label, "metadata_label"),
    anchoredAt: row.anchored_at ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Maps a snake_case `verification_events` row into the shared camelCase `VerificationEvent` contract.
 */
export function mapVerificationEventRow(
  row: VerificationEventRow
): VerificationEvent {
  if (!isVerificationResult(row.result)) {
    throw new ProofRepoError(
      "DATABASE_ERROR",
      `Unsupported verification result stored in database: ${row.result}`,
      500
    );
  }

  return {
    id: row.id,
    proofId: row.proof_id,
    submittedHash: row.submitted_hash ? row.submitted_hash.toLowerCase() : null,
    result: row.result,
    onChainChecked: Boolean(row.on_chain_checked),
    onChainMatch: row.on_chain_match ?? null,
    verifierNote: row.verifier_note ?? null,
    verifiedAt: row.verified_at,
  };
}

/**
 * Generates a human-friendly unique proof code in `EP-YYYY-XXXX` format using cryptographic randomness.
 */
export function generateProofCode(year = new Date().getUTCFullYear()): string {
  const bytes = randomBytes(PROOF_CODE_SUFFIX_LENGTH);
  let suffix = "";
  for (let i = 0; i < PROOF_CODE_SUFFIX_LENGTH; i += 1) {
    suffix += PROOF_CODE_ALPHABET[bytes[i] % PROOF_CODE_ALPHABET.length];
  }
  return `EP-${year}-${suffix}`;
}

/**
 * Computes dashboard KPI counts from a list of proof statuses.
 */
export function computeProofStats(
  statuses: readonly ProofStatus[]
): ListProofsResponse["stats"] {
  let anchored = 0;
  let draft = 0;
  let revoked = 0;

  for (const status of statuses) {
    if (status === "anchored") {
      anchored += 1;
    } else if (status === "draft") {
      draft += 1;
    } else if (status === "revoked") {
      revoked += 1;
    }
  }

  return {
    total: statuses.length,
    anchored,
    draft,
    revoked,
  };
}

/**
 * Sanitizes user search text so it is safe inside a PostgREST `.or()` `ilike` filter.
 * Strips control characters, PostgREST syntax delimiters, and wildcard characters while
 * preserving filenames, proof codes, references, and hashes.
 */
export function sanitizeSearchQuery(rawQuery: string): string {
  return rawQuery
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .trim()
    .slice(0, MAX_SEARCH_QUERY_LENGTH)
    .replace(/[,()*"\\%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strips directory paths and control characters from an uploaded filename so local client
 * filesystem paths and CRLF/NUL characters are never stored in public proof metadata.
 */
export function sanitizeFileName(rawFileName: string): string {
  const cleaned = rawFileName
    .replace(/[\u0000-\u001F\u007F]+/g, "")
    .trim();
  const baseName = cleaned.split(/[\\/]/).pop()?.trim() ?? "";
  return baseName.slice(0, 255);
}

function sanitizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function isUniqueConstraintError(error: PostgrestError): boolean {
  return error.code === "23505";
}

function isProofCodeConflict(error: PostgrestError): boolean {
  const detailText = `${error.message} ${error.details ?? ""}`.toLowerCase();
  return detailText.includes("proof_code");
}

function mapPostgrestError(error: PostgrestError, context: string): ProofRepoError {
  if (isUniqueConstraintError(error)) {
    const detailText = `${error.message} ${error.details ?? ""}`.toLowerCase();
    if (detailText.includes("cardano_tx_hash")) {
      return new ProofRepoError(
        "CONFLICT",
        "This Cardano transaction hash is already anchored to another export proof.",
        409
      );
    }
    if (detailText.includes("proof_code")) {
      return new ProofRepoError(
        "CONFLICT",
        "An export proof with this proof code already exists.",
        409
      );
    }
    return new ProofRepoError(
      "CONFLICT",
      "A unique constraint conflict occurred while saving the export proof.",
      409
    );
  }

  return new ProofRepoError(
    "DATABASE_ERROR",
    `Failed to ${context}.`,
    500
  );
}

/**
 * Lists export proofs with optional status and text search filters, along with overall ledger stats.
 */
export async function listProofs(
  filters?: ListProofsFilters,
  options?: ProofRepoOptions
): Promise<ListProofsResponse> {
  const client = resolveClient(options);

  let proofsQuery = client
    .from("export_proofs")
    .select("*")
    .order("created_at", { ascending: false });

  if (filters?.status) {
    proofsQuery = proofsQuery.eq("status", filters.status);
  }

  if (filters?.hash) {
    const normalizedHash = normalizeSha256Hex(filters.hash);
    if (!isValidSha256Hex(normalizedHash)) {
      throw new ProofRepoError(
        "INVALID_STATE",
        "Hash filter must be a valid 64-character SHA-256 hex digest.",
        400
      );
    }
    proofsQuery = proofsQuery.eq("sha256_hash", normalizedHash);
  }

  const sanitizedSearch = filters?.q ? sanitizeSearchQuery(filters.q) : "";
  if (sanitizedSearch) {
    const pattern = `%${sanitizedSearch}%`;
    proofsQuery = proofsQuery.or(
      [
        `proof_code.ilike.${pattern}`,
        `exporter_name.ilike.${pattern}`,
        `buyer_name.ilike.${pattern}`,
        `buyer_country.ilike.${pattern}`,
        `document_type.ilike.${pattern}`,
        `document_reference.ilike.${pattern}`,
        `shipment_reference.ilike.${pattern}`,
        `file_name.ilike.${pattern}`,
        `sha256_hash.ilike.${pattern}`,
        `cardano_tx_hash.ilike.${pattern}`,
        `notes.ilike.${pattern}`,
      ].join(",")
    );
  }

  const [proofsResult, statsResult] = await Promise.all([
    proofsQuery,
    client.from("export_proofs").select("status"),
  ]);

  if (proofsResult.error) {
    throw mapPostgrestError(proofsResult.error, "list export proofs");
  }

  if (statsResult.error) {
    throw mapPostgrestError(statsResult.error, "compute export proof stats");
  }

  const proofRows = (proofsResult.data ?? []) as ExportProofRow[];
  const proofs = proofRows.map(mapExportProofRow);

  const statusRows = (statsResult.data ?? []) as Array<{ status: string }>;
  const validStatuses: ProofStatus[] = [];
  for (const row of statusRows) {
    if (isProofStatus(row.status)) {
      validStatuses.push(row.status);
    }
  }

  return {
    proofs,
    total: proofs.length,
    stats: computeProofStats(validStatuses),
  };
}

/**
 * Creates a new draft export proof with a unique generated `proof_code` (`EP-YYYY-XXXX`).
 */
export async function createDraftProof(
  input: CreateProofInput,
  options?: ProofRepoOptions
): Promise<ExportProof> {
  const client = resolveClient(options);
  const normalizedHash = normalizeSha256Hex(input.sha256Hash);
  if (!isValidSha256Hex(normalizedHash)) {
    throw new ProofRepoError(
      "INVALID_STATE",
      "sha256Hash must be a valid 64-character hex digest.",
      400
    );
  }

  const safeFileName = sanitizeFileName(input.fileName);
  if (!safeFileName) {
    throw new ProofRepoError(
      "INVALID_STATE",
      "File name must contain a valid basename.",
      400
    );
  }

  for (let attempt = 0; attempt < MAX_CODE_GENERATION_RETRIES; attempt += 1) {
    const proofCode = generateProofCode();
    const { data, error } = await client
      .from("export_proofs")
      .insert({
        proof_code: proofCode,
        exporter_name: input.exporterName.replace(/[\u0000-\u001F\u007F]+/g, " ").trim(),
        buyer_name: input.buyerName.replace(/[\u0000-\u001F\u007F]+/g, " ").trim(),
        buyer_country: input.buyerCountry.replace(/[\u0000-\u001F\u007F]+/g, " ").trim(),
        document_type: input.documentType,
        document_reference: input.documentReference.replace(/[\u0000-\u001F\u007F]+/g, " ").trim(),
        shipment_reference: sanitizeOptionalText(input.shipmentReference),
        file_name: safeFileName,
        file_size_bytes: input.fileSizeBytes,
        file_mime_type: input.fileMimeType.replace(/[\u0000-\u001F\u007F]+/g, "").trim(),
        sha256_hash: normalizedHash,
        status: "draft",
        cardano_network: "preprod",
        metadata_label: EXPORTPROOF_METADATA_LABEL,
        notes: sanitizeOptionalText(input.notes),
      })
      .select("*")
      .single();

    if (!error && data) {
      return mapExportProofRow(data as ExportProofRow);
    }

    if (error && isUniqueConstraintError(error) && isProofCodeConflict(error)) {
      continue;
    }

    if (error) {
      throw mapPostgrestError(error, "create draft export proof");
    }

    throw new ProofRepoError(
      "DATABASE_ERROR",
      "Database did not return the created export proof.",
      500
    );
  }

  throw new ProofRepoError(
    "CONFLICT",
    "Could not allocate a unique proof code after multiple attempts. Please retry.",
    409
  );
}

/**
 * Finds an export proof by UUID `id` or case-insensitive `proof_code` (`EP-2026-XXXX`).
 */
export async function findProofByIdOrCode(
  idOrCode: string,
  options?: ProofRepoOptions
): Promise<ExportProof | null> {
  const trimmed = idOrCode.trim();
  if (!trimmed) {
    return null;
  }

  const client = resolveClient(options);

  if (isUuid(trimmed)) {
    const { data, error } = await client
      .from("export_proofs")
      .select("*")
      .eq("id", trimmed.toLowerCase())
      .maybeSingle();

    if (error) {
      throw mapPostgrestError(error, "look up export proof by id");
    }
    return data ? mapExportProofRow(data as ExportProofRow) : null;
  }

  const parsedCode = proofCodeSchema.safeParse(trimmed);
  if (!parsedCode.success) {
    return null;
  }

  const { data, error } = await client
    .from("export_proofs")
    .select("*")
    .ilike("proof_code", parsedCode.data)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "look up export proof by proof code");
  }
  return data ? mapExportProofRow(data as ExportProofRow) : null;
}

/**
 * Finds the most recent export proof matching a 64-character SHA-256 hex digest.
 */
export async function findProofByHash(
  sha256Hash: string,
  options?: ProofRepoOptions
): Promise<ExportProof | null> {
  const matches = await findDuplicateProofsByHash(sha256Hash, options);
  return matches[0] ?? null;
}

/**
 * Finds all export proofs matching an exact 64-character SHA-256 hex digest, ordered newest first.
 * Useful for warning exporters when the same document fingerprint was already registered or anchored.
 */
export async function findDuplicateProofsByHash(
  sha256Hash: string,
  options?: ProofRepoOptions
): Promise<ExportProof[]> {
  const normalized = normalizeSha256Hex(sha256Hash);
  if (!isValidSha256Hex(normalized)) {
    return [];
  }

  const client = resolveClient(options);
  const { data, error } = await client
    .from("export_proofs")
    .select("*")
    .eq("sha256_hash", normalized)
    .order("created_at", { ascending: false });

  if (error) {
    throw mapPostgrestError(error, "look up export proofs by SHA-256 hash");
  }
  const rows = (data ?? []) as ExportProofRow[];
  return rows.map(mapExportProofRow);
}

/**
 * Finds an export proof by its 64-character Cardano Preprod transaction hash.
 */
export async function findProofByTxHash(
  txHash: string,
  options?: ProofRepoOptions
): Promise<ExportProof | null> {
  const normalized = txHash.trim().toLowerCase();
  if (!isValidCardanoTxHash(normalized)) {
    return null;
  }

  const client = resolveClient(options);
  const { data, error } = await client
    .from("export_proofs")
    .select("*")
    .eq("cardano_tx_hash", normalized)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "look up export proof by transaction hash");
  }
  return data ? mapExportProofRow(data as ExportProofRow) : null;
}

export type ExistingAnchorSnapshot = Pick<
  ExportProof,
  "status" | "cardanoTxHash"
> &
  Partial<
    Pick<ExportProof, "cardanoBlockHeight" | "cardanoSlot" | "anchoredAt">
  >;

function normalizeIsoTimestamp(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : value.trim();
}

/**
 * Validates lifecycle and immutability rules before updating an export proof's status or Cardano anchor.
 * - Revoked proofs are terminal and cannot be reactivated, re-anchored, or have audit fields altered.
 * - Anchored proofs cannot overwrite or clear their `cardanoTxHash` or already-confirmed block/slot/timestamp,
 *   nor revert to draft/anchoring/failed.
 * - Revoking an anchored proof preserves existing on-chain audit fields and rejects mutating/clearing them.
 * - Non-anchoring statuses (`draft`, `failed`, `revoked`) cannot attach new Cardano anchor metadata.
 * - Transitioning to `anchored` requires a valid `cardanoTxHash`.
 */
export function validateProofAnchorTransition(
  existing: ExistingAnchorSnapshot,
  update: UpdateProofAnchorInput
): void {
  const existingTxHash = existing.cardanoTxHash
    ? existing.cardanoTxHash.trim().toLowerCase()
    : null;
  const existingBlockHeight = existing.cardanoBlockHeight ?? null;
  const existingSlot = existing.cardanoSlot ?? null;
  const existingAnchoredAt = normalizeIsoTimestamp(existing.anchoredAt);

  const hasIncomingTxHash = update.cardanoTxHash !== undefined;
  const incomingTxHash = hasIncomingTxHash
    ? update.cardanoTxHash
      ? update.cardanoTxHash.trim().toLowerCase()
      : null
    : undefined;
  const hasIncomingBlockHeight = update.cardanoBlockHeight !== undefined;
  const hasIncomingSlot = update.cardanoSlot !== undefined;
  const hasIncomingAnchoredAt = update.anchoredAt !== undefined;
  const incomingAnchoredAt = hasIncomingAnchoredAt
    ? normalizeIsoTimestamp(update.anchoredAt)
    : undefined;

  if (existing.status === "revoked") {
    if (update.status !== "revoked") {
      throw new ProofRepoError(
        "CONFLICT",
        "Revoked export proofs cannot be reactivated or re-anchored. Issue a new proof for a replacement document.",
        409
      );
    }

    if (
      (hasIncomingTxHash && incomingTxHash !== existingTxHash) ||
      (hasIncomingBlockHeight && update.cardanoBlockHeight !== existingBlockHeight) ||
      (hasIncomingSlot && update.cardanoSlot !== existingSlot) ||
      (hasIncomingAnchoredAt && incomingAnchoredAt !== existingAnchoredAt)
    ) {
      throw new ProofRepoError(
        "CONFLICT",
        "Cannot modify Cardano anchor audit fields on a revoked export proof.",
        409
      );
    }

    return;
  }

  if (existing.status === "anchored") {
    if (update.status !== "anchored" && update.status !== "revoked") {
      throw new ProofRepoError(
        "CONFLICT",
        `Anchored export proofs cannot transition back to '${update.status}'. Revoke the proof instead.`,
        409
      );
    }

    if (
      existingTxHash &&
      hasIncomingTxHash &&
      incomingTxHash !== existingTxHash
    ) {
      throw new ProofRepoError(
        "CONFLICT",
        "Cardano transaction hash is immutable once a proof is anchored and cannot be overwritten or cleared.",
        409
      );
    }

    if (update.status === "revoked") {
      if (
        (hasIncomingBlockHeight && update.cardanoBlockHeight !== existingBlockHeight) ||
        (hasIncomingSlot && update.cardanoSlot !== existingSlot) ||
        (hasIncomingAnchoredAt && incomingAnchoredAt !== existingAnchoredAt)
      ) {
        throw new ProofRepoError(
          "CONFLICT",
          "Revoking an anchored proof must preserve its existing Cardano block, slot, and timestamp audit fields.",
          409
        );
      }
      return;
    }

    // Staying anchored: allow null -> confirmed backfill, reject clearing or changing confirmed values
    if (
      existingBlockHeight !== null &&
      hasIncomingBlockHeight &&
      update.cardanoBlockHeight !== existingBlockHeight
    ) {
      throw new ProofRepoError(
        "CONFLICT",
        "Confirmed Cardano block height cannot be overwritten or cleared.",
        409
      );
    }

    if (
      existingSlot !== null &&
      hasIncomingSlot &&
      update.cardanoSlot !== existingSlot
    ) {
      throw new ProofRepoError(
        "CONFLICT",
        "Confirmed Cardano slot cannot be overwritten or cleared.",
        409
      );
    }

    if (
      existingAnchoredAt !== null &&
      hasIncomingAnchoredAt &&
      incomingAnchoredAt !== existingAnchoredAt
    ) {
      throw new ProofRepoError(
        "CONFLICT",
        "Anchored timestamp cannot be overwritten or cleared once set.",
        409
      );
    }
  } else if (
    update.status === "draft" ||
    update.status === "failed" ||
    update.status === "revoked"
  ) {
    const setsNewAnchorField =
      (hasIncomingTxHash && incomingTxHash !== null && incomingTxHash !== existingTxHash) ||
      (hasIncomingBlockHeight &&
        update.cardanoBlockHeight !== null &&
        update.cardanoBlockHeight !== existingBlockHeight) ||
      (hasIncomingSlot &&
        update.cardanoSlot !== null &&
        update.cardanoSlot !== existingSlot) ||
      (hasIncomingAnchoredAt &&
        incomingAnchoredAt !== null &&
        incomingAnchoredAt !== existingAnchoredAt);

    if (setsNewAnchorField) {
      throw new ProofRepoError(
        "CONFLICT",
        `Cannot attach Cardano anchor metadata when setting status to '${update.status}'.`,
        409
      );
    }
  }

  if (update.status === "anchored") {
    const effectiveTxHash = hasIncomingTxHash ? incomingTxHash : existingTxHash;
    if (!effectiveTxHash || !isValidCardanoTxHash(effectiveTxHash)) {
      throw new ProofRepoError(
        "INVALID_STATE",
        "A valid 64-character cardanoTxHash is required when setting status to anchored.",
        400
      );
    }
  }
}

/**
 * Updates an export proof's lifecycle status and Cardano Preprod anchor metadata,
 * enforcing revocation, immutability, and optimistic concurrency guards.
 */
export async function updateProofAnchor(
  idOrCode: string,
  update: UpdateProofAnchorInput,
  options?: ProofRepoOptions
): Promise<ExportProof | null> {
  const existing = await findProofByIdOrCode(idOrCode, options);
  if (!existing) {
    return null;
  }

  validateProofAnchorTransition(existing, update);

  const client = resolveClient(options);

  const patch: Record<string, string | number | null> = {
    status: update.status,
  };

  if (update.cardanoTxHash !== undefined) {
    const normalizedTxHash = update.cardanoTxHash
      ? update.cardanoTxHash.trim().toLowerCase()
      : null;
    if (normalizedTxHash !== existing.cardanoTxHash) {
      patch.cardano_tx_hash = normalizedTxHash;
    }
  }

  if (
    update.cardanoBlockHeight !== undefined &&
    update.cardanoBlockHeight !== existing.cardanoBlockHeight
  ) {
    patch.cardano_block_height = update.cardanoBlockHeight;
  }

  if (
    update.cardanoSlot !== undefined &&
    update.cardanoSlot !== existing.cardanoSlot
  ) {
    patch.cardano_slot = update.cardanoSlot;
  }

  if (update.anchoredAt !== undefined) {
    if (
      normalizeIsoTimestamp(update.anchoredAt) !==
      normalizeIsoTimestamp(existing.anchoredAt)
    ) {
      patch.anchored_at = update.anchoredAt;
    }
  } else if (update.status === "anchored" && existing.anchoredAt === null) {
    patch.anchored_at = new Date().toISOString();
  }

  const { data, error } = await client
    .from("export_proofs")
    .update(patch)
    .eq("id", existing.id)
    .eq("status", existing.status)
    .eq("updated_at", existing.updatedAt)
    .select("*")
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "update export proof anchor");
  }

  if (!data) {
    throw new ProofRepoError(
      "CONFLICT",
      "Export proof was modified concurrently. Refresh and retry.",
      409
    );
  }

  return mapExportProofRow(data as ExportProofRow);
}

/**
 * Marks an export proof as `revoked` while preserving any existing Cardano anchor audit fields.
 */
export async function revokeProof(
  idOrCode: string,
  options?: ProofRepoOptions
): Promise<ExportProof | null> {
  return updateProofAnchor(idOrCode, { status: "revoked" }, options);
}

/**
 * Persists a buyer verification audit event linked to an export proof.
 */
export async function logVerificationEvent(
  input: LogVerificationEventInput,
  options?: ProofRepoOptions
): Promise<VerificationEvent> {
  const trimmedProofId = input.proofId.trim();
  if (!isUuid(trimmedProofId)) {
    throw new ProofRepoError(
      "INVALID_STATE",
      "proofId must be a valid UUID when logging a verification event.",
      400
    );
  }

  const normalizedHash = input.submittedHash
    ? normalizeSha256Hex(input.submittedHash)
    : null;
  if (normalizedHash !== null && !isValidSha256Hex(normalizedHash)) {
    throw new ProofRepoError(
      "INVALID_STATE",
      "submittedHash must be a valid 64-character SHA-256 hex digest.",
      400
    );
  }

  const client = resolveClient(options);
  const cleanedNote = sanitizeOptionalText(input.verifierNote)?.slice(0, 500) ?? null;

  const { data, error } = await client
    .from("verification_events")
    .insert({
      proof_id: trimmedProofId.toLowerCase(),
      submitted_hash: normalizedHash,
      result: input.result,
      on_chain_checked: Boolean(input.onChainChecked),
      on_chain_match: input.onChainMatch ?? null,
      verifier_note: cleanedNote,
    })
    .select("*")
    .single();

  if (error) {
    throw mapPostgrestError(error, "log verification event");
  }

  return mapVerificationEventRow(data as VerificationEventRow);
}

/**
 * Retrieves recent verification audit events for a proof, ordered newest first.
 */
export async function getRecentVerificationEvents(
  proofId: string,
  limit = DEFAULT_VERIFICATION_EVENTS_LIMIT,
  options?: ProofRepoOptions
): Promise<VerificationEvent[]> {
  const trimmedId = proofId.trim();
  if (!isUuid(trimmedId)) {
    return [];
  }

  const finiteLimit = Number.isFinite(limit)
    ? Math.trunc(limit)
    : DEFAULT_VERIFICATION_EVENTS_LIMIT;
  const safeLimit = Math.min(
    MAX_VERIFICATION_EVENTS_LIMIT,
    Math.max(1, finiteLimit)
  );

  const client = resolveClient(options);
  const { data, error } = await client
    .from("verification_events")
    .select("*")
    .eq("proof_id", trimmedId.toLowerCase())
    .order("verified_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw mapPostgrestError(error, "fetch recent verification events");
  }

  const rows = (data ?? []) as VerificationEventRow[];
  return rows.map(mapVerificationEventRow);
}
