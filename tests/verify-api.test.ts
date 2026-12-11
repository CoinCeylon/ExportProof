import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { POST as verifyPostRoute } from "../src/app/api/verify/route";
import type { LogVerificationEventInput } from "../src/lib/proofs-repo";
import { verifyExportProof } from "../src/lib/verify-proof";
import type { OnChainTxVerification } from "../src/types/cardano";
import type { ExportProof, VerificationEvent } from "../src/types/export-proof";

const SAMPLE_HASH =
  "a".repeat(64);
const TAMPERED_HASH =
  "b".repeat(64);
const SAMPLE_TX_HASH =
  "c".repeat(64);

function makeProof(overrides: Partial<ExportProof> = {}): ExportProof {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    proofCode: "EP-2026-0001",
    exporterId: null,
    exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
    buyerName: "Nordic Apparel Imports GmbH",
    buyerCountry: "Germany",
    documentType: "commercial_invoice",
    documentReference: "INV-2026-0842",
    shipmentReference: "SHP-CMB-HAM-092",
    fileName: "Commercial_Invoice_SL_Apparel_2026.pdf",
    fileSizeBytes: 124500,
    fileMimeType: "application/pdf",
    sha256Hash: SAMPLE_HASH,
    status: "anchored",
    cardanoNetwork: "preprod",
    cardanoTxHash: SAMPLE_TX_HASH,
    cardanoBlockHeight: 3100123,
    cardanoSlot: 88991122,
    metadataLabel: 84720,
    anchoredAt: "2026-12-10T10:00:00.000Z",
    notes: null,
    createdAt: "2026-12-10T09:55:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

function makeOnChain(
  overrides: Partial<OnChainTxVerification> = {}
): OnChainTxVerification {
  return {
    txHash: SAMPLE_TX_HASH,
    network: "preprod",
    foundOnChain: true,
    metadataFound: true,
    hashMatchesOnChain: true,
    onChainHash: SAMPLE_HASH,
    onChainProofCode: "EP-2026-0001",
    blockHeight: 3100123,
    slot: 88991122,
    blockTimeIso: "2026-12-10T10:00:00.000Z",
    explorerUrl: `https://preprod.cardanoscan.io/transaction/${SAMPLE_TX_HASH}`,
    ...overrides,
  };
}

function makeEventStub(logged: LogVerificationEventInput[]) {
  return async (input: LogVerificationEventInput): Promise<VerificationEvent> => {
    logged.push(input);
    return {
      id: "22222222-2222-4222-8222-222222222222",
      proofId: input.proofId,
      submittedHash: input.submittedHash ?? null,
      result: input.result,
      onChainChecked: Boolean(input.onChainChecked),
      onChainMatch: input.onChainMatch ?? null,
      verifierNote: input.verifierNote ?? null,
      verifiedAt: "2026-12-11T12:00:00.000Z",
    };
  };
}

describe("Issue #10 verifyExportProof service", () => {
  it("returns verified with live Blockfrost details when hash and on-chain metadata match", async () => {
    const logged: LogVerificationEventInput[] = [];
    const proof = makeProof();
    const onChain = makeOnChain();

    const response = await verifyExportProof(
      { proofCode: "EP-2026-0001", sha256Hash: SAMPLE_HASH.toUpperCase() },
      {
        findProofByIdOrCode: async () => proof,
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () => onChain,
        logVerificationEvent: makeEventStub(logged),
        now: () => "2026-12-11T12:00:00.000Z",
      }
    );

    assert.equal(response.result, "verified");
    assert.equal(response.hashMatch, true);
    assert.equal(response.proof?.proofCode, "EP-2026-0001");
    assert.equal(response.onChain?.blockHeight, 3100123);
    assert.equal(response.onChain?.slot, 88991122);
    assert.equal(response.verifiedAt, "2026-12-11T12:00:00.000Z");
    assert.equal(logged.length, 1);
    assert.equal(logged[0]?.result, "verified");
    assert.equal(logged[0]?.onChainChecked, true);
    assert.equal(logged[0]?.onChainMatch, true);
  });

  it("returns mismatch with hashMatch=false when submitted SHA-256 differs from proof", async () => {
    const logged: LogVerificationEventInput[] = [];
    let blockfrostCalled = false;

    const response = await verifyExportProof(
      { proofCode: "EP-2026-0001", sha256Hash: TAMPERED_HASH },
      {
        findProofByIdOrCode: async () => makeProof(),
        verifyCardanoProofTx: async () => {
          blockfrostCalled = true;
          return makeOnChain();
        },
        logVerificationEvent: makeEventStub(logged),
      }
    );

    assert.equal(response.result, "mismatch");
    assert.equal(response.hashMatch, false);
    assert.equal(response.onChain, null);
    assert.equal(blockfrostCalled, false);
    assert.equal(logged.length, 1);
    assert.equal(logged[0]?.result, "mismatch");
    assert.equal(logged[0]?.submittedHash, TAMPERED_HASH);
  });

  it("returns mismatch when on-chain Cardano metadata conflicts with proof hash", async () => {
    const logged: LogVerificationEventInput[] = [];

    const response = await verifyExportProof(
      { proofCode: "EP-2026-0001", sha256Hash: SAMPLE_HASH },
      {
        findProofByIdOrCode: async () => makeProof(),
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () =>
          makeOnChain({
            hashMatchesOnChain: false,
            onChainHash: TAMPERED_HASH,
          }),
        logVerificationEvent: makeEventStub(logged),
      }
    );

    assert.equal(response.result, "mismatch");
    assert.equal(response.hashMatch, false);
    assert.equal(logged[0]?.result, "mismatch");
    assert.equal(logged[0]?.onChainChecked, true);
    assert.equal(logged[0]?.onChainMatch, false);
  });

  it("returns revoked for revoked proofs without calling Blockfrost", async () => {
    const logged: LogVerificationEventInput[] = [];
    let blockfrostCalled = false;

    const response = await verifyExportProof(
      { proofCode: "EP-2026-0001", sha256Hash: SAMPLE_HASH },
      {
        findProofByIdOrCode: async () => makeProof({ status: "revoked" }),
        verifyCardanoProofTx: async () => {
          blockfrostCalled = true;
          return makeOnChain();
        },
        logVerificationEvent: makeEventStub(logged),
      }
    );

    assert.equal(response.result, "revoked");
    assert.equal(response.hashMatch, true);
    assert.equal(blockfrostCalled, false);
    assert.equal(logged[0]?.result, "revoked");
  });

  it("returns not_found when proofCode does not match without falling back to sha256Hash", async () => {
    const logged: LogVerificationEventInput[] = [];
    let hashLookupCalled = false;

    const response = await verifyExportProof(
      { proofCode: "EP-2026-9999", sha256Hash: SAMPLE_HASH },
      {
        findProofByIdOrCode: async () => null,
        findProofByHash: async () => {
          hashLookupCalled = true;
          return makeProof();
        },
        logVerificationEvent: makeEventStub(logged),
      }
    );

    assert.equal(response.result, "not_found");
    assert.equal(response.proof, null);
    assert.equal(response.hashMatch, null);
    assert.equal(hashLookupCalled, false);
    assert.equal(logged.length, 0);
  });

  it("resolves by txHash and sha256Hash in priority order", async () => {
    const logged: LogVerificationEventInput[] = [];

    const txResponse = await verifyExportProof(
      { txHash: SAMPLE_TX_HASH },
      {
        findProofByTxHash: async () => makeProof(),
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () => makeOnChain(),
        logVerificationEvent: makeEventStub(logged),
      }
    );
    assert.equal(txResponse.result, "verified");
    assert.equal(txResponse.hashMatch, null);

    const hashResponse = await verifyExportProof(
      { sha256Hash: SAMPLE_HASH },
      {
        findProofByHash: async () => makeProof(),
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () => makeOnChain(),
        logVerificationEvent: makeEventStub(logged),
      }
    );
    assert.equal(hashResponse.result, "verified");
    assert.equal(hashResponse.hashMatch, true);
  });

  it("returns unanchored when proof has no cardanoTxHash or tx is not yet confirmed", async () => {
    const logged: LogVerificationEventInput[] = [];

    const draftResponse = await verifyExportProof(
      { proofCode: "EP-2026-0001" },
      {
        findProofByIdOrCode: async () =>
          makeProof({ status: "draft", cardanoTxHash: null }),
        logVerificationEvent: makeEventStub(logged),
      }
    );
    assert.equal(draftResponse.result, "unanchored");
    assert.equal(draftResponse.onChain, null);

    const pendingResponse = await verifyExportProof(
      { proofCode: "EP-2026-0001" },
      {
        findProofByIdOrCode: async () => makeProof(),
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () =>
          makeOnChain({
            foundOnChain: false,
            metadataFound: false,
            hashMatchesOnChain: false,
            error: "Transaction not found on Cardano Preprod yet.",
          }),
        logVerificationEvent: makeEventStub(logged),
      }
    );
    assert.equal(pendingResponse.result, "unanchored");
    assert.equal(pendingResponse.onChain?.foundOnChain, false);
  });

  it("keeps audit logging non-blocking when logVerificationEvent throws", async () => {
    const response = await verifyExportProof(
      { proofCode: "EP-2026-0001", sha256Hash: SAMPLE_HASH },
      {
        findProofByIdOrCode: async () => makeProof(),
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () => makeOnChain(),
        logVerificationEvent: async () => {
          throw new Error("Simulated audit insert failure");
        },
      }
    );

    assert.equal(response.result, "verified");
  });
});

describe("POST /api/verify route validation and config guards", () => {
  it("rejects invalid JSON and empty verification payloads with 400", async () => {
    const badJsonReq = new NextRequest("http://localhost:3000/api/verify", {
      method: "POST",
      body: "{not-json",
      headers: { "Content-Type": "application/json" },
    });
    const badJsonRes = await verifyPostRoute(badJsonReq);
    assert.equal(badJsonRes.status, 400);
    assert.equal(badJsonRes.headers.get("Cache-Control"), "no-store");

    const emptyReq = new NextRequest("http://localhost:3000/api/verify", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });
    const emptyRes = await verifyPostRoute(emptyReq);
    assert.equal(emptyRes.status, 400);
    const emptyBody = (await emptyRes.json()) as {
      ok: boolean;
      error: { code: string };
    };
    assert.equal(emptyBody.ok, false);
    assert.equal(emptyBody.error.code, "VALIDATION_ERROR");
  });

  it("returns 503 SUPABASE_UNCONFIGURED when Supabase env vars are missing", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const req = new NextRequest("http://localhost:3000/api/verify", {
        method: "POST",
        body: JSON.stringify({ proofCode: "EP-2026-0001" }),
        headers: { "Content-Type": "application/json" },
      });
      const res = await verifyPostRoute(req);
      assert.equal(res.status, 503);
      assert.equal(res.headers.get("Cache-Control"), "no-store");
      const body = (await res.json()) as {
        ok: boolean;
        error: { code: string };
      };
      assert.equal(body.ok, false);
      assert.equal(body.error.code, "SUPABASE_UNCONFIGURED");
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
      if (prevService !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
    }
  });
});
