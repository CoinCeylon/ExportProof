import { NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { isValidCardanoTxHash } from "@/lib/cardano";

/**
 * GET /api/cardano/tx/[txHash]
 * Server-only proxy to Blockfrost Preprod API for verifying anchored ExportProof metadata (label 84720).
 * TODO (Member 2): Query Blockfrost `/txs/{txHash}` and `/txs/{txHash}/metadata` using `BLOCKFROST_PROJECT_ID`
 * and return `OnChainTxVerification`.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ txHash: string }> }
) {
  const { txHash } = await context.params;
  if (!isValidCardanoTxHash(txHash)) {
    return jsonError(
      "INVALID_TX_HASH",
      "Transaction hash must be a 64-character hexadecimal string.",
      400
    );
  }

  return jsonError(
    "NOT_IMPLEMENTED",
    "GET /api/cardano/tx/[txHash] is not implemented yet. Assigned to Member 2 (Cardano & Blockchain).",
    501
  );
}
