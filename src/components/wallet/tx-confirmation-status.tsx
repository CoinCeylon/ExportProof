"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { persistProofAnchor } from "@/lib/cardano-wallet";
import {
  CONFIRMATION_MAX_ATTEMPTS,
  CONFIRMATION_POLL_INTERVAL_MS,
  fetchTxConfirmationOnce,
  formatConfirmationUtc,
  isProofConfirmedOnChain,
  normalizeIsoUtc,
  resolveNextPollAction,
  type PollPhase,
} from "@/components/wallet/tx-confirmation-utils";
import {
  EXPORTPROOF_METADATA_LABEL,
  type OnChainTxVerification,
} from "@/types/cardano";
import type { ExportProof } from "@/types/export-proof";

export interface TxConfirmationStatusProps {
  proof: ExportProof;
  txHash: string;
  onConfirmed?: (updatedProof: ExportProof) => void;
  /** Called once confirmation begins managing DB sync for blockHeight/slot so parent can avoid duplicate alerts. */
  onSyncTakeover?: () => void;
  /** Optional polling interval override (defaults to 8000ms). */
  pollIntervalMs?: number;
  /** Optional max automatic poll attempts override (defaults to 12). */
  maxAttempts?: number;
}

interface SyncErrorState {
  blockHeight: number | null;
  slot: number | null;
  anchoredAt: string;
  message: string;
}

interface ConfirmationState {
  key: string;
  phase: PollPhase;
  attempts: number;
  isCheckingNow: boolean;
  statusMessage: string;
  verification: OnChainTxVerification | null;
  isSyncingDb: boolean;
  syncError: SyncErrorState | null;
}

function createInitialState(
  stateKey: string,
  alreadyConfirmed: boolean
): ConfirmationState {
  return {
    key: stateKey,
    phase: alreadyConfirmed ? "confirmed" : "polling",
    attempts: 0,
    isCheckingNow: false,
    statusMessage: alreadyConfirmed
      ? "Confirmed on Cardano Preprod."
      : "Waiting for Cardano Preprod block inclusion...",
    verification: null,
    isSyncingDb: false,
    syncError: null,
  };
}

