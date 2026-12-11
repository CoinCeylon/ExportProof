import { isValidCardanoTxHash } from "@/lib/cardano";
import {
  DOCUMENT_TYPE_LABELS,
  type ExportProof,
  type ProofStatus,
} from "@/types/export-proof";

export const MAX_DASHBOARD_SEARCH_LENGTH = 120;

export type DashboardStatusFilter = "all" | "anchored" | "draft" | "revoked";

export const DASHBOARD_STATUS_FILTERS: readonly {
  value: DashboardStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "anchored", label: "Anchored" },
  { value: "draft", label: "Draft" },
  { value: "revoked", label: "Revoked" },
] as const;

export interface ProofStatusMeta {
  label: string;
  badgeClassName: string;
  dotClassName: string;
}

export function getProofStatusMeta(status: ProofStatus): ProofStatusMeta {
  switch (status) {
    case "anchored":
      return {
        label: "Anchored",
        badgeClassName:
          "border-brand-accent-foreground/20 bg-brand-accent text-brand-accent-foreground font-semibold",
        dotClassName: "bg-brand-accent-foreground",
      };
    case "anchoring":
      return {
        label: "Anchoring",
        badgeClassName:
          "border-amber-600/30 bg-amber-100 text-amber-950 font-medium",
        dotClassName: "bg-amber-600",
      };
    case "draft":
      return {
        label: "Draft",
        badgeClassName:
          "border-border bg-secondary text-foreground font-medium",
        dotClassName: "bg-muted-foreground",
      };
    case "revoked":
      return {
        label: "Revoked",
        badgeClassName:
          "border-destructive/30 bg-destructive/10 text-destructive font-semibold",
        dotClassName: "bg-destructive",
      };
    case "failed":
      return {
        label: "Failed",
        badgeClassName:
          "border-destructive/30 bg-destructive/10 text-destructive font-medium",
        dotClassName: "bg-destructive",
      };
  }
}

export function hasValidCardanoTxHash(
  proof: Pick<ExportProof, "cardanoTxHash">
): boolean {
  return Boolean(
    proof.cardanoTxHash && isValidCardanoTxHash(proof.cardanoTxHash)
  );
}

export function isProofAnchoredOnChain(
  proof: Pick<ExportProof, "status" | "cardanoNetwork" | "cardanoTxHash">
): boolean {
  return (
    proof.status === "anchored" &&
    proof.cardanoNetwork === "preprod" &&
    hasValidCardanoTxHash(proof)
  );
}

/**
 * Builds the `GET /api/proofs` query URL for optional status filter and search text.
 */
export function buildProofsApiUrl(params: {
  status?: DashboardStatusFilter;
  q?: string;
}): string {
  const search = new URLSearchParams();
  if (params.status && params.status !== "all") {
    search.set("status", params.status);
  }
  const trimmedQuery = params.q?.trim().slice(0, MAX_DASHBOARD_SEARCH_LENGTH);
  if (trimmedQuery) {
    search.set("q", trimmedQuery);
  }
  const qs = search.toString();
  return qs ? `/api/proofs?${qs}` : "/api/proofs";
}

/**
 * Client-side filter helper covering all searchable proof metadata fields.
 */
export function filterProofs(
  proofs: readonly ExportProof[],
  status: DashboardStatusFilter,
  query: string
): ExportProof[] {
  const normalizedQuery = query
    .trim()
    .slice(0, MAX_DASHBOARD_SEARCH_LENGTH)
    .toLowerCase();

  return proofs.filter((proof) => {
    if (status !== "all" && proof.status !== status) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const documentLabel =
      DOCUMENT_TYPE_LABELS[proof.documentType]?.toLowerCase() ?? "";
    return (
      proof.proofCode.toLowerCase().includes(normalizedQuery) ||
      proof.buyerName.toLowerCase().includes(normalizedQuery) ||
      proof.buyerCountry.toLowerCase().includes(normalizedQuery) ||
      proof.documentReference.toLowerCase().includes(normalizedQuery) ||
      proof.fileName.toLowerCase().includes(normalizedQuery) ||
      proof.exporterName.toLowerCase().includes(normalizedQuery) ||
      documentLabel.includes(normalizedQuery) ||
      (proof.shipmentReference?.toLowerCase().includes(normalizedQuery) ??
        false) ||
      proof.sha256Hash.toLowerCase().includes(normalizedQuery) ||
      (proof.cardanoTxHash?.toLowerCase().includes(normalizedQuery) ?? false) ||
      (proof.notes?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });
}

export function formatProofDate(isoString: string | null): string {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}
