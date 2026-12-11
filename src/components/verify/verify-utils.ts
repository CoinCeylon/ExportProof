import { normalizeSha256Hex } from "@/lib/hash";
import {
  cardanoTxHashSchema,
  proofCodeSchema,
  sha256Schema,
} from "@/lib/validation";
import type {
  ProofDetailResponse,
  VerifyProofRequest,
  VerifyProofResponse,
} from "@/types/api";
import type { VerificationResult } from "@/types/export-proof";

export type VerifyLookupMode = "proofCode" | "file" | "txHash";

export interface VerificationOutcomeMeta {
  title: string;
  badgeLabel: string;
  containerClassName: string;
  badgeClassName: string;
  accentBarClassName: string;
}

export function getVerificationOutcomeMeta(
  result: VerificationResult
): VerificationOutcomeMeta {
  switch (result) {
    case "verified":
      return {
        title: "Verified on Cardano Preprod",
        badgeLabel: "VERIFIED",
        containerClassName:
          "border-emerald-600/40 bg-emerald-50/70 text-foreground",
        badgeClassName:
          "border-emerald-700/30 bg-brand-accent text-brand-accent-foreground font-semibold",
        accentBarClassName: "bg-emerald-600",
      };
    case "mismatch":
      return {
        title: "Tamper Alert — Hash Mismatch",
        badgeLabel: "TAMPERED / MISMATCH",
        containerClassName:
          "border-destructive/50 bg-destructive/5 text-foreground",
        badgeClassName:
          "border-destructive/40 bg-destructive text-white font-semibold",
        accentBarClassName: "bg-destructive",
      };
    case "revoked":
      return {
        title: "Proof Revoked by Exporter",
        badgeLabel: "REVOKED",
        containerClassName:
          "border-amber-600/50 bg-amber-50/80 text-foreground",
        badgeClassName:
          "border-amber-700/30 bg-amber-200 text-amber-950 font-semibold",
        accentBarClassName: "bg-amber-600",
      };
    case "unanchored":
      return {
        title: "Not Yet Anchored on Cardano Preprod",
        badgeLabel: "UNANCHORED",
        containerClassName:
          "border-amber-600/40 bg-amber-50/60 text-foreground",
        badgeClassName:
          "border-amber-700/30 bg-amber-100 text-amber-950 font-medium",
        accentBarClassName: "bg-amber-500",
      };
    case "not_found":
      return {
        title: "No Matching Export Proof Found",
        badgeLabel: "NOT FOUND",
        containerClassName: "border-border bg-card text-foreground",
        badgeClassName:
          "border-border bg-secondary text-foreground font-medium",
        accentBarClassName: "bg-muted-foreground",
      };
  }
}

export function formatVerifyTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  const sec = String(date.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${sec} UTC`;
}

export type BuildVerifyRequestResult =
  | { ok: true; payload: VerifyProofRequest }
  | { ok: false; error: string };

export function buildVerifyLookupRequest(
  mode: VerifyLookupMode,
  rawInput: string,
  hashedFileHash?: string | null
): BuildVerifyRequestResult {
  if (mode === "proofCode") {
    const parsed = proofCodeSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Enter a valid Proof Code (for example, EP-2026-0001).",
      };
    }
    return {
      ok: true,
      payload: {
        proofCode: parsed.data,
        ...(hashedFileHash
          ? { sha256Hash: normalizeSha256Hex(hashedFileHash) }
          : {}),
      },
    };
  }

  if (mode === "txHash") {
    const parsed = cardanoTxHashSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error:
          "Enter a valid 64-character hexadecimal Cardano Preprod transaction hash.",
      };
    }
    return {
      ok: true,
      payload: {
        txHash: parsed.data,
        ...(hashedFileHash
          ? { sha256Hash: normalizeSha256Hex(hashedFileHash) }
          : {}),
      },
    };
  }

  if (!hashedFileHash) {
    return {
      ok: false,
      error: "Drop or select an export document (PDF or image) to compute its SHA-256 fingerprint.",
    };
  }

  const parsedHash = sha256Schema.safeParse(hashedFileHash);
  if (!parsedHash.success) {
    return {
      ok: false,
      error: "Computed file fingerprint is not a valid 64-character SHA-256 digest.",
    };
  }

  return {
    ok: true,
    payload: { sha256Hash: parsedHash.data },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractApiErrorMessage(
  json: unknown,
  fallback: string
): string {
  if (isPlainObject(json) && isPlainObject(json.error)) {
    const message = json.error.message;
    if (typeof message === "string" && message.trim().length > 0) {
      return message;
    }
  }
  return fallback;
}

export function parseVerifyApiResponse(
  ok: boolean,
  json: unknown
): { ok: true; data: VerifyProofResponse } | { ok: false; error: string } {
  if (!ok || !isPlainObject(json) || json.ok !== true || !isPlainObject(json.data)) {
    return {
      ok: false,
      error: extractApiErrorMessage(
        json,
        "Unable to verify export proof at this time."
      ),
    };
  }
  return {
    ok: true,
    data: json.data as unknown as VerifyProofResponse,
  };
}

export function parseProofDetailApiResponse(
  ok: boolean,
  status: number,
  json: unknown
):
  | { ok: true; data: ProofDetailResponse }
  | { ok: false; error: string; notFound: boolean } {
  if (!ok || !isPlainObject(json) || json.ok !== true || !isPlainObject(json.data)) {
    return {
      ok: false,
      notFound: status === 404,
      error: extractApiErrorMessage(
        json,
        status === 404
          ? "No export proof record was found for this code."
          : "Unable to load export proof details."
      ),
    };
  }
  return {
    ok: true,
    data: json.data as unknown as ProofDetailResponse,
  };
}
