"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FileHashDropzone,
  type HashedFileInfo,
} from "@/components/issue/file-hash-dropzone";
import { createProofSchema } from "@/lib/validation";
import type { ApiResponse } from "@/types/api";
import {
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  type CreateProofInput,
  type DocumentType,
  type ExportProof,
} from "@/types/export-proof";

interface IssueProofFormProps {
  onProofCreated: (proof: ExportProof) => void;
}

type FieldErrorMap = Partial<Record<keyof CreateProofInput, string>>;

interface FormState {
  exporterName: string;
  buyerName: string;
  buyerCountry: string;
  documentType: DocumentType;
  documentReference: string;
  shipmentReference: string;
  notes: string;
}

const INITIAL_FORM_STATE: FormState = {
  exporterName: "",
  buyerName: "",
  buyerCountry: "",
  documentType: "commercial_invoice",
  documentReference: "",
  shipmentReference: "",
  notes: "",
};

export function IssueProofForm({ onProofCreated }: IssueProofFormProps) {
  const abortControllerRef = useRef<AbortController | null>(null);

  const [hashedFile, setHashedFile] = useState<HashedFileInfo | null>(null);
  const [isHashingFile, setIsHashingFile] = useState(false);
  const [form, setForm] = useState<FormState>(INITIAL_FORM_STATE);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const updateField = <K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (submitError) setSubmitError(null);
  };

  const handleFileChange = (nextFile: HashedFileInfo | null) => {
    setHashedFile(nextFile);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.sha256Hash;
      delete next.fileName;
      delete next.fileSizeBytes;
      delete next.fileMimeType;
      return next;
    });
    if (submitError) setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || isHashingFile) return;

    setSubmitError(null);

    const payload = {
      exporterName: form.exporterName.trim(),
      buyerName: form.buyerName.trim(),
      buyerCountry: form.buyerCountry.trim(),
      documentType: form.documentType,
      documentReference: form.documentReference.trim(),
      shipmentReference: form.shipmentReference.trim() || null,
      fileName: hashedFile?.fileName ?? "",
      fileSizeBytes: hashedFile?.fileSizeBytes ?? 0,
      fileMimeType: hashedFile?.fileMimeType ?? "",
      sha256Hash: hashedFile?.sha256Hash ?? "",
      notes: form.notes.trim() || null,
    };

    const parsed = createProofSchema.safeParse(payload);
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      const nextErrors: FieldErrorMap = {};
      for (const [key, messages] of Object.entries(flattened)) {
        if (messages && messages.length > 0) {
          nextErrors[key as keyof CreateProofInput] = messages[0];
        }
      }
      if (!hashedFile) {
        nextErrors.sha256Hash =
          "Select an export document to compute its SHA-256 fingerprint.";
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch("/api/proofs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
      });

      let json: ApiResponse<ExportProof> | null = null;
      try {
        json = (await response.json()) as ApiResponse<ExportProof>;
      } catch {
        json = null;
      }

      if (!response.ok || !json || !json.ok) {
        if (response.status === 501) {
          setSubmitError(
            "Proof persistence endpoint (POST /api/proofs) is not yet enabled on the backend. Once the Supabase API implementation is merged, draft proofs will be saved automatically."
          );
          return;
        }
        if (response.status === 503) {
          setSubmitError(
            json && !json.ok
              ? json.error.message
              : "Database service is currently unavailable. Please verify backend configuration and try again."
          );
          return;
        }

        if (
          response.status === 400 &&
          json &&
          !json.ok &&
          json.error.details &&
          typeof json.error.details === "object" &&
          "fieldErrors" in json.error.details
        ) {
          const serverFieldErrors = (
            json.error.details as {
              fieldErrors?: Record<string, string[] | undefined>;
            }
          ).fieldErrors;
          if (serverFieldErrors) {
            const mapped: FieldErrorMap = {};
            for (const [key, msgs] of Object.entries(serverFieldErrors)) {
              if (msgs && msgs.length > 0) {
                mapped[key as keyof CreateProofInput] = msgs[0];
              }
            }
            setFieldErrors(mapped);
          }
        }

        setSubmitError(
          json && !json.ok
            ? json.error.message
            : `Failed to register export proof (HTTP ${response.status}).`
        );
        return;
      }

      onProofCreated(json.data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setSubmitError(
        "Network error while contacting /api/proofs. Verify the server is reachable and try again."
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Step 1 — Hash Document &amp; Register Metadata</CardTitle>
        <CardDescription>
          Compute your document&apos;s SHA-256 fingerprint locally and enter
          non-sensitive export details to generate a draft proof code.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <FileHashDropzone
            value={hashedFile}
            onChange={handleFileChange}
            onHashingChange={setIsHashingFile}
            disabled={isSubmitting}
            error={
              fieldErrors.sha256Hash ??
              fieldErrors.fileName ??
              fieldErrors.fileSizeBytes ??
              fieldErrors.fileMimeType
            }
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exporterName">
                Exporter Company Name{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="exporterName"
                name="exporterName"
                placeholder="Lanka Loom Apparel Exports (Pvt) Ltd"
                value={form.exporterName}
                onChange={(e) => updateField("exporterName", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.exporterName)}
                aria-describedby={
                  fieldErrors.exporterName ? "exporterName-error" : undefined
                }
                maxLength={120}
                required
              />
              {fieldErrors.exporterName && (
                <p id="exporterName-error" className="text-xs text-destructive">
                  {fieldErrors.exporterName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="documentType">
                Document Type{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <select
                id="documentType"
                name="documentType"
                value={form.documentType}
                onChange={(e) =>
                  updateField("documentType", e.target.value as DocumentType)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.documentType)}
                aria-describedby={
                  fieldErrors.documentType ? "documentType-error" : undefined
                }
                className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
              >
                {DOCUMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {DOCUMENT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
              {fieldErrors.documentType && (
                <p id="documentType-error" className="text-xs text-destructive">
                  {fieldErrors.documentType}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="buyerName">
                International Buyer Name{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="buyerName"
                name="buyerName"
                placeholder="Nordic Apparel Imports GmbH"
                value={form.buyerName}
                onChange={(e) => updateField("buyerName", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.buyerName)}
                aria-describedby={
                  fieldErrors.buyerName ? "buyerName-error" : undefined
                }
                maxLength={120}
                required
              />
              {fieldErrors.buyerName && (
                <p id="buyerName-error" className="text-xs text-destructive">
                  {fieldErrors.buyerName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="buyerCountry">
                Buyer Destination Country{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="buyerCountry"
                name="buyerCountry"
                placeholder="Germany"
                value={form.buyerCountry}
                onChange={(e) => updateField("buyerCountry", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.buyerCountry)}
                aria-describedby={
                  fieldErrors.buyerCountry ? "buyerCountry-error" : undefined
                }
                maxLength={80}
                required
              />
              {fieldErrors.buyerCountry && (
                <p id="buyerCountry-error" className="text-xs text-destructive">
                  {fieldErrors.buyerCountry}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="documentReference">
                Document Reference No.{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="documentReference"
                name="documentReference"
                placeholder="INV-2026-0842"
                value={form.documentReference}
                onChange={(e) =>
                  updateField("documentReference", e.target.value)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.documentReference)}
                aria-describedby={
                  fieldErrors.documentReference
                    ? "documentReference-error"
                    : undefined
                }
                maxLength={64}
                required
              />
              {fieldErrors.documentReference && (
                <p
                  id="documentReference-error"
                  className="text-xs text-destructive"
                >
                  {fieldErrors.documentReference}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shipmentReference">
                Shipment / Container Ref.{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <Input
                id="shipmentReference"
                name="shipmentReference"
                placeholder="SHP-CMB-HAM-092"
                value={form.shipmentReference}
                onChange={(e) =>
                  updateField("shipmentReference", e.target.value)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.shipmentReference)}
                aria-describedby={
                  fieldErrors.shipmentReference
                    ? "shipmentReference-error"
                    : undefined
                }
                maxLength={64}
              />
              {fieldErrors.shipmentReference && (
                <p
                  id="shipmentReference-error"
                  className="text-xs text-destructive"
                >
                  {fieldErrors.shipmentReference}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="notes">
                Non-Sensitive Notes{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <span className="text-xs text-muted-foreground">
                {form.notes.length}/500
              </span>
            </div>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={500}
              disabled={isSubmitting}
              placeholder="Optional public context (e.g., Q4 knitwear dispatch). Do not include confidential unit prices or commercial clauses."
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              aria-invalid={Boolean(fieldErrors.notes)}
              aria-describedby={fieldErrors.notes ? "notes-error" : undefined}
              className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
            />
            {fieldErrors.notes && (
              <p id="notes-error" className="text-xs text-destructive">
                {fieldErrors.notes}
              </p>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              Creates a draft proof first, then proceeds to Cardano Preprod
              anchoring.
            </p>
            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting || isHashingFile || !hashedFile}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Registering Draft Proof...
                </>
              ) : (
                <>
                  Create Draft Proof
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
