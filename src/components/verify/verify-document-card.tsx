"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  History,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
} from "lucide-react";
import { getProofStatusMeta } from "@/components/dashboard/dashboard-utils";
import {
  FileHashDropzone,
  formatFileSize,
  type HashedFileInfo,
} from "@/components/issue/file-hash-dropzone";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VerificationResultBanner } from "@/components/verify/verification-result-banner";
import {
  buildVerifyLookupRequest,
  formatVerifyTimestamp,
  getVerificationOutcomeMeta,
  parseProofDetailApiResponse,
  parseVerifyApiResponse,
  type VerifyLookupMode,
} from "@/components/verify/verify-utils";
import { getCardanoscanTxUrl } from "@/lib/cardano";
import { formatShortHash } from "@/lib/hash";
import type { ProofDetailResponse, VerifyProofResponse } from "@/types/api";
import {
  DOCUMENT_TYPE_LABELS,
  type ExportProof,
  type VerificationEvent,
} from "@/types/export-proof";

interface VerifyDocumentCardProps {
  /** Present on `/verify/[proofId]` QR landing page; omitted on `/verify` lookup page. */
  proofId?: string;
}

function ProofMetadataSummary({ proof }: { proof: ExportProof }) {
  const statusMeta = getProofStatusMeta(proof.status);
  const explorerUrl = proof.cardanoTxHash
    ? getCardanoscanTxUrl(proof.cardanoTxHash)
    : null;

  return (
    <Card>
      <CardHeader className="border-b border-border/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Issued Export Proof
            </p>
            <CardTitle className="mt-1 font-mono text-xl tracking-tight">
              {proof.proofCode}
            </CardTitle>
          </div>
          <Badge variant="outline" className={statusMeta.badgeClassName}>
            <span
              className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${statusMeta.dotClassName}`}
            />
            {statusMeta.label}
          </Badge>
        </div>
        <CardDescription>
          {DOCUMENT_TYPE_LABELS[proof.documentType]} • Ref:{" "}
          <span className="font-mono text-foreground">
            {proof.documentReference}
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Exporter</p>
          <p className="mt-0.5 text-sm font-medium">{proof.exporterName}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Buyer &amp; Destination</p>
          <p className="mt-0.5 text-sm font-medium">
            {proof.buyerName} ({proof.buyerCountry})
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Original File</p>
          <p className="mt-0.5 text-sm">
            {proof.fileName}{" "}
            <span className="text-xs text-muted-foreground">
              ({formatFileSize(proof.fileSizeBytes)})
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Shipment Reference</p>
          <p className="mt-0.5 font-mono text-sm">
            {proof.shipmentReference || "—"}
          </p>
        </div>

        <div className="sm:col-span-2 rounded-md border border-border bg-muted/40 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            Expected SHA-256 Document Fingerprint
          </p>
          <p className="mt-1 break-all font-mono text-xs text-foreground">
            {proof.sha256Hash}
          </p>
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background p-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              Cardano Preprod Transaction
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-foreground">
              {proof.cardanoTxHash ?? "Not yet anchored on-chain"}
            </p>
          </div>
          {explorerUrl && (
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Cardanoscan Preprod
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function RecentVerificationsList({
  events,
}: {
  events: VerificationEvent[];
}) {
  if (events.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-base">Recent Verification Activity</CardTitle>
        </div>
        <CardDescription>
          Audit log of recent buyer verification checks for this proof.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border text-sm">
          {events.map((event) => {
            const meta = getVerificationOutcomeMeta(event.result);
            return (
              <li
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={meta.badgeClassName}>
                    {meta.badgeLabel}
                  </Badge>
                  {event.submittedHash && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Hash: {formatShortHash(event.submittedHash, 10, 8)}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {formatVerifyTimestamp(event.verifiedAt)}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export function VerifyDocumentCard({ proofId }: VerifyDocumentCardProps) {
  const isDetailMode = Boolean(proofId);

  // Detail mode state (`/verify/[proofId]`)
  const [detailLoading, setDetailLoading] = useState(isDetailMode);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState(false);
  const [proofDetail, setProofDetail] = useState<ProofDetailResponse | null>(null);

  // Standalone lookup mode state (`/verify`)
  const [lookupMode, setLookupMode] = useState<VerifyLookupMode>("proofCode");
  const [proofCodeInput, setProofCodeInput] = useState("");
  const [txHashInput, setTxHashInput] = useState("");

  // Shared file hashing & verification result state
  const [hashedFile, setHashedFile] = useState<HashedFileInfo | null>(null);
  const [isHashing, setIsHashing] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyProofResponse | null>(
    null
  );

  const verifyAbortRef = useRef<AbortController | null>(null);
  const verifySeqRef = useRef(0);

  // Load proof detail on `/verify/[proofId]`
  useEffect(() => {
    if (!proofId) return;

    const controller = new AbortController();

    async function loadProofDetail(targetProofId: string) {
      try {
        const res = await fetch(
          `/api/proofs/${encodeURIComponent(targetProofId)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        let json: unknown = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }

        if (controller.signal.aborted) return;

        const parsed = parseProofDetailApiResponse(res.ok, res.status, json);
        if (!parsed.ok) {
          setDetailNotFound(parsed.notFound);
          setDetailError(parsed.error);
          setProofDetail(null);
        } else {
          setDetailNotFound(false);
          setDetailError(null);
          setProofDetail(parsed.data);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        setDetailError("Network error while loading export proof details.");
      } finally {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      }
    }

    void loadProofDetail(proofId);

    return () => {
      controller.abort();
    };
  }, [proofId]);

  useEffect(() => {
    return () => {
      verifyAbortRef.current?.abort();
    };
  }, []);

  const runVerification = useCallback(
    async (payload: {
      proofCode?: string;
      txHash?: string;
      sha256Hash?: string;
    }) => {
      verifyAbortRef.current?.abort();
      const controller = new AbortController();
      verifyAbortRef.current = controller;
      const requestSeq = ++verifySeqRef.current;

      setIsVerifying(true);
      setVerifyError(null);

      try {
        const res = await fetch("/api/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store",
          signal: controller.signal,
        });

        let json: unknown = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }

        if (requestSeq !== verifySeqRef.current) return;

        const parsed = parseVerifyApiResponse(res.ok, json);
        if (!parsed.ok) {
          setVerifyError(parsed.error);
          setVerifyResult(null);
          return;
        }

        setVerifyResult(parsed.data);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (requestSeq !== verifySeqRef.current) return;
        setVerifyError(
          "Unable to reach verification service. Please check your connection and try again."
        );
      } finally {
        if (requestSeq === verifySeqRef.current && !controller.signal.aborted) {
          setIsVerifying(false);
        }
      }
    },
    []
  );

  // Auto-verify as soon as buyer drops/hashes a PDF on `/verify/[proofId]`
  const handleDetailFileChange = useCallback(
    (fileInfo: HashedFileInfo | null) => {
      setHashedFile(fileInfo);
      setVerifyError(null);
      if (!fileInfo || !proofDetail?.proof) {
        setVerifyResult(null);
        return;
      }
      void runVerification({
        proofCode: proofDetail.proof.proofCode,
        sha256Hash: fileInfo.sha256Hash,
      });
    },
    [proofDetail, runVerification]
  );

  const handleStandaloneSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setVerifyError(null);

      const rawInput =
        lookupMode === "proofCode"
          ? proofCodeInput
          : lookupMode === "txHash"
            ? txHashInput
            : "";

      const built = buildVerifyLookupRequest(
        lookupMode,
        rawInput,
        hashedFile?.sha256Hash ?? null
      );

      if (!built.ok) {
        setVerifyError(built.error);
        return;
      }

      void runVerification(built.payload);
    },
    [lookupMode, proofCodeInput, txHashInput, hashedFile, runVerification]
  );

  // Render `/verify/[proofId]` mode
  if (isDetailMode) {
    if (detailLoading) {
      return (
        <Card>
          <CardContent className="flex items-center gap-3 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-foreground" />
            Loading export proof record and Cardano Preprod anchor details...
          </CardContent>
        </Card>
      );
    }

    if (detailError || !proofDetail) {
      return (
        <Card className="border-destructive/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <CardTitle>
                {detailNotFound ? "Export Proof Not Found" : "Unable to Load Proof"}
              </CardTitle>
            </div>
            <CardDescription>{detailError}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/verify"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Go to Verification Lookup
            </Link>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-foreground" />
          <span>
            <strong>Zero-wallet buyer check:</strong> Your PDF is hashed locally
            in your browser and is never uploaded to any server or blockchain.
          </span>
        </div>

        <ProofMetadataSummary proof={proofDetail.proof} />

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileSearch className="h-5 w-5" />
                  Verify Your Copy (Drop PDF Here)
                </CardTitle>
                <CardDescription className="mt-1">
                  Drop the document you received from the exporter. We will
                  compare its SHA-256 fingerprint against{" "}
                  <span className="font-mono text-foreground">
                    {proofDetail.proof.proofCode}
                  </span>{" "}
                  and live Cardano Preprod metadata.
                </CardDescription>
              </div>
              {hashedFile && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isVerifying || isHashing}
                  onClick={() =>
                    void runVerification({
                      proofCode: proofDetail.proof.proofCode,
                      sha256Hash: hashedFile.sha256Hash,
                    })
                  }
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    "Re-verify on Cardano"
                  )}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <FileHashDropzone
              value={hashedFile}
              onChange={handleDetailFileChange}
              onHashingChange={setIsHashing}
              disabled={isVerifying}
            />

            {isVerifying && (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-foreground" />
                Cross-checking fingerprint against Supabase and live Cardano
                Preprod Blockfrost metadata...
              </div>
            )}

            {verifyError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            {verifyResult && (
              <VerificationResultBanner
                response={verifyResult}
                submittedHash={hashedFile?.sha256Hash ?? null}
                submittedFileName={hashedFile?.fileName ?? null}
              />
            )}
          </CardContent>
        </Card>

        <RecentVerificationsList events={proofDetail.recentVerifications} />
      </div>
    );
  }

  // Render `/verify` standalone lookup mode
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 text-foreground" />
        <span>
          <strong>No wallet or login required.</strong> Verify by Proof Code,
          direct document drop (local SHA-256), or Cardano Preprod Tx Hash.
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lookup &amp; Document Integrity Check</CardTitle>
          <CardDescription>
            Select a verification method below. Uploaded files are fingerprinted
            locally in your browser and never leave your device.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleStandaloneSubmit} className="space-y-5">
            <Tabs
              value={lookupMode}
              onValueChange={(nextValue) => {
                setLookupMode(nextValue as VerifyLookupMode);
                setVerifyError(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="proofCode">Proof Code</TabsTrigger>
                <TabsTrigger value="file">Drop PDF / File</TabsTrigger>
                <TabsTrigger value="txHash">Cardano Tx Hash</TabsTrigger>
              </TabsList>

              <TabsContent value="proofCode" className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="verify-proof-code">Export Proof Code</Label>
                  <Input
                    id="verify-proof-code"
                    value={proofCodeInput}
                    onChange={(e) => setProofCodeInput(e.target.value)}
                    placeholder="EP-2026-0001"
                    className="font-mono uppercase"
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">
                    Found on the exporter&apos;s QR code or verification link.
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="file" className="mt-4 space-y-3">
                <FileHashDropzone
                  value={hashedFile}
                  onChange={(fileInfo) => {
                    setHashedFile(fileInfo);
                    setVerifyError(null);
                  }}
                  onHashingChange={setIsHashing}
                  disabled={isVerifying}
                />
              </TabsContent>

              <TabsContent value="txHash" className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="verify-tx-hash">
                    Cardano Preprod Transaction Hash
                  </Label>
                  <Input
                    id="verify-tx-hash"
                    value={txHashInput}
                    onChange={(e) => setTxHashInput(e.target.value)}
                    placeholder="64-character hexadecimal transaction hash"
                    className="font-mono"
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">
                    Checks both the issued proof record and Cardano Preprod
                    label 84720 metadata.
                  </p>
                </div>
              </TabsContent>
            </Tabs>

            {verifyError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="submit"
                disabled={isVerifying || isHashing}
                className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Verifying on Cardano Preprod...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-4 w-4" />
                    Verify Export Proof
                  </>
                )}
              </Button>
              {lookupMode === "proofCode" && proofCodeInput.trim() && (
                <Link
                  href={`/verify/${encodeURIComponent(proofCodeInput.trim().toUpperCase())}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Open Direct Proof Page
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {verifyResult && (
        <div className="space-y-4">
          <VerificationResultBanner
            response={verifyResult}
            submittedHash={hashedFile?.sha256Hash ?? null}
            submittedFileName={hashedFile?.fileName ?? null}
          />

          {verifyResult.proof && (
            <div className="space-y-3">
              <ProofMetadataSummary proof={verifyResult.proof} />
              <div className="flex justify-end">
                <Link
                  href={`/verify/${encodeURIComponent(verifyResult.proof.proofCode)}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Open Full Verification &amp; PDF Drop Page
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
