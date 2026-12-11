import {
  getBlockfrostServerConfigError,
  verifyCardanoProofTx,
} from "@/lib/blockfrost";
import { normalizeSha256Hex } from "@/lib/hash";
import {
  findProofByHash,
  findProofByIdOrCode,
  findProofByTxHash,
  logVerificationEvent,
  type LogVerificationEventInput,
} from "@/lib/proofs-repo";
import type { VerifyProofRequest, VerifyProofResponse } from "@/types/api";
import type { OnChainTxVerification } from "@/types/cardano";
import type { ExportProof, VerificationEvent } from "@/types/export-proof";

export interface VerifyProofDeps {
  findProofByIdOrCode?: (idOrCode: string) => Promise<ExportProof | null>;
  findProofByTxHash?: (txHash: string) => Promise<ExportProof | null>;
  findProofByHash?: (sha256Hash: string) => Promise<ExportProof | null>;
  verifyCardanoProofTx?: (
    txHash: string,
    expectedHash?: string
  ) => Promise<OnChainTxVerification>;
  getBlockfrostConfigError?: () => { code: string; message: string } | null;
  logVerificationEvent?: (
    input: LogVerificationEventInput
  ) => Promise<VerificationEvent>;
  now?: () => string;
}

async function safeLogVerificationEvent(
  logger: (input: LogVerificationEventInput) => Promise<VerificationEvent>,
  input: LogVerificationEventInput
): Promise<void> {
  try {
    await logger(input);
  } catch {
    // Audit logging is non-blocking so buyer verification still succeeds if insert fails.
  }
}

async function resolveProof(
  input: VerifyProofRequest,
  deps: Required<
    Pick<
      VerifyProofDeps,
      "findProofByIdOrCode" | "findProofByTxHash" | "findProofByHash"
    >
  >
): Promise<ExportProof | null> {
  if (input.proofCode) {
    return deps.findProofByIdOrCode(input.proofCode);
  }
  if (input.txHash) {
    return deps.findProofByTxHash(input.txHash);
  }
  if (input.sha256Hash) {
    return deps.findProofByHash(input.sha256Hash);
  }
  return null;
}

/**
 * Verifies an export document against Supabase proof records and live Cardano Preprod
 * metadata via Blockfrost, logging a non-blocking audit event when a proof is found.
 */
export async function verifyExportProof(
  input: VerifyProofRequest,
  deps: VerifyProofDeps = {}
): Promise<VerifyProofResponse> {
  const resolvedDeps = {
    findProofByIdOrCode: deps.findProofByIdOrCode ?? findProofByIdOrCode,
    findProofByTxHash: deps.findProofByTxHash ?? findProofByTxHash,
    findProofByHash: deps.findProofByHash ?? findProofByHash,
    verifyCardanoProofTx: deps.verifyCardanoProofTx ?? verifyCardanoProofTx,
    getBlockfrostConfigError:
      deps.getBlockfrostConfigError ?? getBlockfrostServerConfigError,
    logVerificationEvent: deps.logVerificationEvent ?? logVerificationEvent,
    now: deps.now ?? (() => new Date().toISOString()),
  };

  const verifiedAt = resolvedDeps.now();
  const submittedHash = input.sha256Hash
    ? normalizeSha256Hex(input.sha256Hash)
    : null;

  const proof = await resolveProof(input, resolvedDeps);
  if (!proof) {
    return {
      result: "not_found",
      message:
        "No matching export proof record was found for the provided identifier.",
      proof: null,
      hashMatch: null,
      onChain: null,
      verifiedAt,
    };
  }

  const submittedMatchesRecord =
    submittedHash !== null ? submittedHash === proof.sha256Hash : null;

  if (proof.status === "revoked") {
    const message =
      "This export proof has been revoked by the exporter and is no longer valid.";
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "revoked",
      onChainChecked: false,
      onChainMatch: null,
      verifierNote: message,
    });
    return {
      result: "revoked",
      message,
      proof,
      hashMatch: submittedMatchesRecord,
      onChain: null,
      verifiedAt,
    };
  }

  if (submittedMatchesRecord === false) {
    const message =
      "Document SHA-256 fingerprint does not match the issued export proof. The file may have been modified or is not the original document.";
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "mismatch",
      onChainChecked: false,
      onChainMatch: null,
      verifierNote: message,
    });
    return {
      result: "mismatch",
      message,
      proof,
      hashMatch: false,
      onChain: null,
      verifiedAt,
    };
  }

  if (!proof.cardanoTxHash) {
    const message =
      "Proof record exists, but it has not been anchored on Cardano Preprod yet.";
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "unanchored",
      onChainChecked: false,
      onChainMatch: null,
      verifierNote: message,
    });
    return {
      result: "unanchored",
      message,
      proof,
      hashMatch: submittedMatchesRecord,
      onChain: null,
      verifiedAt,
    };
  }

  const blockfrostConfigError = resolvedDeps.getBlockfrostConfigError();
  if (blockfrostConfigError) {
    const message = `Proof record matched, but live Cardano Preprod verification is unavailable: ${blockfrostConfigError.message}`;
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "unanchored",
      onChainChecked: false,
      onChainMatch: null,
      verifierNote: blockfrostConfigError.message,
    });
    return {
      result: "unanchored",
      message,
      proof,
      hashMatch: submittedMatchesRecord,
      onChain: null,
      verifiedAt,
    };
  }

  const onChain = await resolvedDeps.verifyCardanoProofTx(
    proof.cardanoTxHash,
    proof.sha256Hash
  );

  if (onChain.foundOnChain && onChain.metadataFound && onChain.hashMatchesOnChain) {
    const message =
      submittedMatchesRecord === true
        ? "Verified: your document's SHA-256 fingerprint matches both the issued proof record and live Cardano Preprod on-chain metadata."
        : "Verified on Cardano Preprod: the proof record matches live on-chain transaction metadata.";
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "verified",
      onChainChecked: true,
      onChainMatch: true,
      verifierNote: message,
    });
    return {
      result: "verified",
      message,
      proof,
      hashMatch: submittedMatchesRecord,
      onChain,
      verifiedAt,
    };
  }

  if (onChain.foundOnChain && onChain.metadataFound && !onChain.hashMatchesOnChain) {
    const message =
      onChain.error ||
      "On-chain Cardano Preprod metadata does not match the recorded export proof SHA-256 fingerprint.";
    await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
      proofId: proof.id,
      submittedHash,
      result: "mismatch",
      onChainChecked: true,
      onChainMatch: false,
      verifierNote: message,
    });
    return {
      result: "mismatch",
      message,
      proof,
      hashMatch: false,
      onChain,
      verifiedAt,
    };
  }

  const message =
    onChain.error ||
    "The Cardano Preprod transaction is not yet confirmed with ExportProof metadata.";
  await safeLogVerificationEvent(resolvedDeps.logVerificationEvent, {
    proofId: proof.id,
    submittedHash,
    result: "unanchored",
    onChainChecked: true,
    onChainMatch: false,
    verifierNote: message,
  });
  return {
    result: "unanchored",
    message,
    proof,
    hashMatch: submittedMatchesRecord,
    onChain,
    verifiedAt,
  };
}
