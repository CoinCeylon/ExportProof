import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildVerifyLookupRequest,
  formatVerifyTimestamp,
  getVerificationOutcomeMeta,
  parseProofDetailApiResponse,
  parseVerifyApiResponse,
} from "../src/components/verify/verify-utils";

const VALID_HEX = "a".repeat(64);

describe("Issue #11 public verification portal helpers", () => {
  it("builds valid lookup payloads for proofCode, txHash, and file modes", () => {
    const codeReq = buildVerifyLookupRequest("proofCode", " ep-2026-0001 ");
    assert.deepEqual(codeReq, {
      ok: true,
      payload: { proofCode: "EP-2026-0001" },
    });

    const txReq = buildVerifyLookupRequest("txHash", VALID_HEX.toUpperCase());
    assert.deepEqual(txReq, {
      ok: true,
      payload: { txHash: VALID_HEX },
    });

    const fileReq = buildVerifyLookupRequest("file", "", VALID_HEX.toUpperCase());
    assert.deepEqual(fileReq, {
      ok: true,
      payload: { sha256Hash: VALID_HEX },
    });
  });

  it("rejects malformed proof codes, tx hashes, and missing file hashes", () => {
    const badCode = buildVerifyLookupRequest("proofCode", "BAD-CODE");
    assert.equal(badCode.ok, false);

    const badTx = buildVerifyLookupRequest("txHash", "1234");
    assert.equal(badTx.ok, false);

    const missingFile = buildVerifyLookupRequest("file", "", null);
    assert.equal(missingFile.ok, false);
  });

  it("exposes outcome metadata for every VerificationResult state", () => {
    for (const result of [
      "verified",
      "mismatch",
      "revoked",
      "unanchored",
      "not_found",
    ] as const) {
      const meta = getVerificationOutcomeMeta(result);
      assert.ok(meta.title.length > 0);
      assert.ok(meta.badgeLabel.length > 0);
      assert.ok(meta.containerClassName.length > 0);
    }
  });

  it("formats UTC timestamps deterministically and guards invalid inputs", () => {
    assert.equal(
      formatVerifyTimestamp("2026-12-10T10:05:09.000Z"),
      "2026-12-10 10:05:09 UTC"
    );
    assert.equal(formatVerifyTimestamp("not-a-date"), "—");
    assert.equal(formatVerifyTimestamp(null), "—");
  });

  it("parses API envelopes and 404/error states defensively", () => {
    const verifyErr = parseVerifyApiResponse(false, {
      ok: false,
      error: { message: "Supabase unavailable" },
    });
    assert.deepEqual(verifyErr, { ok: false, error: "Supabase unavailable" });

    const detailNotFound = parseProofDetailApiResponse(false, 404, {
      ok: false,
      error: { message: "Export proof not found." },
    });
    assert.deepEqual(detailNotFound, {
      ok: false,
      notFound: true,
      error: "Export proof not found.",
    });
  });
});
