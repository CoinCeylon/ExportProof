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
 * Strips PostgREST syntax delimiters and wildcard characters while preserving
 * filenames, proof codes, references, and hashes.
 */
export function sanitizeSearchQuery(rawQuery: string): string {
  return rawQuery
    .trim()
    .slice(0, MAX_SEARCH_QUERY_LENGTH)
    .replace(/[,()*"\\%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

  for (let attempt = 0; attempt < MAX_CODE_GENERATION_RETRIES; attempt += 1) {
    const proofCode = generateProofCode();
    const { data, error } = await client
      .from("export_proofs")
      .insert({
        proof_code: proofCode,
        exporter_name: input.exporterName.trim(),
        buyer_name: input.buyerName.trim(),
        buyer_country: input.buyerCountry.trim(),
        document_type: input.documentType,
        document_reference: input.documentReference.trim(),
        shipment_reference: input.shipmentReference?.trim() || null,
        file_name: input.fileName.trim(),
        file_size_bytes: input.fileSizeBytes,
        file_mime_type: input.fileMimeType.trim(),
        sha256_hash: normalizedHash,
        status: "draft",
        cardano_network: "preprod",
        metadata_label: EXPORTPROOF_METADATA_LABEL,
        notes: input.notes?.trim() || null,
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
  const normalized = normalizeSha256Hex(sha256Hash);
  if (!isValidSha256Hex(normalized)) {
    return null;
  }

  const client = resolveClient(options);
  const { data, error } = await client
    .from("export_proofs")
    .select("*")
    .eq("sha256_hash", normalized)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "look up export proof by SHA-256 hash");
  }
  return data ? mapExportProofRow(data as ExportProofRow) : null;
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

/**
 * Updates an export proof's lifecycle status and Cardano Preprod anchor metadata.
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

  const client = resolveClient(options);

  const patch: Record<string, string | number | null> = {
    status: update.status,
  };

  if (update.cardanoTxHash !== undefined) {
    patch.cardano_tx_hash = update.cardanoTxHash
      ? update.cardanoTxHash.trim().toLowerCase()
      : null;
  }

  if (update.cardanoBlockHeight !== undefined) {
    patch.cardano_block_height = update.cardanoBlockHeight;
  }

  if (update.cardanoSlot !== undefined) {
    patch.cardano_slot = update.cardanoSlot;
  }

  if (update.anchoredAt !== undefined) {
    patch.anchored_at = update.anchoredAt;
  }

  const { data, error } = await client
    .from("export_proofs")
    .update(patch)
    .eq("id", existing.id)
    .select("*")
    .single();

  if (error) {
    throw mapPostgrestError(error, "update export proof anchor");
  }

  return mapExportProofRow(data as ExportProofRow);
}

/**
 * Persists a buyer verification audit event linked to an export proof.
 */
export async function logVerificationEvent(
  input: LogVerificationEventInput,
  options?: ProofRepoOptions
): Promise<VerificationEvent> {
  const client = resolveClient(options);
  const normalizedHash = input.submittedHash
    ? normalizeSha256Hex(input.submittedHash)
    : null;

  const { data, error } = await client
    .from("verification_events")
    .insert({
      proof_id: input.proofId,
      submitted_hash: normalizedHash,
      result: input.result,
      on_chain_checked: Boolean(input.onChainChecked),
      on_chain_match: input.onChainMatch ?? null,
      verifier_note: input.verifierNote?.trim() || null,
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

  const safeLimit = Math.min(
    MAX_VERIFICATION_EVENTS_LIMIT,
    Math.max(1, Math.trunc(limit))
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
