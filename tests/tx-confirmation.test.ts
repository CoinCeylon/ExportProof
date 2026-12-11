import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONFIRMATION_MAX_ATTEMPTS,
  CONFIRMATION_POLL_INTERVAL_MS,
  MIN_RECOMMENDED_PREPROD_LOVELACE,
  buildTxConfirmationUrl,
  fetchTxConfirmationOnce,
  formatConfirmationUtc,
  isLowPreprodBalance,
  isProofConfirmedOnChain,
  normalizeIsoUtc,
  resolveNextPollAction,
} from "@/components/wallet/tx-confirmation-utils";

const SAMPLE_TX_HASH = "a".repeat(64);
const SAMPLE_DOC_HASH = "b".repeat(64);
const OTHER_DOC_HASH = "c".repeat(64);

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeVerificationPayload(overrides: Record<string, unknown> = {}) {
  return {
    txHash: SAMPLE_TX_HASH,
    network: "preprod",
    foundOnChain: true,
    metadataFound: true,
    hashMatchesOnChain: true,
    onChainHash: SAMPLE_DOC_HASH,
    onChainProofCode: "EP-2026-0001",
    blockHeight: 3_124_500,
    slot: 84_720_111,
    blockTimeIso: "2026-12-11T07:30:15.000Z",
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${SAMPLE_TX_HASH}`,
    ...overrides,
  };
}

describe("Issue #6 Cardano Preprod confirmation polling & troubleshooting helpers", () => {
  it("exposes expected polling cadence (8s, 12 attempts) and 2.00 tADA balance threshold", () => {
    assert.equal(CONFIRMATION_POLL_INTERVAL_MS, 8_000);
    assert.equal(CONFIRMATION_MAX_ATTEMPTS, 12);
    assert.equal(MIN_RECOMMENDED_PREPROD_LOVELACE, BigInt(2_000_000));
  });

  it("builds safe confirmation polling URLs and fails closed on invalid non-empty hashes", () => {
    assert.equal(
      buildTxConfirmationUrl(SAMPLE_TX_HASH.toUpperCase(), SAMPLE_DOC_HASH.toUpperCase()),
      `/api/cardano/tx/${SAMPLE_TX_HASH}?expectedHash=${SAMPLE_DOC_HASH}`
    );
    assert.equal(
      buildTxConfirmationUrl(SAMPLE_TX_HASH),
      `/api/cardano/tx/${SAMPLE_TX_HASH}`
    );
    assert.equal(
      buildTxConfirmationUrl(SAMPLE_TX_HASH, "   "),
      `/api/cardano/tx/${SAMPLE_TX_HASH}`
    );
    assert.throws(() => buildTxConfirmationUrl(SAMPLE_TX_HASH, "invalid-hash"));
    assert.throws(() => buildTxConfirmationUrl("bad-tx-hash"));
  });

  it("detects low Preprod tADA balances and checks shared confirmed predicate", () => {
    assert.equal(isLowPreprodBalance("0"), true);
    assert.equal(isLowPreprodBalance("1500000"), true);
    assert.equal(isLowPreprodBalance(" 1999999 "), true);
    assert.equal(isLowPreprodBalance("2000000"), false);
    assert.equal(isLowPreprodBalance("10000000000"), false);
    assert.equal(isLowPreprodBalance(null), false);
    assert.equal(isLowPreprodBalance(undefined), false);
    assert.equal(isLowPreprodBalance(""), false);
    assert.equal(isLowPreprodBalance("-100"), false);
    assert.equal(isLowPreprodBalance("not-a-number"), false);

    assert.equal(
      isProofConfirmedOnChain({ cardanoBlockHeight: 100, cardanoSlot: 200 }),
      true
    );
    assert.equal(
      isProofConfirmedOnChain({ cardanoBlockHeight: 100, cardanoSlot: null }),
      false
    );
    assert.equal(
      isProofConfirmedOnChain({ cardanoBlockHeight: null, cardanoSlot: null }),
      false
    );
  });

  it("formats and normalizes UTC confirmation timestamps safely", () => {
    assert.equal(
      formatConfirmationUtc("2026-12-11T07:30:15.000Z"),
      "2026-12-11 07:30:15 UTC"
    );
    assert.equal(
      formatConfirmationUtc("2026-12-11T07:30:15+00:00"),
      "2026-12-11 07:30:15 UTC"
    );
    assert.equal(formatConfirmationUtc(null), "—");
    assert.equal(formatConfirmationUtc(undefined), "—");
    assert.equal(formatConfirmationUtc(""), "—");
    assert.equal(formatConfirmationUtc("not-a-date"), "—");

    assert.equal(
      normalizeIsoUtc("2026-12-11T07:30:15+00:00"),
      "2026-12-11T07:30:15.000Z"
    );
    assert.equal(
      normalizeIsoUtc(null, "2026-12-11T08:00:00+00:00"),
      "2026-12-11T08:00:00.000Z"
    );
  });

  it("returns confirmed when foundOnChain, metadataFound, and hashMatchesOnChain are all true", async () => {
    let observedUrl = "";
    const outcome = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async (input) => {
        observedUrl = String(input);
        return makeJsonResponse({
          ok: true,
          data: makeVerificationPayload(),
        });
      },
    });

    assert.equal(
      observedUrl,
      `/api/cardano/tx/${SAMPLE_TX_HASH}?expectedHash=${SAMPLE_DOC_HASH}`
    );
    assert.equal(outcome.kind, "confirmed");
    if (outcome.kind === "confirmed") {
      assert.equal(outcome.verification.blockHeight, 3_124_500);
      assert.equal(outcome.verification.slot, 84_720_111);
      assert.equal(outcome.verification.hashMatchesOnChain, true);
    }
  });

  it("returns hash_mismatch and blocks DB sync when hashMatchesOnChain is false or hash differs", async () => {
    const mismatchOutcome = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({
            hashMatchesOnChain: false,
            onChainHash: OTHER_DOC_HASH,
          }),
        }),
    });

    assert.equal(mismatchOutcome.kind, "hash_mismatch");
    const transition = resolveNextPollAction(mismatchOutcome, 1, 12);
    assert.equal(transition.nextPhase, "hash_mismatch");
    assert.equal(transition.shouldSyncDb, false);
    assert.equal(transition.shouldScheduleRetry, false);
  });

  it("returns pending when tx is propagating or encounters transient metadata/503/timeout errors", async () => {
    const mempoolPending = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({
            foundOnChain: false,
            metadataFound: false,
            hashMatchesOnChain: false,
            onChainHash: null,
            onChainProofCode: null,
            blockHeight: null,
            slot: null,
            blockTimeIso: null,
            error: "Transaction not found on Cardano Preprod yet. Propagating in mempool.",
          }),
        }),
    });
    assert.equal(mempoolPending.kind, "pending");

    // Transient metadata fetch failure while foundOnChain=true -> retryable pending
    const transientMetaErr = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({
            metadataFound: false,
            hashMatchesOnChain: false,
            onChainHash: null,
            error: "Blockfrost Preprod rate limit reached. Please retry in a few seconds.",
          }),
        }),
    });
    assert.equal(transientMetaErr.kind, "pending");

    // Generic 503 (e.g. gateway) is retryable pending
    const generic503 = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () => new Response("Service Unavailable", { status: 503 }),
    });
    assert.equal(generic503.kind, "pending");

    // TimeoutError is retryable pending (never stalls polling)
    const timeoutPending = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () => {
        const err = new Error("Timed out");
        err.name = "TimeoutError";
        throw err;
      },
    });
    assert.equal(timeoutPending.kind, "pending");

    // Malformed 200 JSON body -> pending
    const badJson200 = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () => new Response("<html>not json</html>", { status: 200 }),
    });
    assert.equal(badJson200.kind, "pending");
  });

  it("stops immediately (fatal) on 503 config error, 501, 400, mainnet payload, invalid format, or missing label 84720", async () => {
    const unconfigured503 = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse(
          {
            ok: false,
            error: {
              code: "BLOCKFROST_NOT_CONFIGURED",
              message: "Blockchain verification service is not configured for Cardano Preprod.",
            },
          },
          503
        ),
    });
    assert.equal(unconfigured503.kind, "fatal");

    const validation400 = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse(
          {
            ok: false,
            error: { code: "INVALID_TX_HASH", message: "Invalid tx hash" },
          },
          400
        ),
    });
    assert.equal(validation400.kind, "fatal");

    const notImpl501 = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse(
          {
            ok: false,
            error: { code: "NOT_IMPLEMENTED", message: "Route not implemented" },
          },
          501
        ),
    });
    assert.equal(notImpl501.kind, "fatal");

    // Non-preprod response fails closed immediately
    const mainnetPayload = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({ network: "mainnet" }),
        }),
    });
    assert.equal(mainnetPayload.kind, "fatal");
    if (mainnetPayload.kind === "fatal") {
      assert.equal(mainnetPayload.code, "UNSUPPORTED_NETWORK");
    }

    // Confirmed on-chain without label 84720 metadata
    const missingMeta = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({
            metadataFound: false,
            hashMatchesOnChain: false,
            onChainHash: null,
            error:
              "Transaction is confirmed on Cardano Preprod, but ExportProof metadata label 84720 was not found.",
          }),
        }),
    });
    assert.equal(missingMeta.kind, "fatal");

    // Confirmed on-chain with invalid label 84720 metadata format
    const badMetaFormat = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({
            metadataFound: false,
            hashMatchesOnChain: false,
            onChainHash: null,
            error: "Transaction contains metadata label 84720, but its format is invalid.",
          }),
        }),
    });
    assert.equal(badMetaFormat.kind, "fatal");

    // Invalid txHash or expectedHash stops without fetching
    let fetchCalled = false;
    const badInput = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: "bad-sha",
      fetchImpl: async () => {
        fetchCalled = true;
        return makeJsonResponse({});
      },
    });
    assert.equal(fetchCalled, false);
    assert.equal(badInput.kind, "fatal");
  });

  it("rejects mismatched txHash or invalid numeric blockHeight/slot shapes safely", async () => {
    const wrongTxHash = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({ txHash: "d".repeat(64) }),
        }),
    });
    assert.equal(wrongTxHash.kind, "pending");

    const invalidBlockHeight = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () =>
        makeJsonResponse({
          ok: true,
          data: makeVerificationPayload({ blockHeight: -10 }),
        }),
    });
    assert.equal(invalidBlockHeight.kind, "pending");

    const missingSlot = await fetchTxConfirmationOnce({
      txHash: SAMPLE_TX_HASH,
      expectedHash: SAMPLE_DOC_HASH,
      fetchImpl: async () => {
        const payload = makeVerificationPayload();
        delete (payload as Record<string, unknown>).slot;
        return makeJsonResponse({ ok: true, data: payload });
      },
    });
    assert.equal(missingSlot.kind, "pending");
  });

  it("re-throws AbortError for unmount cleanup and resolves polling transitions accurately", async () => {
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      () =>
        fetchTxConfirmationOnce({
          txHash: SAMPLE_TX_HASH,
          signal: controller.signal,
          fetchImpl: async () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            throw abortErr;
          },
        }),
      { name: "AbortError" }
    );

    const pendingOutcome = {
      kind: "pending" as const,
      verification: null,
      message: "Still in mempool",
    };
    const midPoll = resolveNextPollAction(pendingOutcome, 3, 12);
    assert.equal(midPoll.nextPhase, "polling");
    assert.equal(midPoll.shouldScheduleRetry, true);
    assert.equal(midPoll.shouldSyncDb, false);

    const maxPoll = resolveNextPollAction(pendingOutcome, 12, 12);
    assert.equal(maxPoll.nextPhase, "max_retries");
    assert.equal(maxPoll.shouldScheduleRetry, false);
    assert.equal(maxPoll.shouldSyncDb, false);

    const confirmedPoll = resolveNextPollAction(
      { kind: "confirmed", verification: makeVerificationPayload() as never },
      2,
      12
    );
    assert.equal(confirmedPoll.nextPhase, "confirmed");
    assert.equal(confirmedPoll.shouldSyncDb, true);
    assert.equal(confirmedPoll.shouldScheduleRetry, false);
  });
});
