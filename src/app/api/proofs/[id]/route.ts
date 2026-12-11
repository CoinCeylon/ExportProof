import { NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { updateProofAnchorSchema } from "@/lib/validation";

/**
 * GET /api/proofs/[id]
 * Supports lookup by UUID `id` or human-friendly `proof_code` (e.g. EP-2026-0001).
 * TODO (Member 3): Fetch proof + recent verification events from Supabase and return `ProofDetailResponse`.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return jsonError(
    "NOT_IMPLEMENTED",
    `GET /api/proofs/${id} is not implemented yet. Assigned to Member 3 (Database & Backend).`,
    501
  );
}

/**
 * PATCH /api/proofs/[id]
 * Validates anchor update payload against `updateProofAnchorSchema`.
 * TODO (Member 3): Persist `cardano_tx_hash`, `status`, `cardano_block_height`, `cardano_slot`, `anchored_at`
 * in Supabase and return the updated `ExportProof`.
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
    return jsonError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = updateProofAnchorSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid proof anchor update payload.",
      400,
      parsed.error.flatten()
    );
  }

  return jsonError(
    "NOT_IMPLEMENTED",
    `PATCH /api/proofs/${id} is not implemented yet. Assigned to Member 3 (Database & Backend).`,
    501
  );
}
