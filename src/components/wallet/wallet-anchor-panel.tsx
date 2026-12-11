"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Wallet,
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
import { WalletConnectButton } from "@/components/wallet/wallet-connect-button";
import { TxConfirmationStatus } from "@/components/wallet/tx-confirmation-status";
import {
  formatConfirmationUtc,
  isLowPreprodBalance,
  isProofConfirmedOnChain,
} from "@/components/wallet/tx-confirmation-utils";
import {
  buildCardanoProofMetadata,
  getCardanoscanTxUrl,
  isPreprodNetworkId,
  isValidCardanoTxHash,
} from "@/lib/cardano";
import {
  CARDANO_PREPROD_FAUCET_URL,
  anchorProofOnCardanoPreprod,
  classifyWalletError,
  formatLovelaceToAda,
  isPreprodAddress,
  persistProofAnchor,
  type ClassifiedWalletError,
  type ConnectedWalletSession,
  type WalletActionPhase,
} from "@/lib/cardano-wallet";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";
import type { WalletAnchorPanelProps } from "@/components/issue/wallet-anchor-slot";

type AnchorStage =
  | "idle"
  | "building"
  | "awaiting_signature"
  | "submitting"
  | "persisting"
  | "submitted";

interface PendingPersistInfo {
  txHash: string;
  anchoredAt: string;
  errorMessage: string;
}

interface ProofTxState {
  proofId: string;
  stage: AnchorStage;
  walletError: ClassifiedWalletError | null;
  submittedTxHash: string | null;
  submittedAnchoredAt: string | null;
  pendingPersist: PendingPersistInfo | null;
  confirmationSyncOwned: boolean;
}

const STAGE_LABELS: Record<
  Exclude<AnchorStage, "idle" | "submitted">,
  string
> = {
  building: "Building Cardano Preprod transaction...",
  awaiting_signature: "Awaiting wallet signature...",
  submitting: "Submitting signed transaction to Cardano Preprod...",
  persisting: "Saving transaction hash to ExportProof...",
};

function createIdleProofState(proofId: string): ProofTxState {
  return {
    proofId,
    stage: "idle",
    walletError: null,
    submittedTxHash: null,
    submittedAnchoredAt: null,
    pendingPersist: null,
    confirmationSyncOwned: false,
  };
}

