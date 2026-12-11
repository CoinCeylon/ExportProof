"use client";

import { useMemo } from "react";
import { CheckCircle2, ExternalLink, ShieldAlert, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  buildCardanoProofMetadata,
  getCardanoscanTxUrl,
  isValidCardanoTxHash,
} from "@/lib/cardano";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";
import type { ExportProof } from "@/types/export-proof";

/**
 * Shared integration contract for Member 2's `<WalletAnchorPanel />` component
 * (`src/components/wallet/wallet-anchor-panel.tsx`).
 */
export interface WalletAnchorPanelProps {
  proof: ExportProof;
  onAnchored: (updatedProof: ExportProof) => void;
}

interface WalletAnchorSlotProps extends WalletAnchorPanelProps {
  /**
   * Optional injected renderer for Member 2's live Mesh SDK wallet panel.
   * When provided, it stays mounted post-submission so confirmation polling and block details remain live.
   */
  renderWalletPanel?: (props: WalletAnchorPanelProps) => React.ReactNode;
}

export function WalletAnchorSlot({
  proof,
  onAnchored,
  renderWalletPanel,
}: WalletAnchorSlotProps) {
  const metadataPreview = useMemo(() => {
    try {
      return buildCardanoProofMetadata({
        proofCode: proof.proofCode,
        sha256Hash: proof.sha256Hash,
        documentType: proof.documentType,
        documentReference: proof.documentReference,
        issuedAtIso: proof.createdAt,
      });
    } catch {
      return null;
    }
  }, [
    proof.proofCode,
    proof.sha256Hash,
    proof.documentType,
    proof.documentReference,
    proof.createdAt,
  ]);

  if (renderWalletPanel) {
    return <>{renderWalletPanel({ proof, onAnchored })}</>;
  }

  if (
    proof.status === "anchored" &&
    proof.cardanoTxHash &&
    isValidCardanoTxHash(proof.cardanoTxHash)
  ) {
    const explorerUrl = getCardanoscanTxUrl(proof.cardanoTxHash);
    return (
      <Card className="border-emerald-500/40">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
              Anchored on Cardano Preprod
            </CardTitle>
            <Badge variant="default">Anchored</Badge>
          </div>
          <CardDescription>
            Document fingerprint is anchored under transaction metadata label{" "}
            <code>{EXPORTPROOF_METADATA_LABEL}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              Cardano Preprod Transaction Hash
            </p>
            <p className="mt-1 break-all font-mono text-xs text-foreground select-all">
              {proof.cardanoTxHash}
            </p>
            {(proof.cardanoBlockHeight !== null ||
              proof.cardanoSlot !== null) && (
              <p className="mt-2 text-xs text-muted-foreground">
                {proof.cardanoBlockHeight !== null
                  ? `Block #${proof.cardanoBlockHeight}`
                  : ""}
                {proof.cardanoBlockHeight !== null && proof.cardanoSlot !== null
                  ? " · "
                  : ""}
                {proof.cardanoSlot !== null ? `Slot ${proof.cardanoSlot}` : ""}
              </p>
            )}
          </div>
          <a
            href={explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            View Transaction on Cardanoscan Preprod
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-5 text-primary" />
            Step 2 — Anchor on Cardano Preprod
          </CardTitle>
          <Badge variant="outline">
            Label {EXPORTPROOF_METADATA_LABEL} · Preprod Only
          </Badge>
        </div>
        <CardDescription>
          Connect an Eternl wallet on the Cardano Preprod testnet to sign and
          submit this fingerprint transaction.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {proof.status === "revoked" && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              This proof has been <strong>revoked</strong> and cannot be
              anchored. Issue a new proof for a replacement document.
            </p>
          </div>
        )}

        {metadataPreview && (
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              On-Chain Metadata Preview (strictly non-sensitive, &le; 64 bytes
              per string)
            </p>
            <pre className="mt-2 overflow-x-auto font-mono text-xs text-foreground">
              {JSON.stringify(
                { [EXPORTPROOF_METADATA_LABEL]: metadataPreview },
                null,
                2
              )}
            </pre>
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong>Wallet anchoring module pending integration:</strong> Member
            2&apos;s Mesh SDK + Eternl Preprod panel (Issue #4) will mount in
            this slot. ExportProof never simulates or fakes Cardano
            transactions.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
