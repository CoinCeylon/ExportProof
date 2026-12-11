"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  SearchX,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  formatVerifyTimestamp,
  getVerificationOutcomeMeta,
} from "@/components/verify/verify-utils";
import type { VerifyProofResponse } from "@/types/api";
import type { VerificationResult } from "@/types/export-proof";

interface VerificationResultBannerProps {
  response: VerifyProofResponse;
  submittedHash?: string | null;
  submittedFileName?: string | null;
}

function renderResultIcon(result: VerificationResult) {
  switch (result) {
    case "verified":
      return <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />;
    case "mismatch":
      return <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" />;
    case "revoked":
      return <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />;
    case "unanchored":
      return <Clock3 className="h-5 w-5 shrink-0 text-amber-700" />;
    case "not_found":
      return <SearchX className="h-5 w-5 shrink-0 text-muted-foreground" />;
  }
}

export function VerificationResultBanner({
  response,
  submittedHash,
  submittedFileName,
}: VerificationResultBannerProps) {
  const meta = getVerificationOutcomeMeta(response.result);
  const expectedHash =
    response.onChain?.onChainHash ?? response.proof?.sha256Hash ?? null;
  const normalizedSubmittedHash = submittedHash?.trim().toLowerCase() || null;

  return (
    <Card
      role="status"
      aria-live="polite"
      className={`overflow-hidden border ${meta.containerClassName}`}
    >
      <div className={`h-1.5 w-full ${meta.accentBarClassName}`} />
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5">{renderResultIcon(response.result)}</div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight sm:text-lg">
                  {meta.title}
                </h2>
                <Badge variant="outline" className={meta.badgeClassName}>
                  {meta.badgeLabel}
                </Badge>
              </div>
              <p className="text-sm text-foreground/85">{response.message}</p>
            </div>
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatVerifyTimestamp(response.verifiedAt)}
          </span>
        </div>

        {response.result === "mismatch" && (
          <div className="grid gap-3 rounded-md border border-destructive/30 bg-background p-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Expected Fingerprint (Issued / On-Chain)
              </p>
              <p className="break-all font-mono text-xs text-foreground">
                {expectedHash ?? "Unavailable"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
                Uploaded File Fingerprint
                {submittedFileName ? ` (${submittedFileName})` : ""}
              </p>
              <p className="break-all font-mono text-xs text-destructive">
                {normalizedSubmittedHash ??
                  response.onChain?.onChainHash ??
                  "Provided file hash did not match"}
              </p>
            </div>
          </div>
        )}

        {response.onChain && response.onChain.foundOnChain && (
          <div className="grid gap-3 rounded-md border border-border bg-background p-3.5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Cardano Network</p>
              <p className="mt-0.5 font-mono text-xs font-medium uppercase">
                {response.onChain.network}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Block Height / Slot</p>
              <p className="mt-0.5 font-mono text-xs font-medium tabular-nums">
                {response.onChain.blockHeight ?? "—"} /{" "}
                {response.onChain.slot ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">On-Chain Block Time</p>
              <p className="mt-0.5 font-mono text-xs font-medium tabular-nums">
                {formatVerifyTimestamp(response.onChain.blockTimeIso)}
              </p>
            </div>
            {response.onChain.explorerUrl && (
              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                <span className="truncate font-mono text-xs text-muted-foreground">
                  Tx: {response.onChain.txHash}
                </span>
                <a
                  href={response.onChain.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  View on Cardanoscan Preprod
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-md border border-border/80 bg-background/80 px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
          <p>
            <strong>Trust boundary:</strong> ExportProof proves{" "}
            <strong>document integrity and timestamped issuance</strong> on
            Cardano Preprod—confirming this file matches what the exporter
            anchored. It does not certify that factual claims inside the
            document were audited by a third-party authority.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
