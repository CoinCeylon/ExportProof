export const DOCUMENT_TYPES = [
  "commercial_invoice",
  "certificate_of_origin",
  "packing_list",
  "bill_of_lading",
  "quality_certificate",
  "other",
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  commercial_invoice: "Commercial Invoice",
  certificate_of_origin: "Certificate of Origin",
  packing_list: "Packing List",
  bill_of_lading: "Bill of Lading",
  quality_certificate: "Quality Certificate",
  other: "Other Export Document",
};

export const PROOF_STATUSES = [
  "draft",
  "anchoring",
  "anchored",
  "revoked",
  "failed",
] as const;

export type ProofStatus = (typeof PROOF_STATUSES)[number];

export const VERIFICATION_RESULTS = [
  "verified",
  "mismatch",
  "unanchored",
  "revoked",
  "not_found",
] as const;

export type VerificationResult = (typeof VERIFICATION_RESULTS)[number];

export interface ExportProof {
  id: string;
  proofCode: string;
  exporterId: string | null;
  exporterName: string;
  buyerName: string;
  buyerCountry: string;
  documentType: DocumentType;
  documentReference: string;
  shipmentReference: string | null;
  fileName: string;
  fileSizeBytes: number;
  fileMimeType: string;
  sha256Hash: string;
  status: ProofStatus;
  cardanoNetwork: "preprod";
  cardanoTxHash: string | null;
  cardanoBlockHeight: number | null;
  cardanoSlot: number | null;
  metadataLabel: number;
  anchoredAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationEvent {
  id: string;
  proofId: string;
  submittedHash: string | null;
  result: VerificationResult;
  onChainChecked: boolean;
  onChainMatch: boolean | null;
  verifierNote: string | null;
  verifiedAt: string;
}

export interface CreateProofInput {
  exporterName: string;
  buyerName: string;
  buyerCountry: string;
  documentType: DocumentType;
  documentReference: string;
  shipmentReference?: string | null;
  fileName: string;
  fileSizeBytes: number;
  fileMimeType: string;
  sha256Hash: string;
  notes?: string | null;
}

export interface UpdateProofAnchorInput {
  status: ProofStatus;
  cardanoTxHash?: string | null;
  cardanoBlockHeight?: number | null;
  cardanoSlot?: number | null;
  anchoredAt?: string | null;
}
