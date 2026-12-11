"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCardanoscanTxUrl, isValidCardanoTxHash } from "@/lib/cardano";
import { formatShortHash } from "@/lib/hash";
import { generateProofQrDataUrl, getVerificationUrl } from "@/lib/qr";
import { DOCUMENT_TYPE_LABELS, type ExportProof } from "@/types/export-proof";

interface QrShareCardProps {
  proof: ExportProof;
}

export function QrShareCard({ proof }: QrShareCardProps) {
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [qrState, setQrState] = useState<{
    proofCode: string;
    dataUrl: string | null;
    error: string | null;
    verificationUrl: string;
  }>(() => ({
    proofCode: "",
    dataUrl: null,
    error: null,
    verificationUrl: getVerificationUrl(proof.proofCode),
  }));
  const [copyFeedback, setCopyFeedback] = useState<{
    proofCode: string;
    copied: boolean;
    error: string | null;
  }>({
    proofCode: "",
    copied: false,
    error: null,
  });

  const normalizedProofCode = proof.proofCode.trim().toUpperCase();
  const isGenerating = qrState.proofCode !== normalizedProofCode;
  const qrDataUrl = isGenerating ? null : qrState.dataUrl;
  const qrError = isGenerating ? null : qrState.error;
  const verificationUrl =
    qrState.proofCode === normalizedProofCode
      ? qrState.verificationUrl
      : getVerificationUrl(normalizedProofCode);

  const copiedUrl =
    copyFeedback.proofCode === normalizedProofCode && copyFeedback.copied;
  const actionError =
    copyFeedback.proofCode === normalizedProofCode ? copyFeedback.error : null;

  const verifyPath = `/verify/${encodeURIComponent(normalizedProofCode)}`;
  const hasRealTxHash = Boolean(
    proof.cardanoTxHash && isValidCardanoTxHash(proof.cardanoTxHash)
  );
  const cardanoscanUrl =
    hasRealTxHash && proof.cardanoTxHash
      ? getCardanoscanTxUrl(proof.cardanoTxHash)
      : null;

  useEffect(() => {
    let cancelled = false;
    const browserOrigin =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const resolvedUrl = getVerificationUrl(normalizedProofCode, browserOrigin);

    generateProofQrDataUrl(normalizedProofCode, browserOrigin)
      .then((url) => {
        if (!cancelled) {
          setQrState({
            proofCode: normalizedProofCode,
            dataUrl: url,
            error: null,
            verificationUrl: resolvedUrl,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({
            proofCode: normalizedProofCode,
            dataUrl: null,
            error: "Could not generate QR code for this verification link.",
            verificationUrl: resolvedUrl,
          });
        }
      });

    return () => {
      cancelled = true;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [normalizedProofCode]);

  const handleCopyLink = async () => {
    const liveUrl = getVerificationUrl(
      normalizedProofCode,
      typeof window !== "undefined" ? window.location.origin : undefined
    );
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopyFeedback({
        proofCode: normalizedProofCode,
        copied: true,
        error: null,
      });
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopyFeedback({
          proofCode: normalizedProofCode,
          copied: false,
          error: null,
        });
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopyFeedback({
        proofCode: normalizedProofCode,
        copied: false,
        error: "Clipboard blocked. Copy the URL from the box below.",
      });
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    try {
      const safeCode = normalizedProofCode.replace(/[^A-Za-z0-9_-]/g, "");
      const anchor = document.createElement("a");
      anchor.href = qrDataUrl;
      anchor.download = `ExportProof-${safeCode || "QR"}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setCopyFeedback({
        proofCode: normalizedProofCode,
        copied: false,
        error: "Could not download the QR image in this browser.",
      });
    }
  };

  const isAnchored = proof.status === "anchored" && hasRealTxHash;

  const statusNotice =
    proof.status === "revoked"
      ? "This proof has been revoked. Buyers scanning this QR code will see a Revoked warning."
      : proof.status === "failed"
        ? "Anchoring failed for this proof. Retry anchoring in Step 2 before sharing with your buyer."
        : proof.status === "anchored" && !hasRealTxHash
          ? "This proof is missing a valid Cardano Preprod transaction hash. Complete Step 2 before sharing."
          : `This proof is currently in "${proof.status}" status and has not been anchored on Cardano Preprod yet. Complete Step 2 before sending to your buyer for full on-chain verification.`;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <QrCode className="size-5 text-primary" />
            Step 3 — Share Buyer Verification Proof
          </CardTitle>
          <Badge
            variant={
              isAnchored
                ? "default"
                : proof.status === "revoked" || proof.status === "failed"
                  ? "destructive"
                  : "secondary"
            }
          >
            {isAnchored ? "Anchored & Ready" : `Status: ${proof.status}`}
          </Badge>
        </div>
        <CardDescription>
          Attach this QR code or verification link to your commercial email or
          shipping pack so your buyer can independently check document integrity
          without a wallet.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {!isAnchored && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <p>{statusNotice}</p>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-4 text-slate-900">
            {isGenerating ? (
              <div
                role="status"
                aria-live="polite"
                className="flex size-44 flex-col items-center justify-center gap-2 text-xs text-slate-500"
              >
                <Loader2 className="size-6 animate-spin" />
                Generating QR...
              </div>
            ) : qrDataUrl ? (
              <Image
                src={qrDataUrl}
                alt={`QR code for ExportProof ${normalizedProofCode}`}
                width={176}
                height={176}
                unoptimized
                className="size-44 rounded"
              />
            ) : (
              <div
                role="alert"
                className="flex size-44 items-center justify-center text-center text-xs text-destructive"
              >
                {qrError ?? "QR unavailable"}
              </div>
            )}
            <span className="mt-2 font-mono text-xs font-semibold tracking-wide">
              {normalizedProofCode}
            </span>
          </div>

          <div className="space-y-4">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Document Type</dt>
                <dd className="font-medium text-foreground">
                  {DOCUMENT_TYPE_LABELS[proof.documentType]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Reference No.</dt>
                <dd className="font-mono font-medium text-foreground">
                  {proof.documentReference}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Buyer</dt>
                <dd className="font-medium text-foreground">
                  {proof.buyerName} ({proof.buyerCountry})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">SHA-256 Hash</dt>
                <dd
                  className="font-mono text-xs text-foreground"
                  title={proof.sha256Hash}
                >
                  {formatShortHash(proof.sha256Hash)}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-xs font-medium text-muted-foreground">
                Public Buyer Verification URL
              </p>
              <p className="mt-1 break-all font-mono text-xs text-foreground select-all">
                {verificationUrl}
              </p>
            </div>

            {actionError && (
              <p role="alert" className="text-xs text-destructive">
                {actionError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleCopyLink}
              >
                {copiedUrl ? (
                  <>
                    <Check className="size-3.5" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    Copy Verification Link
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!qrDataUrl}
                onClick={handleDownloadQr}
              >
                <Download className="size-3.5" />
                Download QR PNG
              </Button>

              <Link
                href={verifyPath}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ShieldCheck className="size-3.5" />
                Open Verification Page
              </Link>

              {cardanoscanUrl && (
                <a
                  href={cardanoscanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  Cardanoscan Preprod
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
