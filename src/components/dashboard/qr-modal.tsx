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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getProofStatusMeta,
  hasValidCardanoTxHash,
  isProofAnchoredOnChain,
} from "@/components/dashboard/dashboard-utils";
import { getCardanoscanTxUrl } from "@/lib/cardano";
import { formatShortHash } from "@/lib/hash";
import { generateProofQrDataUrl, getVerificationUrl } from "@/lib/qr";
import { DOCUMENT_TYPE_LABELS, type ExportProof } from "@/types/export-proof";

interface QrModalProps {
  proof: ExportProof | null;
  openSession: number;
  onClose: () => void;
}

export function QrModal({ proof, openSession, onClose }: QrModalProps) {
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const normalizedProofCode = proof ? proof.proofCode.trim().toUpperCase() : "";
  const qrSessionKey = normalizedProofCode
    ? `${openSession}:${normalizedProofCode}`
    : "";

  const [qrState, setQrState] = useState<{
    sessionKey: string;
    dataUrl: string | null;
    error: string | null;
    verificationUrl: string;
  }>({
    sessionKey: "",
    dataUrl: null,
    error: null,
    verificationUrl: "",
  });

  const [feedback, setFeedback] = useState<{
    sessionKey: string;
    copied: boolean;
    error: string | null;
  }>({
    sessionKey: "",
    copied: false,
    error: null,
  });

  const clearCopyTimer = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!qrSessionKey || !normalizedProofCode) return;

    let cancelled = false;
    const browserOrigin =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const resolvedUrl = getVerificationUrl(normalizedProofCode, browserOrigin);

    generateProofQrDataUrl(normalizedProofCode, browserOrigin)
      .then((url) => {
        if (!cancelled) {
          setQrState({
            sessionKey: qrSessionKey,
            dataUrl: url,
            error: null,
            verificationUrl: resolvedUrl,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({
            sessionKey: qrSessionKey,
            dataUrl: null,
            error: "Could not generate QR code for this verification link.",
            verificationUrl: resolvedUrl,
          });
        }
      });

    return () => {
      cancelled = true;
      clearCopyTimer();
    };
  }, [qrSessionKey, normalizedProofCode]);

  const isGenerating =
    Boolean(qrSessionKey) && qrState.sessionKey !== qrSessionKey;
  const qrDataUrl = isGenerating ? null : qrState.dataUrl;
  const qrError = isGenerating ? null : qrState.error;
  const verificationUrl =
    qrState.sessionKey === qrSessionKey ? qrState.verificationUrl : null;

  const copied = feedback.sessionKey === qrSessionKey && feedback.copied;
  const actionError =
    feedback.sessionKey === qrSessionKey ? feedback.error : null;

  const handleCopyUrl = async () => {
    if (!normalizedProofCode || !qrSessionKey) return;
    clearCopyTimer();

    const liveUrl = getVerificationUrl(
      normalizedProofCode,
      typeof window !== "undefined" ? window.location.origin : undefined
    );
    try {
      await navigator.clipboard.writeText(liveUrl);
      setFeedback({
        sessionKey: qrSessionKey,
        copied: true,
        error: null,
      });
      copyTimerRef.current = setTimeout(() => {
        setFeedback({
          sessionKey: qrSessionKey,
          copied: false,
          error: null,
        });
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setFeedback({
        sessionKey: qrSessionKey,
        copied: false,
        error: "Clipboard access was blocked. Copy the URL manually.",
      });
    }
  };

  const handleDownloadQr = () => {
    if (
      !qrDataUrl ||
      !qrDataUrl.startsWith("data:image/png;base64,") ||
      !normalizedProofCode ||
      !qrSessionKey
    ) {
      return;
    }
    clearCopyTimer();
    try {
      const safeCode = normalizedProofCode
        .replace(/[^A-Za-z0-9_-]/g, "")
        .slice(0, 40);
      const anchor = document.createElement("a");
      anchor.href = qrDataUrl;
      anchor.download = `ExportProof-${safeCode || "QR"}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setFeedback({
        sessionKey: qrSessionKey,
        copied: false,
        error: "Could not download the QR image in this browser.",
      });
    }
  };

  const isAnchored = proof ? isProofAnchoredOnChain(proof) : false;
  const hasTx = proof ? hasValidCardanoTxHash(proof) : false;
  const statusMeta = proof ? getProofStatusMeta(proof.status) : null;
  const verifyPath = normalizedProofCode
    ? `/verify/${encodeURIComponent(normalizedProofCode)}`
    : "/verify";
  const cardanoscanUrl =
    proof && hasTx && proof.cardanoTxHash
      ? getCardanoscanTxUrl(proof.cardanoTxHash)
      : null;

  return (
    <Dialog
      open={Boolean(proof)}
      onOpenChange={(open) => {
        if (!open) {
          clearCopyTimer();
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-lg border border-border bg-card p-5 ring-0 sm:max-w-lg">
        {proof && statusMeta && (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span className="flex size-7 items-center justify-center rounded-md border border-border bg-secondary">
                  <QrCode
                    className="size-4 text-foreground"
                    aria-hidden="true"
                  />
                </span>
                <DialogTitle className="font-mono text-base font-bold tracking-tight">
                  {normalizedProofCode}
                </DialogTitle>
                <Badge variant="outline" className={statusMeta.badgeClassName}>
                  <span
                    className={`size-1.5 rounded-full ${statusMeta.dotClassName}`}
                    aria-hidden="true"
                  />
                  {statusMeta.label}
                </Badge>
              </div>
              <DialogDescription>
                Share this QR code or verification link with{" "}
                <strong className="font-medium text-foreground">
                  {proof.buyerName}
                </strong>{" "}
                so they can verify document integrity without a wallet.
              </DialogDescription>
            </DialogHeader>

            {!isAnchored && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-950"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  {proof.status === "revoked"
                    ? "This proof is revoked. Buyers scanning this code will see an explicit Revoked alert."
                    : proof.status === "failed"
                      ? "Anchoring failed for this proof. Retry anchoring before sharing with your buyer."
                      : "This proof is not yet confirmed as anchored on Cardano Preprod. Complete anchoring before sharing for full on-chain verification."}
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-[176px_1fr]">
              <div className="flex flex-col items-center justify-center rounded-md border border-border bg-white p-3 text-[#171717]">
                {isGenerating ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex size-36 flex-col items-center justify-center gap-2 text-xs text-muted-foreground"
                  >
                    <Loader2
                      className="size-5 animate-spin"
                      aria-hidden="true"
                    />
                    Generating...
                  </div>
                ) : qrDataUrl ? (
                  <Image
                    src={qrDataUrl}
                    alt={`Verification QR code for ${normalizedProofCode}`}
                    width={144}
                    height={144}
                    unoptimized
                    className="size-36"
                  />
                ) : (
                  <div
                    role="alert"
                    className="flex size-36 items-center justify-center text-center text-xs text-destructive"
                  >
                    {qrError ?? "QR unavailable"}
                  </div>
                )}
                <span className="mt-1.5 font-mono text-[11px] font-semibold">
                  {normalizedProofCode}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <dl className="space-y-2">
                  <div>
                    <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                      Document
                    </dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {DOCUMENT_TYPE_LABELS[proof.documentType]} ·{" "}
                      <span className="font-mono">
                        {proof.documentReference}
                      </span>
                    </dd>
                    <dd
                      className="truncate text-muted-foreground"
                      title={proof.fileName}
                    >
                      {proof.fileName}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                      Buyer &amp; Destination
                    </dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {proof.buyerName} ({proof.buyerCountry})
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                      SHA-256 Fingerprint
                    </dt>
                    <dd
                      className="mt-0.5 font-mono text-foreground"
                      title={proof.sha256Hash}
                    >
                      {formatShortHash(proof.sha256Hash, 12, 10)}
                    </dd>
                  </div>
                </dl>

                <div className="rounded-md border border-border bg-background p-2.5">
                  <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                    Verification URL
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px] text-foreground select-all">
                    {verificationUrl ?? "Resolving verification URL..."}
                  </p>
                </div>

                <span className="sr-only" aria-live="polite">
                  {copied ? "Verification link copied to clipboard." : ""}
                </span>

                {actionError && (
                  <p role="alert" className="text-xs text-destructive">
                    {actionError}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="-mx-5 -mb-5 rounded-b-lg border-t border-border bg-secondary/60 px-5 py-3 sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" onClick={handleCopyUrl}>
                  {copied ? (
                    <>
                      <Check className="size-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copy Link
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
                  <Download className="size-3.5" aria-hidden="true" />
                  Download PNG
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={verifyPath}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Verify Page
                </Link>
                {cardanoscanUrl && (
                  <a
                    href={cardanoscanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Explorer
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">
                      {" "}
                      on Cardanoscan Preprod (opens in new tab)
                    </span>
                  </a>
                )}
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
