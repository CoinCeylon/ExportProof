import { NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { verifyProofSchema } from "@/lib/validation";

/**
 * POST /api/verify
 * Validates `{ proofCode?, sha256Hash?, txHash? }` against `verifyProofSchema`.
 * TODO (Member 4): Look up proof in Supabase, independently verify on-chain Cardano Preprod metadata
 * via Blockfrost (Member 2 helper), log a `verification_events` audit entry, and return `VerifyProofResponse`.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = verifyProofSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid verification request.",
      400,
      parsed.error.flatten()
    );
  }

  return jsonError(
    "NOT_IMPLEMENTED",
    "POST /api/verify is not implemented yet. Assigned to Member 4 (Public Verification & QA).",
    501
  );
}
