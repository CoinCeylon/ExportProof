"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  Link2,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatProofDate,
  getProofStatusMeta,
  hasValidCardanoTxHash,
} from "@/components/dashboard/dashboard-utils";
import { getCardanoscanTxUrl } from "@/lib/cardano";
import { formatShortHash } from "@/lib/hash";
import { getVerificationUrl } from "@/lib/qr";
import { DOCUMENT_TYPE_LABELS, type ExportProof } from "@/types/export-proof";

interface ProofsTableProps {
  proofs: ExportProof[];
  isLoading: boolean;
  hasError: boolean;
  hasActiveFilters: boolean;
  onRetry: () => void;
  onResetFilters: () => void;
  onOpenQr: (proof: ExportProof) => void;
}

interface CopiedState {
  key: string;
  label: string;
  error: string | null;
}

export function ProofsTable({
  proofs,
  isLoading,
  hasError,
  hasActiveFilters,
  onRetry,
  onResetFilters,
  onOpenQr,
}: ProofsTableProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedState, setCopiedState] = useState<CopiedState | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleCopy = async (key: string, label: string, text: string) => {
    clearTimer();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState({ key, label, error: null });
      timerRef.current = setTimeout(() => {
        setCopiedState(null);
        timerRef.current = null;
      }, 2000);
    } catch {
      setCopiedState({
        key,
        label,
        error: "Clipboard access was blocked in this browser.",
      });
      timerRef.current = setTimeout(() => {
        setCopiedState(null);
        timerRef.current = null;
      }, 4000);
    }
  };

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading export proofs"
        className="divide-y divide-border"
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-12 items-center gap-3 px-4 py-4"
          >
            <div className="col-span-2 h-4 animate-pulse rounded bg-muted" />
            <div className="col-span-2 space-y-1.5">
              <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
              <div className="h-3 w-3/5 animate-pulse rounded bg-muted" />
            </div>
            <div className="col-span-2 h-4 animate-pulse rounded bg-muted" />
            <div className="col-span-2 h-4 animate-pulse rounded bg-muted" />
            <div className="col-span-1 h-5 animate-pulse rounded bg-muted" />
            <div className="col-span-1 h-4 animate-pulse rounded bg-muted" />
            <div className="col-span-2 h-7 animate-pulse rounded bg-muted" />
          </div>
        ))}
        <span className="sr-only">Loading export proofs...</span>
      </div>
    );
  }

  if (hasError && proofs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <span className="flex size-11 items-center justify-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircle className="size-5" aria-hidden="true" />
        </span>
        <h3 className="mt-4 text-base font-semibold text-foreground">
          Unable to load export proofs right now
        </h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Your existing proof records could not be retrieved from the backend
          API. Retry the request or issue a new proof once the service is
          available.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Retry Loading
          </Button>
          <Link
            href="/issue"
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            Go to Issue Proof
          </Link>
        </div>
      </div>
    );
  }

  if (proofs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <span className="flex size-11 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
          <FilePlus2 className="size-5" aria-hidden="true" />
        </span>
        <h3 className="mt-4 text-base font-semibold text-foreground">
          {hasActiveFilters
            ? "No export proofs match your current filters"
            : "No export proofs issued yet"}
        </h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {hasActiveFilters
            ? "Try broadening your search query or switching back to the All status tab."
            : "Hash your first commercial invoice, certificate of origin, or packing list locally and anchor its SHA-256 fingerprint on Cardano Preprod."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetFilters}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset Filters
            </Button>
          ) : (
            <Link
              href="/issue"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              Issue First Export Proof
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <span className="sr-only" aria-live="polite">
        {copiedState && !copiedState.error
          ? `${copiedState.label} copied to clipboard.`
          : ""}
      </span>

      {copiedState?.error && (
        <div
          role="alert"
          className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive"
        >
          {copiedState.error}
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow className="bg-secondary/60 hover:bg-secondary/60">
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Proof Code
            </TableHead>
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Document
            </TableHead>
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Buyer &amp; Country
            </TableHead>
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              SHA-256
            </TableHead>
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Status
            </TableHead>
            <TableHead className="px-4 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Cardano Preprod Tx
            </TableHead>
            <TableHead className="px-4 text-right font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {proofs.map((proof) => {
            const normalizedCode = proof.proofCode.trim().toUpperCase();
            const statusMeta = getProofStatusMeta(proof.status);
            const hasTx = hasValidCardanoTxHash(proof);
            const hashCopyKey = `hash:${proof.id}`;
            const urlCopyKey = `url:${proof.id}`;
            const hashCopied =
              copiedState?.key === hashCopyKey && !copiedState.error;
            const urlCopied =
              copiedState?.key === urlCopyKey && !copiedState.error;
            const verifyPath = `/verify/${encodeURIComponent(normalizedCode)}`;
            const cardanoscanUrl =
              hasTx && proof.cardanoTxHash
                ? getCardanoscanTxUrl(proof.cardanoTxHash)
                : null;

            return (
              <TableRow key={proof.id} className="hover:bg-secondary/40">
                <TableCell className="px-4 py-3.5 align-top">
                  <div className="font-mono text-xs font-bold text-foreground">
                    {normalizedCode}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {formatProofDate(proof.anchoredAt ?? proof.createdAt)}
                  </div>
                </TableCell>

                <TableCell className="max-w-[240px] px-4 py-3.5 align-top whitespace-normal">
                  <div className="text-xs font-semibold text-foreground">
                    {DOCUMENT_TYPE_LABELS[proof.documentType]}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-foreground/80">
                    {proof.documentReference}
                  </div>
                  <div
                    className="mt-0.5 truncate text-[11px] text-muted-foreground"
                    title={proof.fileName}
                  >
                    {proof.fileName}
                  </div>
                </TableCell>

                <TableCell className="max-w-[180px] px-4 py-3.5 align-top whitespace-normal">
                  <div className="text-xs font-medium text-foreground">
                    {proof.buyerName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {proof.buyerCountry}
                  </div>
                </TableCell>

                <TableCell className="px-4 py-3.5 align-top">
                  <div className="flex items-center gap-1.5">
                    <code
                      className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground"
                      title={proof.sha256Hash}
                    >
                      {formatShortHash(proof.sha256Hash, 8, 6)}
                    </code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={
                        hashCopied
                          ? `Copied SHA-256 hash for ${normalizedCode}`
                          : `Copy SHA-256 hash for ${normalizedCode}`
                      }
                      onClick={() =>
                        handleCopy(
                          hashCopyKey,
                          `SHA-256 hash for ${normalizedCode}`,
                          proof.sha256Hash
                        )
                      }
                    >
                      {hashCopied ? (
                        <Check
                          className="size-3 text-emerald-700"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy
                          className="size-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </Button>
                  </div>
                </TableCell>

                <TableCell className="px-4 py-3.5 align-top">
                  <Badge
                    variant="outline"
                    className={statusMeta.badgeClassName}
                  >
                    <span
                      className={`size-1.5 rounded-full ${statusMeta.dotClassName}`}
                      aria-hidden="true"
                    />
                    {statusMeta.label}
                  </Badge>
                </TableCell>

                <TableCell className="px-4 py-3.5 align-top">
                  {cardanoscanUrl && proof.cardanoTxHash ? (
                    <a
                      href={cardanoscanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
                    >
                      {formatShortHash(proof.cardanoTxHash, 8, 6)}
                      <ExternalLink className="size-3" aria-hidden="true" />
                      <span className="sr-only">
                        {" "}
                        on Cardanoscan Preprod (opens in new tab)
                      </span>
                    </a>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground">
                      {proof.status === "anchoring"
                        ? "Pending tx"
                        : "Not anchored"}
                    </span>
                  )}
                </TableCell>

                <TableCell className="px-4 py-3.5 text-right align-top">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="swiss-interactive"
                      onClick={() => onOpenQr(proof)}
                      aria-label={`Open QR code modal for ${normalizedCode}`}
                    >
                      <QrCode className="size-3" aria-hidden="true" />
                      QR
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={
                        urlCopied
                          ? `Copied verification URL for ${normalizedCode}`
                          : `Copy verification URL for ${normalizedCode}`
                      }
                      onClick={() =>
                        handleCopy(
                          urlCopyKey,
                          `Verification URL for ${normalizedCode}`,
                          getVerificationUrl(
                            normalizedCode,
                            typeof window !== "undefined"
                              ? window.location.origin
                              : undefined
                          )
                        )
                      }
                    >
                      {urlCopied ? (
                        <Check
                          className="size-3 text-emerald-700"
                          aria-hidden="true"
                        />
                      ) : (
                        <Link2
                          className="size-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </Button>

                    <Link
                      href={verifyPath}
                      className={buttonVariants({
                        variant: "ghost",
                        size: "xs",
                      })}
                      aria-label={`Open public verification page for ${normalizedCode}`}
                    >
                      <ShieldCheck className="size-3" aria-hidden="true" />
                      Verify
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
