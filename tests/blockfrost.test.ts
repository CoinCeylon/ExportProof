import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { verifyCardanoProofTx } from "@/lib/blockfrost";
import { GET } from "@/app/api/cardano/tx/[txHash]/route";
import { EXPORTPROOF_METADATA_LABEL } from "@/types/cardano";

const SAMPLE_TX_HASH = "a".repeat(64);
const SAMPLE_DOC_HASH = "b".repeat(64);
const DIFFERENT_DOC_HASH = "c".repeat(64);
const TEST_PROJECT_ID = "preprod_test_secret_key_do_not_leak";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Blockfrost Preprod transaction verification", () => {
  const originalProjectId = process.env.BLOCKFROST_PROJECT_ID;
  const originalNetwork = process.env.CARDANO_NETWORK;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.BLOCKFROST_PROJECT_ID = TEST_PROJECT_ID;
    process.env.CARDANO_NETWORK = "preprod";
  });

  afterEach(() => {
    if (originalProjectId === undefined) {
      delete process.env.BLOCKFROST_PROJECT_ID;
    } else {
      process.env.BLOCKFROST_PROJECT_ID = originalProjectId;
    }

    if (originalNetwork === undefined) {
      delete process.env.CARDANO_NETWORK;
    } else {
      process.env.CARDANO_NETWORK = originalNetwork;
    }

    globalThis.fetch = originalFetch;
  });

  it("verifies confirmed Preprod tx with label 84720 metadata and matching expectedHash", async () => {
    const requestedUrls: string[] = [];
    const observedRedirects: Array<RequestRedirect | undefined> = [];
    let observedProjectIdHeader: string | null = null;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      requestedUrls.push(url);
      observedRedirects.push(init?.redirect);
      const headers = new Headers(init?.headers);
      observedProjectIdHeader = headers.get("project_id");

      if (url.endsWith(`/txs/${SAMPLE_TX_HASH}`)) {
        return makeJsonResponse({
          hash: SAMPLE_TX_HASH,
          block_height: 3_124_500,
          slot: 84_720_111,
          block_time: 1_765_436_400, // 2025-12-11T07:00:00.000Z
        });
      }

      if (url.endsWith(`/txs/${SAMPLE_TX_HASH}/metadata`)) {
        return makeJsonResponse([
          { label: "674", json_metadata: { msg: ["unrelated"] } },
          {
            label: ` ${EXPORTPROOF_METADATA_LABEL} `,
            json_metadata: {
              app: "ExportProof",
              ver: "1.0",
              code: "EP-2026-0001",
              hash: SAMPLE_DOC_HASH.toUpperCase(),
              type: "commercial_invoice",
              ref: "INV-2026-0842",
              ts: "2026-12-11T07:00:00Z",
            },
          },
        ]);
      }

      return makeJsonResponse({ error: "Not Found" }, 404);
    };

    const result = await verifyCardanoProofTx(
      SAMPLE_TX_HASH.toUpperCase(),
      `  ${SAMPLE_DOC_HASH.toUpperCase()}  `,
      { fetchImpl: mockFetch }
    );

    assert.equal(result.txHash, SAMPLE_TX_HASH);
    assert.equal(result.network, "preprod");
    assert.equal(result.foundOnChain, true);
    assert.equal(result.metadataFound, true);
    assert.equal(result.hashMatchesOnChain, true);
    assert.equal(result.onChainHash, SAMPLE_DOC_HASH);
    assert.equal(result.onChainProofCode, "EP-2026-0001");
    assert.equal(result.blockHeight, 3_124_500);
    assert.equal(result.slot, 84_720_111);
    assert.equal(result.blockTimeIso, "2025-12-11T07:00:00.000Z");
    assert.equal(
      result.explorerUrl,
      `https://preprod.cardanoscan.io/transaction/${SAMPLE_TX_HASH}`
    );
    assert.equal(result.error, undefined);

    assert.equal(observedProjectIdHeader, TEST_PROJECT_ID);
    assert.deepEqual(observedRedirects, ["error", "error"]);
    assert.equal(requestedUrls.length, 2);
    assert.ok(
      requestedUrls.every((url) =>
        url.startsWith("https://cardano-preprod.blockfrost.io/api/v0/txs/")
      )
    );
  });

  it("returns hashMatchesOnChain=false when expectedHash differs or is omitted", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith(`/txs/${SAMPLE_TX_HASH}`)) {
        return makeJsonResponse({
          block_height: 100,
          slot: 200,
          block_time: 1_765_436_400,
        });
      }
      return makeJsonResponse([
        {
          label: String(EXPORTPROOF_METADATA_LABEL),
          json_metadata: {
            code: "EP-2026-0002",
            hash: SAMPLE_DOC_HASH,
          },
        },
      ]);
    };

    const mismatch = await verifyCardanoProofTx(
      SAMPLE_TX_HASH,
      DIFFERENT_DOC_HASH,
      { fetchImpl: mockFetch }
    );
    assert.equal(mismatch.foundOnChain, true);
    assert.equal(mismatch.metadataFound, true);
    assert.equal(mismatch.onChainHash, SAMPLE_DOC_HASH);
    assert.equal(mismatch.hashMatchesOnChain, false);
    assert.equal(mismatch.error, undefined);

    const omitted = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: mockFetch,
    });
    assert.equal(omitted.foundOnChain, true);
    assert.equal(omitted.metadataFound, true);
    assert.equal(omitted.onChainHash, SAMPLE_DOC_HASH);
    assert.equal(omitted.hashMatchesOnChain, false);
    assert.equal(omitted.error, undefined);
  });

  it("handles missing label 84720, 404 metadata, invalid metadata format, and missing/invalid hash", async () => {
    const txOk = () =>
      makeJsonResponse({
        block_height: 555,
        slot: 999,
        block_time: 1_765_436_400,
      });

    // Empty array metadata
    const emptyMeta = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata") ? makeJsonResponse([]) : txOk(),
    });
    assert.equal(emptyMeta.foundOnChain, true);
    assert.equal(emptyMeta.metadataFound, false);
    assert.equal(emptyMeta.blockHeight, 555);
    assert.ok(emptyMeta.error?.includes("84720"));

    // 404 metadata after 200 tx
    const meta404 = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse({ error: "Not Found" }, 404)
          : txOk(),
    });
    assert.equal(meta404.foundOnChain, true);
    assert.equal(meta404.metadataFound, false);
    assert.equal(meta404.blockHeight, 555);
    assert.ok(meta404.error?.includes("84720"));

    // Label 84720 present with non-object json_metadata
    const invalidFormat = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse([
              { label: String(EXPORTPROOF_METADATA_LABEL), json_metadata: ["bad"] },
            ])
          : txOk(),
    });
    assert.equal(invalidFormat.foundOnChain, true);
    assert.equal(invalidFormat.metadataFound, false);
    assert.ok(invalidFormat.error?.toLowerCase().includes("format is invalid"));

    // Label 84720 object present without valid SHA-256 hash
    const missingHash = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse([
              {
                label: String(EXPORTPROOF_METADATA_LABEL),
                json_metadata: { code: "   ", hash: "not-a-sha256" },
              },
            ])
          : txOk(),
    });
    assert.equal(missingHash.foundOnChain, true);
    assert.equal(missingHash.metadataFound, true);
    assert.equal(missingHash.onChainHash, null);
    assert.equal(missingHash.onChainProofCode, null);
    assert.equal(missingHash.hashMatchesOnChain, false);
    assert.ok(missingHash.error?.toLowerCase().includes("no valid 64-character"));
  });

  it("fetches /txs/{hash} first and stops on 404 without calling /metadata", async () => {
    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      requestedUrls.push(String(input));
      return makeJsonResponse({ status_code: 404, error: "Not Found" }, 404);
    };

    const result = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: mockFetch,
    });

    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].endsWith(`/txs/${SAMPLE_TX_HASH}`));
    assert.equal(result.foundOnChain, false);
    assert.equal(result.metadataFound, false);
    assert.equal(result.hashMatchesOnChain, false);
    assert.equal(result.blockHeight, null);
    assert.ok(result.error?.toLowerCase().includes("mempool"));
  });

  it("preserves foundOnChain and block info when metadata fetch errors or times out", async () => {
    const txOk = () =>
      makeJsonResponse({
        block_height: 1234,
        slot: 5678,
        block_time: 1_765_436_400,
      });

    const metaRateLimited = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse({ error: "Too Many Requests" }, 429)
          : txOk(),
    });
    assert.equal(metaRateLimited.foundOnChain, true);
    assert.equal(metaRateLimited.blockHeight, 1234);
    assert.equal(metaRateLimited.slot, 5678);
    assert.equal(metaRateLimited.metadataFound, false);
    assert.ok(metaRateLimited.error?.toLowerCase().includes("rate limit"));

    const metaTimeout = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) => {
        if (String(input).endsWith("/metadata")) {
          const timeoutErr = new Error("Aborted");
          timeoutErr.name = "TimeoutError";
          throw timeoutErr;
        }
        return txOk();
      },
    });
    assert.equal(metaTimeout.foundOnChain, true);
    assert.equal(metaTimeout.blockHeight, 1234);
    assert.equal(metaTimeout.metadataFound, false);
    assert.ok(metaTimeout.error?.toLowerCase().includes("timed out"));
  });

  it("guards against invalid inputs, malformed JSON, and out-of-range numeric fields", async () => {
    let fetchCalls = 0;
    const countingFetch: typeof fetch = async () => {
      fetchCalls++;
      return makeJsonResponse({});
    };

    const invalidTx = await verifyCardanoProofTx("bad-tx", undefined, {
      fetchImpl: countingFetch,
    });
    assert.equal(fetchCalls, 0);
    assert.equal(invalidTx.foundOnChain, false);
    assert.equal(invalidTx.explorerUrl, "");
    assert.ok(invalidTx.error?.toLowerCase().includes("invalid cardano transaction hash"));

    const invalidExpected = await verifyCardanoProofTx(SAMPLE_TX_HASH, "bad-sha", {
      fetchImpl: countingFetch,
    });
    assert.equal(fetchCalls, 0);
    assert.equal(invalidExpected.foundOnChain, false);
    assert.ok(invalidExpected.error?.toLowerCase().includes("expected sha-256"));

    // Non-object tx payload
    const badTxShape = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: async () => makeJsonResponse(["unexpected-array"]),
    });
    assert.equal(badTxShape.foundOnChain, false);
    assert.ok(badTxShape.error?.toLowerCase().includes("malformed transaction payload"));

    // Invalid tx JSON
    const badTxJson = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: async () => new Response("not-json", { status: 200 }),
    });
    assert.equal(badTxJson.foundOnChain, false);
    assert.ok(badTxJson.error?.toLowerCase().includes("unable to parse transaction"));

    // Non-array metadata JSON
    const badMetaShape = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse({ not: "an-array" })
          : makeJsonResponse({ block_height: 10, slot: 20, block_time: 1_765_436_400 }),
    });
    assert.equal(badMetaShape.foundOnChain, true);
    assert.equal(badMetaShape.metadataFound, false);
    assert.ok(badMetaShape.error?.toLowerCase().includes("malformed transaction metadata"));

    // Out-of-range block_time and negative/float block_height & slot
    const weirdNumbers = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async (input) =>
        String(input).endsWith("/metadata")
          ? makeJsonResponse([
              {
                label: String(EXPORTPROOF_METADATA_LABEL),
                json_metadata: { code: "EP-2026-0010", hash: SAMPLE_DOC_HASH },
              },
            ])
          : makeJsonResponse({ block_height: -5, slot: 12.5, block_time: 1e20 }),
    });
    assert.equal(weirdNumbers.foundOnChain, true);
    assert.equal(weirdNumbers.metadataFound, true);
    assert.equal(weirdNumbers.hashMatchesOnChain, true);
    assert.equal(weirdNumbers.blockHeight, null);
    assert.equal(weirdNumbers.slot, null);
    assert.equal(weirdNumbers.blockTimeIso, null);
  });

  it("blocks unconfigured, whitespace, mainnet, and preview keys plus non-preprod networks", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return makeJsonResponse({});
    };

    delete process.env.BLOCKFROST_PROJECT_ID;
    const unconfigured = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: mockFetch,
    });
    assert.equal(called, false);
    assert.equal(unconfigured.foundOnChain, false);
    assert.ok(unconfigured.error?.toLowerCase().includes("preprod"));

    process.env.BLOCKFROST_PROJECT_ID = "   ";
    const whitespaceKey = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: mockFetch,
    });
    assert.equal(called, false);
    assert.equal(whitespaceKey.foundOnChain, false);

    for (const badKey of ["mainnet_secret_key", "preview_secret_key", "random_key"]) {
      process.env.BLOCKFROST_PROJECT_ID = badKey;
      const res = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
        fetchImpl: mockFetch,
      });
      assert.equal(called, false);
      assert.equal(res.foundOnChain, false);
      assert.ok(res.error?.toLowerCase().includes("preprod"));
      assert.equal(JSON.stringify(res).includes(badKey), false);
    }

    process.env.BLOCKFROST_PROJECT_ID = TEST_PROJECT_ID;
    process.env.CARDANO_NETWORK = "mainnet";
    const mainnetEnv = await verifyCardanoProofTx(SAMPLE_TX_HASH, undefined, {
      fetchImpl: mockFetch,
    });
    assert.equal(called, false);
    assert.equal(mainnetEnv.foundOnChain, false);
    assert.ok(mainnetEnv.error?.toLowerCase().includes("preprod"));
  });

  it("handles 402/403, 429, 5xx, timeout, and network failures without leaking keys", async () => {
    const authErr = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async () => makeJsonResponse({ error: "Forbidden" }, 403),
    });
    assert.equal(authErr.foundOnChain, false);
    assert.ok(authErr.error?.toLowerCase().includes("authentication"));
    assert.equal(JSON.stringify(authErr).includes(TEST_PROJECT_ID), false);

    const rateLimited = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async () => makeJsonResponse({ error: "Too Many Requests" }, 429),
    });
    assert.equal(rateLimited.foundOnChain, false);
    assert.ok(rateLimited.error?.toLowerCase().includes("rate limit"));
    assert.equal(JSON.stringify(rateLimited).includes(TEST_PROJECT_ID), false);

    const serverError = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async () => new Response("<html>Bad Gateway</html>", { status: 502 }),
    });
    assert.equal(serverError.foundOnChain, false);
    assert.ok(serverError.error?.includes("502"));
    assert.equal(JSON.stringify(serverError).includes(TEST_PROJECT_ID), false);

    const timeoutError = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async () => {
        const err = new Error("Request timed out");
        err.name = "TimeoutError";
        throw err;
      },
    });
    assert.equal(timeoutError.foundOnChain, false);
    assert.ok(timeoutError.error?.toLowerCase().includes("timed out"));

    const networkError = await verifyCardanoProofTx(SAMPLE_TX_HASH, SAMPLE_DOC_HASH, {
      fetchImpl: async () => {
        throw new Error(`Socket failed with ${TEST_PROJECT_ID}`);
      },
    });
    assert.equal(networkError.foundOnChain, false);
    assert.ok(networkError.error?.toLowerCase().includes("unable to reach"));
    assert.equal(JSON.stringify(networkError).includes(TEST_PROJECT_ID), false);
  });

  it("GET /api/cardano/tx/[txHash] validates Zod inputs, surfaces 503 config errors, and returns OnChainTxVerification", async () => {
    // 1. Invalid txHash -> 400
    const badTxRes = await GET(
      new NextRequest("http://localhost:3000/api/cardano/tx/not-a-hash"),
      { params: Promise.resolve({ txHash: "not-a-hash" }) }
    );
    assert.equal(badTxRes.status, 400);
    const badTxBody = await badTxRes.json();
    assert.equal(badTxBody.ok, false);
    assert.equal(badTxBody.error.code, "INVALID_TX_HASH");

    // 2. Invalid expectedHash query param -> 400
    const badExpectedRes = await GET(
      new NextRequest(
        `http://localhost:3000/api/cardano/tx/${SAMPLE_TX_HASH}?expectedHash=xyz`
      ),
      { params: Promise.resolve({ txHash: SAMPLE_TX_HASH }) }
    );
    assert.equal(badExpectedRes.status, 400);
    const badExpectedBody = await badExpectedRes.json();
    assert.equal(badExpectedBody.ok, false);
    assert.equal(badExpectedBody.error.code, "INVALID_EXPECTED_HASH");

    // 3. Unconfigured server -> 503 with Cache-Control: no-store
    delete process.env.BLOCKFROST_PROJECT_ID;
    const unconfiguredRes = await GET(
      new NextRequest(`http://localhost:3000/api/cardano/tx/${SAMPLE_TX_HASH}`),
      { params: Promise.resolve({ txHash: SAMPLE_TX_HASH }) }
    );
    assert.equal(unconfiguredRes.status, 503);
    assert.equal(unconfiguredRes.headers.get("cache-control"), "no-store");
    const unconfiguredBody = await unconfiguredRes.json();
    assert.equal(unconfiguredBody.ok, false);
    assert.equal(unconfiguredBody.error.code, "BLOCKFROST_NOT_CONFIGURED");
    process.env.BLOCKFROST_PROJECT_ID = TEST_PROJECT_ID;

    // 4. Pending/404 tx -> 200 with foundOnChain: false
    globalThis.fetch = async () => makeJsonResponse({ error: "Not Found" }, 404);
    const pendingRes = await GET(
      new NextRequest(
        `http://localhost:3000/api/cardano/tx/${SAMPLE_TX_HASH}?expectedHash=`
      ),
      { params: Promise.resolve({ txHash: SAMPLE_TX_HASH }) }
    );
    assert.equal(pendingRes.status, 200);
    const pendingBody = await pendingRes.json();
    assert.equal(pendingBody.ok, true);
    assert.equal(pendingBody.data.foundOnChain, false);

    // 5. Confirmed tx with uppercase params -> 200 with normalized data and no key leak
    globalThis.fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith(`/txs/${SAMPLE_TX_HASH}`)) {
        return makeJsonResponse({
          block_height: 777,
          slot: 888,
          block_time: 1_765_436_400,
        });
      }
      return makeJsonResponse([
        {
          label: String(EXPORTPROOF_METADATA_LABEL),
          json_metadata: {
            code: "EP-2026-0099",
            hash: SAMPLE_DOC_HASH,
          },
        },
      ]);
    };

    const okRes = await GET(
      new NextRequest(
        `http://localhost:3000/api/cardano/tx/${SAMPLE_TX_HASH.toUpperCase()}?expectedHash=${SAMPLE_DOC_HASH.toUpperCase()}`
      ),
      { params: Promise.resolve({ txHash: SAMPLE_TX_HASH.toUpperCase() }) }
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("cache-control"), "no-store");
    const okBody = await okRes.json();
    assert.equal(okBody.ok, true);
    assert.equal(okBody.data.txHash, SAMPLE_TX_HASH);
    assert.equal(okBody.data.foundOnChain, true);
    assert.equal(okBody.data.metadataFound, true);
    assert.equal(okBody.data.hashMatchesOnChain, true);
    assert.equal(okBody.data.onChainProofCode, "EP-2026-0099");
    assert.equal(JSON.stringify(okBody).includes(TEST_PROJECT_ID), false);
  });
});
