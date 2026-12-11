import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import {
  createDraftProof,
  listProofs,
  ProofRepoError,
} from "@/lib/proofs-repo";
import { isSupabaseServerConfigured } from "@/lib/supabase";
import { createProofSchema, sha256Schema } from "@/lib/validation";
import type { ListProofsResponse } from "@/types/api";
import { PROOF_STATUSES, type ProofStatus } from "@/types/export-proof";

export const dynamic = "force-dynamic";

const SUPABASE_UNCONFIGURED_MESSAGE =
  "Supabase database service is not configured. Configure the Supabase project URL and API keys to enable export proof storage.";

function withNoStore<T extends Response>(response: T): T {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function isValidStatusParam(value: string): value is ProofStatus {
  return (PROOF_STATUSES as readonly string[]).includes(value);
}

function handleRepoError(error: unknown, fallbackMessage: string) {
  if (error instanceof ProofRepoError) {
    return withNoStore(jsonError(error.code, error.message, error.statusCode));
  }
  return withNoStore(jsonError("INTERNAL_ERROR", fallbackMessage, 500));
}

/**
 * GET /api/proofs
 * Queries `export_proofs` from Supabase with optional `status`, `q`, and exact `hash` filters,
 * and returns `ListProofsResponse` with overall ledger KPI stats.
 */
export async function GET(request: NextRequest) {
  const rawStatus = request.nextUrl.searchParams.get("status")?.trim();
  const rawQuery = request.nextUrl.searchParams.get("q")?.trim();
  const rawHash = request.nextUrl.searchParams.get("hash")?.trim();

  let statusFilter: ProofStatus | undefined;
  if (rawStatus) {
    if (!isValidStatusParam(rawStatus)) {
      return withNoStore(
        jsonError(
          "VALIDATION_ERROR",
          `Invalid status filter. Expected one of: ${PROOF_STATUSES.join(", ")}.`,
          400
        )
      );
    }
    statusFilter = rawStatus;
  }

  let hashFilter: string | undefined;
  if (rawHash) {
    const parsedHash = sha256Schema.safeParse(rawHash);
    if (!parsedHash.success) {
      return withNoStore(
        jsonError(
          "VALIDATION_ERROR",
          "Query parameter hash must be a valid 64-character SHA-256 hex digest.",
          400
        )
      );
    }
    hashFilter = parsedHash.data;
  }

  if (!isSupabaseServerConfigured()) {
    return withNoStore(
      jsonError("SUPABASE_UNCONFIGURED", SUPABASE_UNCONFIGURED_MESSAGE, 503)
    );
  }

  try {
    const result: ListProofsResponse = await listProofs({
      status: statusFilter,
      q: rawQuery || undefined,
      hash: hashFilter,
    });
    return withNoStore(jsonOk(result));
  } catch (error) {
    return handleRepoError(error, "Unable to list export proofs.");
  }
}

/**
 * POST /api/proofs
 * Validates input against `createProofSchema`, generates a unique `proof_code` (EP-YYYY-XXXX),
 * persists a draft proof in Supabase, and returns the created `ExportProof` with HTTP 201.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return withNoStore(
      jsonError("INVALID_JSON", "Request body must be valid JSON.", 400)
    );
  }

  const parsed = createProofSchema.safeParse(body);
  if (!parsed.success) {
    return withNoStore(
      jsonError(
        "VALIDATION_ERROR",
        "Invalid export proof payload.",
        400,
        parsed.error.flatten()
      )
    );
  }

  if (!isSupabaseServerConfigured()) {
    return withNoStore(
      jsonError("SUPABASE_UNCONFIGURED", SUPABASE_UNCONFIGURED_MESSAGE, 503)
    );
  }

  try {
    const created = await createDraftProof(parsed.data);
    return withNoStore(jsonOk(created, 201));
  } catch (error) {
    return handleRepoError(error, "Unable to create export proof.");
  }
}
