import { NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { createProofSchema } from "@/lib/validation";

/**
 * GET /api/proofs
 * TODO (Member 3): Query `export_proofs` from Supabase with optional `status` and `q` filters,
 * and return `ListProofsResponse` using `jsonOk`.
 */
export async function GET() {
  return jsonError(
    "NOT_IMPLEMENTED",
    "GET /api/proofs is not implemented yet. Assigned to Member 3 (Database & Backend).",
    501
  );
}

/**
 * POST /api/proofs
 * Validates input against `createProofSchema`.
 * TODO (Member 3): Generate unique `proof_code` (EP-2026-XXXX), insert draft proof into Supabase,
 * and return the created `ExportProof` with HTTP 201.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createProofSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid export proof payload.",
      400,
      parsed.error.flatten()
    );
  }

  return jsonError(
    "NOT_IMPLEMENTED",
    "POST /api/proofs persistence is not implemented yet. Assigned to Member 3 (Database & Backend).",
    501
  );
}
