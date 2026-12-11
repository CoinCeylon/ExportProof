import type { OnChainTxVerification } from "./cardano";
import type {
  ExportProof,
  VerificationEvent,
  VerificationResult,
} from "./export-proof";

export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface ListProofsResponse {
  proofs: ExportProof[];
  total: number;
  stats: {
    total: number;
    anchored: number;
    draft: number;
    revoked: number;
  };
}

export interface ProofDetailResponse {
  proof: ExportProof;
  recentVerifications: VerificationEvent[];
}

export interface VerifyProofRequest {
  proofCode?: string;
  sha256Hash?: string;
  txHash?: string;
}

export interface VerifyProofResponse {
  result: VerificationResult;
  message: string;
  proof: ExportProof | null;
  hashMatch: boolean | null;
  onChain: OnChainTxVerification | null;
  verifiedAt: string;
}
