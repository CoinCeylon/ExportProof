import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import {
  getBlockfrostServerConfigError,
  verifyCardanoProofTx,
} from "@/lib/blockfrost";
import { cardanoTxHashSchema, sha256Schema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * GET /api/cardano/tx/[txHash]
 * Server-only proxy to Blockfrost Preprod API for verifying anchored ExportProof metadata (label 84720).
 * Accepts optional `?expectedHash=<64-char-sha256>` query parameter.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ txHash: string }> }
) {
  const { txHash } = await context.params;
  const parsedTxHash = cardanoTxHashSchema.safeParse(txHash);
  if (!parsedTxHash.success) {
    return jsonError(
      "INVALID_TX_HASH",
      "Transaction hash must be a 64-character hexadecimal string.",
      400
    );
  }

  const rawExpectedHash = request.nextUrl.searchParams.get("expectedHash");
  const trimmedExpectedHash = rawExpectedHash?.trim() || undefined;
  let validatedExpectedHash: string | undefined;

  if (trimmedExpectedHash !== undefined) {
    const parsedExpectedHash = sha256Schema.safeParse(trimmedExpectedHash);
    if (!parsedExpectedHash.success) {
      return jsonError(
        "INVALID_EXPECTED_HASH",
        "Query parameter expectedHash must be a valid 64-character SHA-256 hex digest.",
        400
      );
    }
    validatedExpectedHash = parsedExpectedHash.data;
  }

  const configError = getBlockfrostServerConfigError();
  if (configError) {
    const errorResponse = jsonError(configError.code, configError.message, 503);
    errorResponse.headers.set("Cache-Control", "no-store");
    return errorResponse;
  }

  const verification = await verifyCardanoProofTx(
    parsedTxHash.data,
    validatedExpectedHash
  );
  const response = jsonOk(verification);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
