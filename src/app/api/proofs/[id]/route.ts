import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import {
  findProofByIdOrCode,
  getRecentVerificationEvents,
  ProofRepoError,
  updateProofAnchor,
} from "@/lib/proofs-repo";
import { isSupabaseServerConfigured } from "@/lib/supabase";
import { updateProofAnchorSchema } from "@/lib/validation";
import type { ProofDetailResponse } from "@/types/api";

export const dynamic = "force-dynamic";

const SUPABASE_UNCONFIGURED_MESSAGE =
  "Supabase database service is not configured. Configure the Supabase project URL and API keys to enable export proof storage.";

function withNoStore<T extends Response>(response: T): T {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function handleRepoError(error: unknown, fallbackMessage: string) {
  if (error instanceof ProofRepoError) {
    return withNoStore(jsonError(error.code, error.message, error.statusCode));
  }
  return withNoStore(jsonError("INTERNAL_ERROR", fallbackMessage, 500));
}

/**
 * GET /api/proofs/[id]
 * Supports lookup by UUID `id` or human-friendly `proof_code` (e.g. EP-2026-0001).
 * Returns `ProofDetailResponse` including recent verification audit events.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!isSupabaseServerConfigured()) {
    return withNoStore(
      jsonError("SUPABASE_UNCONFIGURED", SUPABASE_UNCONFIGURED_MESSAGE, 503)
    );
  }

  try {
    const proof = await findProofByIdOrCode(id);
    if (!proof) {
      return withNoStore(
        jsonError("NOT_FOUND", "Export proof not found.", 404)
      );
    }

    const recentVerifications = await getRecentVerificationEvents(proof.id);
    const payload: ProofDetailResponse = { proof, recentVerifications };
    return withNoStore(jsonOk(payload));
  } catch (error) {
    return handleRepoError(error, "Unable to fetch export proof.");
  }
}

/**
 * PATCH /api/proofs/[id]
 * Validates anchor/revocation payload against `updateProofAnchorSchema`, requires a valid
 * `cardanoTxHash` when transitioning to `anchored`, enforces revocation and tx-hash immutability
 * guards in the repository layer, and returns the updated `ExportProof`.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return withNoStore(
      jsonError("INVALID_JSON", "Request body must be valid JSON.", 400)
    );
  }

  const parsed = updateProofAnchorSchema.safeParse(body);
  if (!parsed.success) {
    return withNoStore(
      jsonError(
        "VALIDATION_ERROR",
        "Invalid proof anchor update payload.",
        400,
        parsed.error.flatten()
      )
    );
  }

  if (parsed.data.status === "anchored" && !parsed.data.cardanoTxHash) {
    return withNoStore(
      jsonError(
        "VALIDATION_ERROR",
        "A valid 64-character cardanoTxHash is required when transitioning status to anchored.",
        400,
        {
          fieldErrors: {
            cardanoTxHash: [
              "cardanoTxHash is required when status is anchored",
            ],
          },
        }
      )
    );
  }

  if (!isSupabaseServerConfigured()) {
    return withNoStore(
      jsonError("SUPABASE_UNCONFIGURED", SUPABASE_UNCONFIGURED_MESSAGE, 503)
    );
  }

  try {
    const updated = await updateProofAnchor(id, parsed.data);
    if (!updated) {
      return withNoStore(
        jsonError("NOT_FOUND", "Export proof not found.", 404)
      );
    }

    return withNoStore(jsonOk(updated));
  } catch (error) {
    return handleRepoError(error, "Unable to update export proof.");
  }
}
