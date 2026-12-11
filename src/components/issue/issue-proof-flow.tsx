"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { IssueProofForm } from "@/components/issue/issue-proof-form";
import { QrShareCard } from "@/components/issue/qr-share-card";
import { WalletAnchorSlot } from "@/components/issue/wallet-anchor-slot";
import { WalletAnchorPanel } from "@/components/wallet/wallet-anchor-panel";
import { isValidCardanoTxHash } from "@/lib/cardano";
import type { ExportProof } from "@/types/export-proof";

const FLOW_STEPS = [
  { id: 1, label: "Hash & Register" },
  { id: 2, label: "Anchor on Cardano" },
  { id: 3, label: "Share Buyer QR" },
] as const;

export function IssueProofFlow() {
  const [proof, setProof] = useState<ExportProof | null>(null);

  const isAnchoredOnChain = Boolean(
    proof &&
      proof.status === "anchored" &&
      proof.cardanoTxHash &&
      isValidCardanoTxHash(proof.cardanoTxHash)
  );
  const activeStep = !proof ? 1 : isAnchoredOnChain ? 3 : 2;

  const handleReset = () => {
    setProof(null);
  };

  return (
    <div className="space-y-6">
      <ol
        aria-label="Export proof issuance progress"
        className="grid gap-2 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-3"
      >
        {FLOW_STEPS.map((step) => {
          const isCompleted = activeStep > step.id;
          const isCurrent = activeStep === step.id;
          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
              className={[
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                isCurrent
                  ? "bg-background font-semibold text-foreground shadow-xs ring-1 ring-border"
                  : isCompleted
                    ? "text-foreground"
                    : "text-muted-foreground",
              ].join(" ")}
            >
              <span
                className={[
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  isCompleted
                    ? "bg-emerald-600 text-white"
                    : isCurrent
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                ].join(" ")}
              >
                {isCompleted ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  step.id
                )}
              </span>
              <span>
                {isCompleted && <span className="sr-only">Completed: </span>}
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {!proof ? (
        <IssueProofForm onProofCreated={setProof} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
            <div className="min-w-0 flex-1 text-sm">
              <span className="text-muted-foreground">Active Proof: </span>
              <span className="font-mono font-semibold text-foreground">
                {proof.proofCode}
              </span>
              <span
                className="block truncate text-muted-foreground sm:inline"
                title={proof.fileName}
              >
                {" "}
                · {proof.fileName}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/dashboard"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                View Dashboard
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Issue Another
              </Button>
            </div>
          </div>

          <WalletAnchorSlot
            proof={proof}
            onAnchored={setProof}
            renderWalletPanel={(slotProps) => (
              <WalletAnchorPanel {...slotProps} />
            )}
          />

          <QrShareCard proof={proof} />
        </div>
      )}
    </div>
  );
}