export function WalletAnchorPanel({
  proof,
  onAnchored,
}: WalletAnchorPanelProps) {
  const [session, setSession] = useState<ConnectedWalletSession | null>(null);
  const [txState, setTxState] = useState<ProofTxState>(() =>
    createIdleProofState(proof.id)
  );
  const [copiedTx, setCopiedTx] = useState(false);

  const mountedRef = useRef(true);
  const activeProofIdRef = useRef(proof.id);
  const actionLockRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activeProofIdRef.current = proof.id;
  }, [proof.id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Derive per-proof state synchronously so switching proofs never flashes stale tx state
  const currentState =
    txState.proofId === proof.id ? txState : createIdleProofState(proof.id);
  const {
    stage,
    walletError,
    submittedTxHash,
    submittedAnchoredAt,
    pendingPersist,
    confirmationSyncOwned,
  } = currentState;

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

  const activeTxHash =
    proof.cardanoTxHash && isValidCardanoTxHash(proof.cardanoTxHash)
      ? proof.cardanoTxHash
      : submittedTxHash && isValidCardanoTxHash(submittedTxHash)
        ? submittedTxHash
        : null;

  const isAnchoredView = Boolean(
    activeTxHash &&
      (proof.status === "anchored" ||
        stage === "submitted" ||
        pendingPersist !== null)
  );

  const isPreprodReady = Boolean(
    session?.state.connected &&
      isPreprodNetworkId(session.state.networkId) &&
      isPreprodAddress(session.state.address)
  );

  const isBusy =
    stage === "building" ||
    stage === "awaiting_signature" ||
    stage === "submitting" ||
    stage === "persisting";

  const canAnchor =
    isPreprodReady &&
    !isBusy &&
    !isAnchoredView &&
    proof.status !== "revoked" &&
    Boolean(metadataPreview);

  const updateCurrentProofState = (
    targetProofId: string,
    updater: (prev: ProofTxState) => ProofTxState
  ) => {
    if (!mountedRef.current || activeProofIdRef.current !== targetProofId) {
      return;
    }
    setTxState((prev) =>
      updater(
        prev.proofId === targetProofId ? prev : createIdleProofState(targetProofId)
      )
    );
  };

  const syncAnchorToBackend = async (
    targetProofId: string,
    txHash: string,
    anchoredAt: string
  ) => {
    updateCurrentProofState(targetProofId, (prev) => ({
      ...prev,
      stage: "persisting",
    }));

    const persisted = await persistProofAnchor({
      proofId: targetProofId,
      txHash,
      anchoredAt,
    });

    if (!mountedRef.current || activeProofIdRef.current !== targetProofId) {
      return;
    }

    if (persisted.ok) {
      setTxState({
        proofId: targetProofId,
        stage: "submitted",
        walletError: null,
        submittedTxHash: txHash,
        submittedAnchoredAt: anchoredAt,
        pendingPersist: null,
        confirmationSyncOwned: false,
      });
      onAnchored(persisted.proof);
      return;
    }

    // Transaction was genuinely submitted on Cardano Preprod; surface the real txHash
    // and Retry Save button locally without promoting parent proof to DB-synced anchored yet.
    setTxState({
      proofId: targetProofId,
      stage: "submitted",
      walletError: null,
      submittedTxHash: txHash,
      submittedAnchoredAt: anchoredAt,
      pendingPersist: {
        txHash,
        anchoredAt,
        errorMessage: persisted.message,
      },
      confirmationSyncOwned: false,
    });
  };

  const handleAnchor = async () => {
    if (!session || !canAnchor || actionLockRef.current) {
      return;
    }

    actionLockRef.current = true;
    const targetProof = proof;
    let currentPhase: WalletActionPhase = "build";

    updateCurrentProofState(targetProof.id, (prev) => ({
      ...prev,
      walletError: null,
      pendingPersist: null,
    }));

    try {
      const result = await anchorProofOnCardanoPreprod({
        wallet: session.wallet,
        proof: targetProof,
        onStageChange: (nextStage) => {
          currentPhase =
            nextStage === "building"
              ? "build"
              : nextStage === "awaiting_signature"
                ? "sign"
                : "submit";
          updateCurrentProofState(targetProof.id, (prev) => ({
            ...prev,
            stage: nextStage,
          }));
        },
      });

      updateCurrentProofState(targetProof.id, (prev) => ({
        ...prev,
        submittedTxHash: result.txHash,
        submittedAnchoredAt: result.anchoredAt,
      }));

      // Always persist the real submitted tx hash even if the user navigated/reset mid-flight
      await syncAnchorToBackend(
        targetProof.id,
        result.txHash,
        result.anchoredAt
      );
    } catch (error) {
      updateCurrentProofState(targetProof.id, (prev) => ({
        ...prev,
        stage: "idle",
        walletError: classifyWalletError(error, currentPhase),
      }));
    } finally {
      actionLockRef.current = false;
    }
  };

  const handleRetryPersist = async () => {
    if (!pendingPersist || actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    const targetProofId = proof.id;
    try {
      await syncAnchorToBackend(
        targetProofId,
        pendingPersist.txHash,
        pendingPersist.anchoredAt
      );
    } finally {
      actionLockRef.current = false;
    }
  };

  const handleCopyTxHash = async () => {
    if (!activeTxHash || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(activeTxHash);
      if (!mountedRef.current) {
        return;
      }
      setCopiedTx(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          setCopiedTx(false);
        }
      }, 2000);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  if (isAnchoredView && activeTxHash) {
    const explorerUrl = getCardanoscanTxUrl(activeTxHash);
    const displayAnchoredAt = proof.anchoredAt ?? submittedAnchoredAt;
    const isConfirmedOnChain = isProofConfirmedOnChain(proof);

    return (
      <Card className="border-foreground/20">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-foreground">
              <CheckCircle2
                className="size-5 text-emerald-700"
                aria-hidden="true"
              />
              {isConfirmedOnChain
                ? "Confirmed on Cardano Preprod"
                : "Submitted to Cardano Preprod"}
            </CardTitle>
            {pendingPersist ? (
              <Badge variant="outline" className="font-mono text-[11px]">
                Submitted · Pending DB Sync
              </Badge>
            ) : (
              <Badge className="border-foreground/15 bg-brand-accent font-mono text-[11px] font-semibold text-brand-accent-foreground">
                {isConfirmedOnChain ? "Confirmed" : "Submitted"} · Label{" "}
                {EXPORTPROOF_METADATA_LABEL}
              </Badge>
            )}
          </div>
          <CardDescription>
            Document SHA-256 fingerprint has been submitted to Cardano Preprod
            under transaction metadata label{" "}
            <code className="font-mono">{EXPORTPROOF_METADATA_LABEL}</code>.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border bg-background p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Cardano Preprod Transaction Hash
              </p>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => void handleCopyTxHash()}
                aria-label={
                  copiedTx
                    ? "Transaction hash copied"
                    : "Copy transaction hash"
                }
              >
                {copiedTx ? (
                  <>
                    <Check
                      className="size-3 text-emerald-700"
                      aria-hidden="true"
                    />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </Button>
            </div>
            <span className="sr-only" role="status" aria-live="polite">
              {copiedTx ? "Transaction hash copied to clipboard." : ""}
            </span>
            <p className="mt-1.5 break-all font-mono text-xs text-foreground select-all tabular-nums">
              {activeTxHash}
            </p>
            {displayAnchoredAt && (
              <p className="mt-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                Submitted {formatConfirmationUtc(displayAnchoredAt)}
              </p>
            )}
          </div>

          <TxConfirmationStatus
            key={`${proof.id}:${activeTxHash}`}
            proof={proof}
            txHash={activeTxHash}
            onSyncTakeover={() => {
              updateCurrentProofState(proof.id, (prev) => ({
                ...prev,
                confirmationSyncOwned: true,
              }));
            }}
            onConfirmed={(updatedProof) => {
              updateCurrentProofState(proof.id, (prev) => ({
                ...prev,
                pendingPersist: null,
                confirmationSyncOwned: false,
              }));
              onAnchored(updatedProof);
            }}
          />

          {pendingPersist && !confirmationSyncOwned && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    On-chain transaction submitted, but database sync is pending
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {pendingPersist.errorMessage}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void handleRetryPersist()}
                disabled={isBusy}
              >
                {stage === "persisting" ? "Saving..." : "Retry Save"}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              View on Cardanoscan Preprod
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-5 text-primary" aria-hidden="true" />
            Step 2 — Anchor on Cardano Preprod
          </CardTitle>
          <Badge variant="outline" className="font-mono text-[11px]">
            Label {EXPORTPROOF_METADATA_LABEL} · Preprod Only
          </Badge>
        </div>
        <CardDescription>
          Connect an Eternl (or CIP-30) wallet on the Cardano Preprod testnet to
          sign and submit this document&apos;s cryptographic fingerprint.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {proof.status === "revoked" && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              This proof has been <strong>revoked</strong> and cannot be
              anchored. Issue a new proof for a replacement export document.
            </p>
          </div>
        )}

        <WalletConnectButton
          session={session}
          onSessionChange={(nextSession) => {
            setSession(nextSession);
            updateCurrentProofState(proof.id, (prev) => ({
              ...prev,
              walletError: null,
            }));
          }}
          disabled={isBusy}
        />

        {isPreprodReady &&
          walletError?.kind !== "insufficient_funds" &&
          isLowPreprodBalance(session?.state.lovelaceBalance) && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Low Preprod Balance (
                    <span className="font-mono tabular-nums">
                      {formatLovelaceToAda(session?.state.lovelaceBalance)}
                    </span>
                    )
                  </p>
                  <p className="text-muted-foreground">
                    Anchoring requires at least{" "}
                    <span className="font-mono font-medium text-foreground">
                      2.00 tADA
                    </span>{" "}
                    in your wallet (1.50 tADA returns to your own address; only
                    ~0.17–0.20 tADA is spent as network fee). Copy your{" "}
                    <code className="font-mono">addr_test1...</code> address
                    above, request free test ADA, then click{" "}
                    <strong>Refresh</strong>.
                  </p>
                </div>
              </div>
              <a
                href={CARDANO_PREPROD_FAUCET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "xs" })}
              >
                Open Preprod Faucet
                <ExternalLink className="size-3" aria-hidden="true" />
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            </div>
          )}

        <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
          <div className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 size-4 shrink-0 text-foreground"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                What you are signing (Confidentiality &amp; Fee Clarity)
              </p>
              <p className="text-muted-foreground">
                This transaction sends{" "}
                <span className="font-mono font-medium text-foreground">
                  1.50 tADA
                </span>{" "}
                back to your own wallet address (only the Cardano network fee,
                typically{" "}
                <span className="font-mono text-foreground">~0.17–0.20 tADA</span>
                , is spent) and attaches only the non-sensitive SHA-256 metadata
                below under label{" "}
                <code className="font-mono text-foreground">
                  {EXPORTPROOF_METADATA_LABEL}
                </code>
                . Your PDF never leaves your device.
              </p>
            </div>
          </div>

          {metadataPreview ? (
            <>
              <pre className="mt-3 overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
                {JSON.stringify(
                  { [EXPORTPROOF_METADATA_LABEL]: metadataPreview },
                  null,
                  2
                )}
              </pre>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Note: The <code className="font-mono">ts</code> field is stamped
                to the exact UTC timestamp when you sign the transaction.
              </p>
            </>
          ) : (
            <div
              role="alert"
              className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive"
            >
              Unable to construct Cardano metadata for this proof because its
              SHA-256 fingerprint is invalid.
            </div>
          )}
        </div>

        {isBusy && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-lg border border-foreground/20 bg-brand-accent/35 px-3.5 py-3 text-xs font-medium text-foreground"
          >
            <Loader2
              className="size-4 shrink-0 animate-spin"
              aria-hidden="true"
            />
            <span>
              {stage === "awaiting_signature" && session?.state.walletName
                ? `Awaiting signature in ${session.state.walletName}...`
                : STAGE_LABELS[stage]}
            </span>
          </div>
        )}

        {walletError && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="font-medium">{walletError.message}</p>
            </div>
            {walletError.kind === "insufficient_funds" && (
              <div className="space-y-2 pl-6 text-foreground">
                <ol className="list-decimal space-y-0.5 pl-4 text-muted-foreground">
                  <li>
                    Copy your <code className="font-mono">addr_test1...</code>{" "}
                    address from the connected wallet card above.
                  </li>
                  <li>
                    Request free Preprod{" "}
                    <code className="font-mono">tADA</code> from the official
                    Cardano Testnet Faucet.
                  </li>
                  <li>
                    Click <strong>Refresh</strong> on your wallet card once
                    funds arrive, then retry anchoring.
                  </li>
                </ol>
                <a
                  href={CARDANO_PREPROD_FAUCET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "xs" })}
                >
                  Get Free Preprod tADA from Cardano Faucet
                  <ExternalLink className="size-3" aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
              </div>
            )}
            {walletError.kind === "wrong_network" && (
              <p className="pl-6 text-muted-foreground">
                Switch your wallet extension to{" "}
                <strong>Cardano Preprod Testnet</strong> (network ID{" "}
                <code className="font-mono">0</code>), click{" "}
                <strong>Refresh</strong> above, then retry.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">
            {proof.status === "revoked"
              ? "Revoked proofs cannot be anchored on Cardano."
              : !metadataPreview
                ? "Proof fingerprint metadata is invalid and cannot be anchored."
                : !session?.state.connected
                  ? "Connect a Cardano Preprod wallet above to enable signing."
                  : !isPreprodReady
                    ? "Switch your wallet to Cardano Preprod Testnet to continue."
                    : "Ready to sign and anchor this fingerprint on Cardano Preprod."}
          </p>
          <Button
            type="button"
            onClick={() => void handleAnchor()}
            disabled={!canAnchor}
            aria-busy={isBusy}
          >
            {isBusy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {stage === "awaiting_signature"
                  ? "Confirm in Wallet..."
                  : "Anchoring..."}
              </>
            ) : (
              <>
                <ShieldCheck className="size-4" aria-hidden="true" />
                Anchor on Cardano Preprod
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