export function TxConfirmationStatus({
  proof,
  txHash,
  onConfirmed,
  onSyncTakeover,
  pollIntervalMs = CONFIRMATION_POLL_INTERVAL_MS,
  maxAttempts = CONFIRMATION_MAX_ATTEMPTS,
}: TxConfirmationStatusProps) {
  const stateKey = `${proof.id}:${txHash.trim().toLowerCase()}`;
  const alreadyConfirmedInProof = isProofConfirmedOnChain(proof);

  const [state, setState] = useState<ConfirmationState>(() =>
    createInitialState(stateKey, alreadyConfirmedInProof)
  );

  // Synchronously derive per-proof/tx state even if a caller omits `key`
  const currentState =
    state.key === stateKey
      ? state
      : createInitialState(stateKey, alreadyConfirmedInProof);
  const {
    phase,
    attempts,
    isCheckingNow,
    statusMessage,
    verification,
    isSyncingDb,
    syncError,
  } = currentState;

  const mountedRef = useRef(true);
  const activeKeyRef = useRef(stateKey);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const syncLockRef = useRef(false);
  const runIdRef = useRef(0);
  const attemptsRef = useRef(0);
  const proofRef = useRef(proof);
  const onConfirmedRef = useRef(onConfirmed);
  const onSyncTakeoverRef = useRef(onSyncTakeover);
  const runPollAttemptRef = useRef<
    ((mode: "auto" | "manual", expectedRunId: number) => Promise<void>) | null
  >(null);

  useEffect(() => {
    activeKeyRef.current = stateKey;
  }, [stateKey]);

  useEffect(() => {
    proofRef.current = proof;
  }, [proof]);

  useEffect(() => {
    onConfirmedRef.current = onConfirmed;
  }, [onConfirmed]);

  useEffect(() => {
    onSyncTakeoverRef.current = onSyncTakeover;
  }, [onSyncTakeover]);

  const updateKeyedState = useCallback(
    (
      expectedKey: string,
      expectedRunId: number,
      updater: (prev: ConfirmationState) => ConfirmationState
    ) => {
      if (
        !mountedRef.current ||
        activeKeyRef.current !== expectedKey ||
        runIdRef.current !== expectedRunId
      ) {
        return;
      }
      setState((prev) =>
        updater(
          prev.key === expectedKey
            ? prev
            : createInitialState(expectedKey, isProofConfirmedOnChain(proofRef.current))
        )
      );
    },
    []
  );

  const clearScheduledPoll = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const syncConfirmedBlockMetadata = useCallback(
    async (
      expectedKey: string,
      targetProofId: string,
      targetTxHash: string,
      blockHeight: number | null,
      slot: number | null,
      anchoredAt: string,
      expectedRunId: number
    ) => {
      if (syncLockRef.current) {
        return;
      }

      const currentProof = proofRef.current;
      // Never overwrite a revoked proof or re-PATCH identical persisted block data
      if (currentProof.status === "revoked") {
        return;
      }
      if (
        currentProof.id === targetProofId &&
        currentProof.cardanoTxHash === targetTxHash.trim().toLowerCase() &&
        currentProof.cardanoBlockHeight === blockHeight &&
        currentProof.cardanoSlot === slot &&
        currentProof.status === "anchored"
      ) {
        return;
      }

      syncLockRef.current = true;
      onSyncTakeoverRef.current?.();
      updateKeyedState(expectedKey, expectedRunId, (prev) => ({
        ...prev,
        isSyncingDb: true,
        syncError: null,
      }));

      try {
        const persisted = await persistProofAnchor({
          proofId: targetProofId,
          txHash: targetTxHash,
          anchoredAt,
          cardanoBlockHeight: blockHeight,
          cardanoSlot: slot,
        });

        if (
          !mountedRef.current ||
          activeKeyRef.current !== expectedKey ||
          runIdRef.current !== expectedRunId
        ) {
          return;
        }

        if (persisted.ok) {
          updateKeyedState(expectedKey, expectedRunId, (prev) => ({
            ...prev,
            isSyncingDb: false,
            syncError: null,
          }));
          onConfirmedRef.current?.(persisted.proof);
        } else {
          updateKeyedState(expectedKey, expectedRunId, (prev) => ({
            ...prev,
            isSyncingDb: false,
            syncError: {
              blockHeight,
              slot,
              anchoredAt,
              message: persisted.message,
            },
          }));
        }
      } finally {
        syncLockRef.current = false;
      }
    },
    [updateKeyedState]
  );

  const runPollAttempt = useCallback(
    async (mode: "auto" | "manual", expectedRunId: number) => {
      if (inFlightRef.current) {
        return;
      }

      const expectedKey = activeKeyRef.current;
      clearScheduledPoll();
      inFlightRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;

      const nextAttempt =
        mode === "manual"
          ? Math.min(attemptsRef.current + 1, maxAttempts)
          : attemptsRef.current + 1;
      attemptsRef.current = nextAttempt;

      updateKeyedState(expectedKey, expectedRunId, (prev) => ({
        ...prev,
        attempts: nextAttempt,
        isCheckingNow: true,
        phase: mode === "manual" && prev.phase !== "confirmed" ? "polling" : prev.phase,
      }));

      try {
        const outcome = await fetchTxConfirmationOnce({
          txHash,
          expectedHash: proofRef.current.sha256Hash,
          signal: controller.signal,
        });

        if (
          controller.signal.aborted ||
          !mountedRef.current ||
          activeKeyRef.current !== expectedKey ||
          runIdRef.current !== expectedRunId
        ) {
          return;
        }

        const transition = resolveNextPollAction(
          outcome,
          nextAttempt,
          maxAttempts,
          EXPORTPROOF_METADATA_LABEL
        );

        updateKeyedState(expectedKey, expectedRunId, (prev) => ({
          ...prev,
          phase: transition.nextPhase,
          statusMessage: transition.message,
          verification:
            outcome.kind === "confirmed" || outcome.kind === "hash_mismatch"
              ? outcome.verification
              : outcome.kind === "pending"
                ? outcome.verification
                : prev.verification,
        }));

        if (transition.shouldSyncDb && outcome.kind === "confirmed") {
          const anchoredAt = normalizeIsoUtc(
            outcome.verification.blockTimeIso,
            proofRef.current.anchoredAt ?? undefined
          );
          void syncConfirmedBlockMetadata(
            expectedKey,
            proofRef.current.id,
            txHash,
            outcome.verification.blockHeight,
            outcome.verification.slot,
            anchoredAt,
            expectedRunId
          );
          return;
        }

        if (transition.shouldScheduleRetry) {
          timerRef.current = setTimeout(() => {
            if (
              mountedRef.current &&
              activeKeyRef.current === expectedKey &&
              runIdRef.current === expectedRunId
            ) {
              void runPollAttemptRef.current?.("auto", expectedRunId);
            }
          }, pollIntervalMs);
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof Error && error.name === "AbortError")
        ) {
          return;
        }
        if (
          !mountedRef.current ||
          activeKeyRef.current !== expectedKey ||
          runIdRef.current !== expectedRunId
        ) {
          return;
        }

        if (nextAttempt >= maxAttempts) {
          updateKeyedState(expectedKey, expectedRunId, (prev) => ({
            ...prev,
            phase: "max_retries",
            statusMessage:
              "Unable to verify confirmation after multiple attempts. Use Check Now to retry.",
          }));
        } else {
          updateKeyedState(expectedKey, expectedRunId, (prev) => ({
            ...prev,
            phase: "polling",
            statusMessage:
              "Temporary error checking confirmation status. Retrying shortly...",
          }));
          timerRef.current = setTimeout(() => {
            if (
              mountedRef.current &&
              activeKeyRef.current === expectedKey &&
              runIdRef.current === expectedRunId
            ) {
              void runPollAttemptRef.current?.("auto", expectedRunId);
            }
          }, pollIntervalMs);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
        updateKeyedState(expectedKey, expectedRunId, (prev) => ({
          ...prev,
          isCheckingNow: false,
        }));
      }
    },
    [
      clearScheduledPoll,
      maxAttempts,
      pollIntervalMs,
      syncConfirmedBlockMetadata,
      txHash,
      updateKeyedState,
    ]
  );

  useEffect(() => {
    runPollAttemptRef.current = runPollAttempt;
  }, [runPollAttempt]);

  // Start automatic polling when mounted for an unconfirmed proof/tx and clean up thoroughly on unmount
  useEffect(() => {
    mountedRef.current = true;
    const runId = ++runIdRef.current;
    attemptsRef.current = 0;

    if (!isProofConfirmedOnChain(proofRef.current)) {
      timerRef.current = setTimeout(() => {
        if (mountedRef.current && runIdRef.current === runId) {
          void runPollAttemptRef.current?.("auto", runId);
        }
      }, 0);
    }

    return () => {
      mountedRef.current = false;
      clearScheduledPoll();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      inFlightRef.current = false;
      syncLockRef.current = false;
    };
  }, [stateKey, clearScheduledPoll]);

  const handleCheckNow = () => {
    if (inFlightRef.current || phase === "confirmed") {
      return;
    }
    clearScheduledPoll();
    if (attemptsRef.current >= maxAttempts && phase === "max_retries") {
      attemptsRef.current = maxAttempts - 1;
    }
    void runPollAttempt("manual", runIdRef.current);
  };

  const handleRetrySync = () => {
    if (!syncError || syncLockRef.current) {
      return;
    }
    void syncConfirmedBlockMetadata(
      stateKey,
      proof.id,
      txHash,
      syncError.blockHeight,
      syncError.slot,
      syncError.anchoredAt,
      runIdRef.current
    );
  };

  const displayBlockHeight =
    verification?.blockHeight ?? proof.cardanoBlockHeight;
  const displaySlot = verification?.slot ?? proof.cardanoSlot;
  const displayBlockTime = verification?.blockTimeIso ?? proof.anchoredAt;
  const isLiveVerified =
    phase === "confirmed" && verification?.hashMatchesOnChain === true;
  const isAlertPhase = phase === "hash_mismatch" || phase === "unavailable";

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {phase === "confirmed" ? (
            <CheckCircle2
              className="size-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
          ) : phase === "hash_mismatch" ? (
            <ShieldAlert
              className="size-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
          ) : phase === "unavailable" ? (
            <AlertTriangle
              className="size-4 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
          ) : (
            <Clock
              className="size-4 shrink-0 text-foreground"
              aria-hidden="true"
            />
          )}

          <p className="text-xs font-semibold text-foreground">
            {phase === "confirmed"
              ? "Confirmed on Cardano Preprod"
              : phase === "hash_mismatch"
                ? "Confirmed On-Chain — Hash Mismatch Detected"
                : phase === "max_retries"
                  ? "Still Propagating on Cardano Preprod"
                  : phase === "unavailable"
                    ? "Live Confirmation Check Unavailable"
                    : "Confirming on Cardano Preprod"}
          </p>

          {phase === "confirmed" && (
            <Badge
              className={
                isLiveVerified
                  ? "border-foreground/15 bg-brand-accent font-mono text-[11px] font-semibold text-brand-accent-foreground"
                  : "font-mono text-[11px]"
              }
              variant={isLiveVerified ? "default" : "outline"}
            >
              {isLiveVerified ? "On-Chain Verified" : "Confirmed (Saved)"}
            </Badge>
          )}
          {phase === "hash_mismatch" && (
            <Badge variant="destructive" className="font-mono text-[11px]">
              Hash Mismatch
            </Badge>
          )}
          {phase === "polling" && (
            <Badge
              variant="outline"
              className="font-mono text-[11px] tabular-nums"
            >
              Check {Math.max(attempts, 1)} / {maxAttempts}
            </Badge>
          )}
        </div>

        {phase !== "confirmed" && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleCheckNow}
            disabled={isCheckingNow}
            aria-busy={isCheckingNow}
          >
            {isCheckingNow ? (
              <>
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                Checking...
              </>
            ) : (
              <>
                <RefreshCw className="size-3" aria-hidden="true" />
                Check Now
              </>
            )}
          </Button>
        )}
      </div>

      {isAlertPhase ? (
        <p
          role="alert"
          className={[
            "text-xs",
            phase === "hash_mismatch"
              ? "font-medium text-destructive"
              : "text-muted-foreground",
          ].join(" ")}
        >
          {statusMessage}
        </p>
      ) : (
        <p
          role="status"
          aria-live="polite"
          className="text-xs text-muted-foreground"
        >
          {phase === "max_retries"
            ? `Checked ${maxAttempts} times without block confirmation yet. Cardano Preprod blocks typically settle within 20–90 seconds; click Check Now or inspect the transaction on Cardanoscan.`
            : statusMessage}
        </p>
      )}

      {(phase === "confirmed" || phase === "hash_mismatch") && (
        <dl className="grid gap-2.5 border-t border-border pt-3 sm:grid-cols-3">
          <div>
            <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Block Height
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
              {displayBlockHeight != null
                ? `#${displayBlockHeight.toLocaleString("en-US")}`
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Slot
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
              {displaySlot != null ? displaySlot.toLocaleString("en-US") : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Confirmed (UTC)
            </dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
              {formatConfirmationUtc(displayBlockTime)}
            </dd>
          </div>
        </dl>
      )}

      {isSyncingDb && (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
        >
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          Syncing confirmed block height and slot to ExportProof...
        </p>
      )}

      {syncError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-950 dark:text-amber-200"
        >
          <span>
            Confirmed on Cardano Preprod, but saving block height/slot failed:{" "}
            {syncError.message}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleRetrySync}
            disabled={isSyncingDb}
          >
            Retry Block Sync
          </Button>
        </div>
      )}
    </div>
  );
}
