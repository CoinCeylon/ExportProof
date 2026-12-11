import { z } from "zod";
import { DOCUMENT_TYPES, PROOF_STATUSES } from "@/types/export-proof";

export const sha256Schema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, "Must be a valid 64-character SHA-256 hex digest");

export const cardanoTxHashSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, "Must be a valid 64-character Cardano transaction hash");

export const proofCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^EP-[A-Z0-9-]{4,32}$/,
    "Proof code must follow format EP-YYYY-XXXX (e.g. EP-2026-0001)"
  );

export const createProofSchema = z.object({
  exporterName: z.string().trim().min(2, "Exporter name is required").max(120),
  buyerName: z.string().trim().min(2, "Buyer name is required").max(120),
  buyerCountry: z.string().trim().min(2, "Buyer country is required").max(80),
  documentType: z.enum(DOCUMENT_TYPES),
  documentReference: z
    .string()
    .trim()
    .min(2, "Document reference is required")
    .max(64),
  shipmentReference: z.string().trim().max(64).optional().nullable(),
  fileName: z.string().trim().min(1, "File name is required").max(255),
  fileSizeBytes: z.number().int().positive("File size must be positive"),
  fileMimeType: z.string().trim().min(1).max(120),
  sha256Hash: sha256Schema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateProofAnchorSchema = z.object({
  status: z.enum(PROOF_STATUSES),
  cardanoTxHash: cardanoTxHashSchema.optional().nullable(),
  cardanoBlockHeight: z.number().int().nonnegative().optional().nullable(),
  cardanoSlot: z.number().int().nonnegative().optional().nullable(),
  anchoredAt: z.string().datetime().optional().nullable(),
});

export const verifyProofSchema = z
  .object({
    proofCode: proofCodeSchema.optional(),
    sha256Hash: sha256Schema.optional(),
    txHash: cardanoTxHashSchema.optional(),
  })
  .refine(
    (data) => Boolean(data.proofCode || data.sha256Hash || data.txHash),
    {
      message: "Provide at least one of proofCode, sha256Hash, or txHash",
    }
  );
