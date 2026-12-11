import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import { ProofRepoError } from "@/lib/proofs-repo";
import { isSupabaseServerConfigured } from "@/lib/supabase";
import { verifyExportProof } from "@/lib/verify-proof";
import { verifyProofSchema } from "@/lib/validation";
import type { VerifyProofResponse } from "@/types/api";

export const dynamic = "force-dynamic";

const SUPABASE_UNCONFIGURED_MESSAGE =
  "Supabase database service is not configured. Configure the Supabase project URL and API keys to enable export proof verification.";

function withNoStore<T extends Response>(response: T): T {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * POST /api/verify
 * Validates `{ proofCode?, sha256Hash?, txHash? }` against `verifyProofSchema`,
 * resolves the proof in Supabase, verifies on-chain Cardano Preprod metadata via Blockfrost,
 * logs a non-blocking `verification_events` audit entry, and returns `VerifyProofResponse`.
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

  const parsed = verifyProofSchema.safeParse(body);
  if (!parsed.success) {
    return withNoStore(
      jsonError(
        "VALIDATION_ERROR",
        "Invalid verification request.",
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
    const verification: VerifyProofResponse = await verifyExportProof(parsed.data);
    return withNoStore(jsonOk(verification));
  } catch (error) {
    if (error instanceof ProofRepoError) {
      return withNoStore(
        jsonError(error.code, error.message, error.statusCode)
      );
    }
    return withNoStore(
      jsonError(
        "INTERNAL_ERROR",
        "Unable to verify export proof at this time.",
        500
      )
    );
  }
}
