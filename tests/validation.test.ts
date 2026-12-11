import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import {
  GET as getProofs,
  POST as postProof,
} from "@/app/api/proofs/route";
import {
  GET as getProofById,
  PATCH as patchProofById,
} from "@/app/api/proofs/[id]/route";
import {
  computeProofStats,
  createDraftProof,
  findDuplicateProofsByHash,
  findProofByHash,
  findProofByIdOrCode,
  findProofByTxHash,
  generateProofCode,
  getRecentVerificationEvents,
  isUuid,
  listProofs,
  logVerificationEvent,
  mapExportProofRow,
  mapVerificationEventRow,
  ProofRepoError,
  revokeProof,
  sanitizeFileName,
  sanitizeSearchQuery,
  updateProofAnchor,
  validateProofAnchorTransition,
  type ExportProofRow,
  type VerificationEventRow,
} from "@/lib/proofs-repo";
import {
  getSupabaseClient,
  getSupabaseServerClient,
  isSupabaseConfigured,
  isSupabaseServerConfigured,
  SupabaseConfigError,
} from "@/lib/supabase";
import {
  cardanoTxHashSchema,
  createProofSchema,
  proofCodeSchema,
  sha256Schema,
  updateProofAnchorSchema,
  verifyProofSchema,
} from "@/lib/validation";

const SAMPLE_HASH_A = "a".repeat(64);
const SAMPLE_TX_A = "1".repeat(64);
const SAMPLE_TX_B = "2".repeat(64);
const SAMPLE_UUID = "22222222-2222-4222-8222-222222222201";

function makeProofRow(overrides: Partial<ExportProofRow> = {}): ExportProofRow {
  return {
    id: SAMPLE_UUID,
    proof_code: "EP-2026-0001",
    exporter_id: "11111111-1111-4111-8111-111111111101",
    exporter_name: "Lanka Loom Apparel Exports (Pvt) Ltd",
    buyer_name: "Nordic Apparel Imports GmbH",
    buyer_country: "Germany",
    document_type: "commercial_invoice",
    document_reference: "INV-2026-0842",
    shipment_reference: "SHP-CMB-HAM-092",
    file_name: "Commercial_Invoice_INV-2026-0842.pdf",
    file_size_bytes: "248320",
    file_mime_type: "application/pdf",
    sha256_hash: SAMPLE_HASH_A,
    status: "draft",
    cardano_network: "preprod",
    cardano_tx_hash: null,
    cardano_block_height: null,
    cardano_slot: null,
    metadata_label: 84720,
    anchored_at: null,
    notes: "Q4 knitwear batch",
    created_at: "2026-12-11T07:00:00Z",
    updated_at: "2026-12-11T07:00:00Z",
    ...overrides,
  };
}

function makeVerificationRow(
  overrides: Partial<VerificationEventRow> = {}
): VerificationEventRow {
  return {
    id: "33333333-3333-4333-8333-333333333301",
    proof_id: SAMPLE_UUID,
    submitted_hash: SAMPLE_HASH_A,
    result: "verified",
    on_chain_checked: true,
    on_chain_match: true,
    verifier_note: "Matched label 84720 on Preprod",
    verified_at: "2026-12-11T08:00:00Z",
    ...overrides,
  };
}

type MockResponse = { data: unknown; error: { code?: string; message: string; details?: string } | null };

interface RecordedCall {
  table: string;
  op: "select" | "insert" | "update";
  columns?: string;
  payload?: unknown;
  filters: Array<{ method: string; args: unknown[] }>;
}

function createMockSupabaseClient(
  handler: (call: RecordedCall) => MockResponse
): { client: SupabaseClient; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];

  const client = {
    from(table: string) {
      const call: RecordedCall = {
        table,
        op: "select",
        filters: [],
      };

      const execute = () => {
        calls.push({
          ...call,
          filters: [...call.filters],
        });
        return Promise.resolve(handler(call));
      };

      const builder = {
        select(columns?: string) {
          if (call.op === "select") {
            call.columns = columns;
          }
          return builder;
        },
        insert(payload: unknown) {
          call.op = "insert";
          call.payload = payload;
          return builder;
        },
        update(payload: unknown) {
          call.op = "update";
          call.payload = payload;
          return builder;
        },
        eq(column: string, value: unknown) {
          call.filters.push({ method: "eq", args: [column, value] });
          return builder;
        },
        ilike(column: string, pattern: string) {
          call.filters.push({ method: "ilike", args: [column, pattern] });
          return builder;
        },
        or(expr: string) {
          call.filters.push({ method: "or", args: [expr] });
          return builder;
        },
        order(column: string, opts?: unknown) {
          call.filters.push({ method: "order", args: [column, opts] });
          return builder;
        },
        limit(count: number) {
          call.filters.push({ method: "limit", args: [count] });
          return builder;
        },
        single() {
          return execute();
        },
        maybeSingle() {
          return execute();
        },
        then<TResult1 = MockResponse, TResult2 = never>(
          onfulfilled?: ((value: MockResponse) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execute().then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  } as unknown as SupabaseClient;

  return { client, calls };
}

describe("Zod validation schemas", () => {
  it("validates and normalizes sha256Schema", () => {
    const valid = sha256Schema.safeParse(`  ${SAMPLE_HASH_A.toUpperCase()}  `);
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data, SAMPLE_HASH_A);
    }

    assert.equal(sha256Schema.safeParse("a".repeat(63)).success, false);
    assert.equal(sha256Schema.safeParse("a".repeat(65)).success, false);
    assert.equal(sha256Schema.safeParse("g".repeat(64)).success, false);
    assert.equal(sha256Schema.safeParse("").success, false);
  });

  it("validates and normalizes cardanoTxHashSchema", () => {
    const valid = cardanoTxHashSchema.safeParse(` ${"AB".repeat(32)} `);
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data, "ab".repeat(32));
    }

    assert.equal(cardanoTxHashSchema.safeParse("1234").success, false);
    assert.equal(cardanoTxHashSchema.safeParse("z".repeat(64)).success, false);
    assert.equal(cardanoTxHashSchema.safeParse("a".repeat(65)).success, false);
  });

  it("validates and normalizes proofCodeSchema", () => {
    const lower = proofCodeSchema.safeParse("  ep-2026-0001  ");
    assert.equal(lower.success, true);
    if (lower.success) {
      assert.equal(lower.data, "EP-2026-0001");
    }

    assert.equal(proofCodeSchema.safeParse("EP-2026-7K3M").success, true);
    assert.equal(proofCodeSchema.safeParse("EP-123").success, false);
    assert.equal(proofCodeSchema.safeParse("INV-2026-0001").success, false);
    assert.equal(proofCodeSchema.safeParse("EP-2026 0001").success, false);
    assert.equal(proofCodeSchema.safeParse(`EP-${"A".repeat(33)}`).success, false);
  });

  it("validates createProofSchema valid and invalid inputs", () => {
    const validPayload = {
      exporterName: "  Lanka Loom Apparel Exports (Pvt) Ltd  ",
      buyerName: "Nordic Apparel Imports GmbH",
      buyerCountry: "Germany",
      documentType: "commercial_invoice",
      documentReference: "INV-2026-0842",
      shipmentReference: null,
      fileName: "Commercial_Invoice_0842.pdf",
      fileSizeBytes: 248320,
      fileMimeType: "application/pdf",
      sha256Hash: SAMPLE_HASH_A.toUpperCase(),
      notes: "Q4 batch",
    };

    const parsed = createProofSchema.safeParse(validPayload);
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.exporterName, "Lanka Loom Apparel Exports (Pvt) Ltd");
      assert.equal(parsed.data.sha256Hash, SAMPLE_HASH_A);
    }

    assert.equal(
      createProofSchema.safeParse({ ...validPayload, exporterName: "A" }).success,
      false
    );
    assert.equal(
      createProofSchema.safeParse({ ...validPayload, documentType: "passport" }).success,
      false
    );
    assert.equal(
      createProofSchema.safeParse({ ...validPayload, fileSizeBytes: 0 }).success,
      false
    );
    assert.equal(
      createProofSchema.safeParse({ ...validPayload, fileSizeBytes: 12.5 }).success,
      false
    );
    assert.equal(
      createProofSchema.safeParse({ ...validPayload, sha256Hash: "not-a-hash" }).success,
      false
    );
    assert.equal(
      createProofSchema.safeParse({ ...validPayload, notes: "x".repeat(501) }).success,
      false
    );
  });

  it("validates updateProofAnchorSchema valid and invalid inputs", () => {
    const anchored = updateProofAnchorSchema.safeParse({
      status: "anchored",
      cardanoTxHash: SAMPLE_TX_A.toUpperCase(),
      cardanoBlockHeight: 3124500,
      cardanoSlot: 84720111,
      anchoredAt: "2026-12-11T10:00:00Z",
    });
    assert.equal(anchored.success, true);
    if (anchored.success) {
      assert.equal(anchored.data.cardanoTxHash, SAMPLE_TX_A);
    }

    assert.equal(
      updateProofAnchorSchema.safeParse({ status: "revoked" }).success,
      true
    );
    assert.equal(
      updateProofAnchorSchema.safeParse({ status: "pending" }).success,
      false
    );
    assert.equal(
      updateProofAnchorSchema.safeParse({
        status: "anchored",
        cardanoBlockHeight: -1,
      }).success,
      false
    );
    assert.equal(
      updateProofAnchorSchema.safeParse({
        status: "anchored",
        cardanoSlot: 1.5,
      }).success,
      false
    );
    assert.equal(
      updateProofAnchorSchema.safeParse({
        status: "anchored",
        cardanoTxHash: "short",
      }).success,
      false
    );
    assert.equal(
      updateProofAnchorSchema.safeParse({
        status: "anchored",
        anchoredAt: "not-a-date",
      }).success,
      false
    );
  });

  it("validates verifyProofSchema requires at least one lookup identifier", () => {
    assert.equal(verifyProofSchema.safeParse({}).success, false);
    assert.equal(
      verifyProofSchema.safeParse({ proofCode: "ep-2026-0001" }).success,
      true
    );
    assert.equal(
      verifyProofSchema.safeParse({ sha256Hash: SAMPLE_HASH_A }).success,
      true
    );
    assert.equal(
      verifyProofSchema.safeParse({ txHash: SAMPLE_TX_A }).success,
      true
    );
    assert.equal(
      verifyProofSchema.safeParse({
        proofCode: "EP-2026-0001",
        sha256Hash: SAMPLE_HASH_A,
      }).success,
      true
    );
    assert.equal(
      verifyProofSchema.safeParse({ proofCode: "BAD-CODE" }).success,
      false
    );
  });
});

describe("Proof repository mapping, helpers, and lifecycle guards", () => {
  it("maps snake_case DB rows to camelCase ExportProof and VerificationEvent", () => {
    const proof = mapExportProofRow(
      makeProofRow({
        status: "anchored",
        sha256_hash: SAMPLE_HASH_A.toUpperCase(),
        cardano_tx_hash: SAMPLE_TX_A.toUpperCase(),
        cardano_block_height: "3124500",
        cardano_slot: "84720111",
        anchored_at: "2026-12-11T09:00:00Z",
      })
    );

    assert.equal(proof.proofCode, "EP-2026-0001");
    assert.equal(proof.fileSizeBytes, 248320);
    assert.equal(proof.sha256Hash, SAMPLE_HASH_A);
    assert.equal(proof.cardanoTxHash, SAMPLE_TX_A);
    assert.equal(proof.cardanoBlockHeight, 3124500);
    assert.equal(proof.cardanoSlot, 84720111);
    assert.equal(proof.cardanoNetwork, "preprod");

    const event = mapVerificationEventRow(
      makeVerificationRow({ submitted_hash: SAMPLE_HASH_A.toUpperCase() })
    );
    assert.equal(event.proofId, SAMPLE_UUID);
    assert.equal(event.submittedHash, SAMPLE_HASH_A);
    assert.equal(event.onChainChecked, true);
    assert.equal(event.onChainMatch, true);
  });

  it("rejects invalid network or status values in DB rows", () => {
    assert.throws(
      () => mapExportProofRow(makeProofRow({ cardano_network: "mainnet" })),
      ProofRepoError
    );
    assert.throws(
      () => mapExportProofRow(makeProofRow({ status: "unknown" })),
      ProofRepoError
    );
    assert.throws(
      () => mapVerificationEventRow(makeVerificationRow({ result: "invalid" })),
      ProofRepoError
    );
  });

  it("generates valid proof codes, detects UUIDs, computes KPI stats, and sanitizes search queries", () => {
    const code = generateProofCode(2026);
    assert.equal(proofCodeSchema.safeParse(code).success, true);
    assert.ok(code.startsWith("EP-2026-"));

    assert.equal(isUuid(SAMPLE_UUID), true);
    assert.equal(isUuid("EP-2026-0001"), false);

    assert.deepEqual(
      computeProofStats(["anchored", "draft", "draft", "revoked", "anchoring"]),
      { total: 5, anchored: 1, draft: 2, revoked: 1 }
    );

    assert.equal(
      sanitizeSearchQuery("  Commercial_Invoice_(INV),*%\\\"\u0000\n  "),
      "Commercial_Invoice_ INV"
    );

    assert.equal(
      sanitizeFileName("C:\\Users\\alice\\Secrets\\Invoice_0842.pdf"),
      "Invoice_0842.pdf"
    );
    assert.equal(
      sanitizeFileName("../../etc/Commercial\r\nInvoice.pdf"),
      "CommercialInvoice.pdf"
    );
    assert.equal(sanitizeFileName("   "), "");
  });

  it("rejects empty numeric strings and invalid document types in row mappers", () => {
    assert.throws(
      () => mapExportProofRow(makeProofRow({ file_size_bytes: "" })),
      ProofRepoError
    );
    assert.throws(
      () => mapExportProofRow(makeProofRow({ document_type: "unknown_doc" })),
      ProofRepoError
    );
  });

  it("enforces immutability, audit-field preservation, and revocation lifecycle transitions", () => {
    // Anchored proof allows idempotent same-txHash confirmation backfill from null -> value
    assert.doesNotThrow(() =>
      validateProofAnchorTransition(
        {
          status: "anchored",
          cardanoTxHash: SAMPLE_TX_A,
          cardanoBlockHeight: null,
          cardanoSlot: null,
          anchoredAt: "2026-12-11T09:00:00Z",
        },
        {
          status: "anchored",
          cardanoTxHash: SAMPLE_TX_A.toUpperCase(),
          cardanoBlockHeight: 1000,
          cardanoSlot: 2000,
          anchoredAt: "2026-12-11T09:00:00.000Z",
        }
      )
    );

    // Anchored proof rejects overwriting or clearing already-confirmed blockHeight/slot/anchoredAt
    assert.throws(
      () =>
        validateProofAnchorTransition(
          {
            status: "anchored",
            cardanoTxHash: SAMPLE_TX_A,
            cardanoBlockHeight: 1000,
            cardanoSlot: 2000,
            anchoredAt: "2026-12-11T09:00:00Z",
          },
          {
            status: "anchored",
            cardanoTxHash: SAMPLE_TX_A,
            cardanoBlockHeight: 9999,
          }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    assert.throws(
      () =>
        validateProofAnchorTransition(
          {
            status: "anchored",
            cardanoTxHash: SAMPLE_TX_A,
            cardanoBlockHeight: 1000,
            cardanoSlot: 2000,
            anchoredAt: "2026-12-11T09:00:00Z",
          },
          {
            status: "revoked",
            cardanoBlockHeight: null,
            cardanoSlot: null,
            anchoredAt: null,
          }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    // Anchored proof allows revocation without altering audit fields
    assert.doesNotThrow(() =>
      validateProofAnchorTransition(
        {
          status: "anchored",
          cardanoTxHash: SAMPLE_TX_A,
          cardanoBlockHeight: 1000,
          cardanoSlot: 2000,
          anchoredAt: "2026-12-11T09:00:00Z",
        },
        { status: "revoked" }
      )
    );

    // Anchored proof rejects overwriting txHash with a different txHash
    assert.throws(
      () =>
        validateProofAnchorTransition(
          { status: "anchored", cardanoTxHash: SAMPLE_TX_A },
          { status: "anchored", cardanoTxHash: SAMPLE_TX_B }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    // Anchored proof rejects clearing txHash
    assert.throws(
      () =>
        validateProofAnchorTransition(
          { status: "anchored", cardanoTxHash: SAMPLE_TX_A },
          { status: "revoked", cardanoTxHash: null }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    // Anchored proof rejects reverting to draft/anchoring/failed
    for (const badStatus of ["draft", "anchoring", "failed"] as const) {
      assert.throws(
        () =>
          validateProofAnchorTransition(
            { status: "anchored", cardanoTxHash: SAMPLE_TX_A },
            { status: badStatus }
          ),
        (err: unknown) =>
          err instanceof ProofRepoError &&
          err.code === "CONFLICT" &&
          err.statusCode === 409
      );
    }

    // Draft proof cannot attach Cardano tx metadata while setting status to draft/failed/revoked
    assert.throws(
      () =>
        validateProofAnchorTransition(
          { status: "draft", cardanoTxHash: null },
          { status: "revoked", cardanoTxHash: SAMPLE_TX_A }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    // Revoked proof allows idempotent revocation, rejects reactivation or audit-field changes
    assert.doesNotThrow(() =>
      validateProofAnchorTransition(
        {
          status: "revoked",
          cardanoTxHash: SAMPLE_TX_A,
          cardanoBlockHeight: 1000,
          cardanoSlot: 2000,
          anchoredAt: "2026-12-11T09:00:00Z",
        },
        { status: "revoked" }
      )
    );

    assert.throws(
      () =>
        validateProofAnchorTransition(
          { status: "revoked", cardanoTxHash: SAMPLE_TX_A },
          { status: "anchored", cardanoTxHash: SAMPLE_TX_B }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    assert.throws(
      () =>
        validateProofAnchorTransition(
          {
            status: "revoked",
            cardanoTxHash: SAMPLE_TX_A,
            cardanoBlockHeight: 1000,
          },
          { status: "revoked", cardanoBlockHeight: null }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    assert.throws(
      () =>
        validateProofAnchorTransition(
          { status: "revoked", cardanoTxHash: null },
          { status: "revoked", cardanoTxHash: SAMPLE_TX_A }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );
  });

  it("throws 409 CONFLICT on optimistic concurrency race and exhausted proof_code retries", async () => {
    const draftRow = makeProofRow();
    const { client: raceClient } = createMockSupabaseClient((call) => {
      if (call.op === "select") {
        return { data: draftRow, error: null };
      }
      if (call.op === "update") {
        // Simulates concurrent update where status/updated_at no longer match
        return { data: null, error: null };
      }
      if (call.op === "insert") {
        return {
          data: null,
          error: {
            code: "23505",
            message: "duplicate key value violates unique constraint export_proofs_proof_code_key",
          },
        };
      }
      return { data: null, error: null };
    });

    await assert.rejects(
      () =>
        updateProofAnchor(
          SAMPLE_UUID,
          { status: "anchored", cardanoTxHash: SAMPLE_TX_A },
          { client: raceClient }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    await assert.rejects(
      () =>
        createDraftProof(
          {
            exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
            buyerName: "Nordic Apparel Imports GmbH",
            buyerCountry: "Germany",
            documentType: "commercial_invoice",
            documentReference: "INV-2026-0842",
            fileName: "Invoice.pdf",
            fileSizeBytes: 1024,
            fileMimeType: "application/pdf",
            sha256Hash: SAMPLE_HASH_A,
          },
          { client: raceClient }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );
  });

  it("supports CRUD, duplicate-hash lookup, revocation, and verification events against mock client", async () => {
    const anchoredRow = makeProofRow({
      status: "anchored",
      cardano_tx_hash: SAMPLE_TX_A,
      cardano_block_height: 500,
      cardano_slot: 900,
      anchored_at: "2026-12-11T09:00:00Z",
    });
    let insertAttempt = 0;

    const { client, calls } = createMockSupabaseClient((call) => {
      if (call.table === "export_proofs" && call.op === "select") {
        if (call.columns === "status") {
          return {
            data: [{ status: "anchored" }, { status: "draft" }],
            error: null,
          };
        }
        const eqFilter = call.filters.find((f) => f.method === "eq");
        if (eqFilter?.args[0] === "cardano_tx_hash") {
          return { data: anchoredRow, error: null };
        }
        if (eqFilter?.args[0] === "sha256_hash") {
          return { data: [anchoredRow], error: null };
        }
        if (
          eqFilter?.args[0] === "id" ||
          call.filters.some((f) => f.method === "ilike")
        ) {
          return { data: anchoredRow, error: null };
        }
        return { data: [anchoredRow], error: null };
      }

      if (call.table === "export_proofs" && call.op === "insert") {
        insertAttempt += 1;
        if (insertAttempt === 1) {
          return {
            data: null,
            error: {
              code: "23505",
              message: "duplicate key value violates unique constraint export_proofs_proof_code_key",
            },
          };
        }
        return { data: makeProofRow(), error: null };
      }

      if (call.table === "export_proofs" && call.op === "update") {
        const patch = call.payload as Record<string, unknown>;
        return {
          data: { ...anchoredRow, ...patch },
          error: null,
        };
      }

      if (call.table === "verification_events" && call.op === "insert") {
        return { data: makeVerificationRow(), error: null };
      }

      if (call.table === "verification_events" && call.op === "select") {
        return { data: [makeVerificationRow()], error: null };
      }

      return { data: null, error: null };
    });

    // listProofs with hash filter
    const listed = await listProofs(
      { status: "anchored", hash: SAMPLE_HASH_A.toUpperCase() },
      { client }
    );
    assert.equal(listed.total, 1);
    assert.equal(listed.stats.total, 2);
    assert.equal(listed.stats.anchored, 1);

    // createDraftProof retries automatically on proof_code 23505 collision
    const created = await createDraftProof(
      {
        exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
        buyerName: "Nordic Apparel Imports GmbH",
        buyerCountry: "Germany",
        documentType: "commercial_invoice",
        documentReference: "INV-2026-0842",
        fileName: "Invoice.pdf",
        fileSizeBytes: 1024,
        fileMimeType: "application/pdf",
        sha256Hash: SAMPLE_HASH_A,
      },
      { client }
    );
    assert.equal(created.status, "draft");
    assert.equal(insertAttempt, 2);

    // Lookups by UUID, case-insensitive code, hash, txHash
    assert.ok(await findProofByIdOrCode(SAMPLE_UUID, { client }));
    assert.ok(await findProofByIdOrCode("ep-2026-0001", { client }));
    assert.equal(await findProofByIdOrCode("invalid-id", { client }), null);
    assert.ok(await findProofByHash(SAMPLE_HASH_A, { client }));
    assert.equal(
      (await findDuplicateProofsByHash(SAMPLE_HASH_A, { client })).length,
      1
    );
    assert.ok(await findProofByTxHash(SAMPLE_TX_A, { client }));
    assert.equal(await findProofByTxHash("short", { client }), null);

    // Revoking preserves existing cardanoTxHash
    const revoked = await revokeProof("ep-2026-0001", { client });
    assert.equal(revoked?.status, "revoked");
    assert.equal(revoked?.cardanoTxHash, SAMPLE_TX_A);

    // Attempting to overwrite txHash on anchored proof throws 409 CONFLICT
    await assert.rejects(
      () =>
        updateProofAnchor(
          SAMPLE_UUID,
          { status: "anchored", cardanoTxHash: SAMPLE_TX_B },
          { client }
        ),
      (err: unknown) =>
        err instanceof ProofRepoError &&
        err.code === "CONFLICT" &&
        err.statusCode === 409
    );

    // Verification events
    const logged = await logVerificationEvent(
      {
        proofId: SAMPLE_UUID,
        submittedHash: SAMPLE_HASH_A,
        result: "verified",
        onChainChecked: true,
        onChainMatch: true,
      },
      { client }
    );
    assert.equal(logged.result, "verified");

    const recent = await getRecentVerificationEvents(SAMPLE_UUID, 5, { client });
    assert.equal(recent.length, 1);
    const nanLimitRecent = await getRecentVerificationEvents(
      SAMPLE_UUID,
      Number.NaN,
      { client }
    );
    assert.equal(nanLimitRecent.length, 1);
    assert.deepEqual(
      await getRecentVerificationEvents("not-a-uuid", 5, { client }),
      []
    );
    assert.ok(calls.length > 0);
  });
});

describe("Supabase configuration helpers", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalAnon === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon;
    }
    if (originalService === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalService;
    }
  });

  it("detects missing, whitespace, or invalid URLs and throws SupabaseConfigError", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    assert.equal(isSupabaseConfigured(), false);
    assert.equal(isSupabaseServerConfigured(), false);
    assert.throws(() => getSupabaseClient(), SupabaseConfigError);
    assert.throws(() => getSupabaseServerClient(), SupabaseConfigError);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-valid-url";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    assert.equal(isSupabaseConfigured(), false);
    assert.throws(() => getSupabaseServerClient(), SupabaseConfigError);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "   ";
    assert.equal(isSupabaseConfigured(), false);

    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    assert.equal(isSupabaseServerConfigured(), true);
    assert.ok(getSupabaseServerClient());
    assert.throws(() => getSupabaseClient(), SupabaseConfigError);
  });
});

describe("Proofs API routes validation and configuration guards", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalAnon === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon;
    }
    if (originalService === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalService;
    }
  });

  it("validates query params and returns 503 SUPABASE_UNCONFIGURED when env vars are missing", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const badStatusRes = await getProofs(
      new NextRequest("http://localhost:3000/api/proofs?status=bogus")
    );
    assert.equal(badStatusRes.status, 400);
    const badStatusJson = (await badStatusRes.json()) as { ok: false; error: { code: string } };
    assert.equal(badStatusJson.error.code, "VALIDATION_ERROR");

    const badHashRes = await getProofs(
      new NextRequest("http://localhost:3000/api/proofs?hash=not-a-sha256")
    );
    assert.equal(badHashRes.status, 400);

    const unconfiguredGet = await getProofs(
      new NextRequest(`http://localhost:3000/api/proofs?hash=${SAMPLE_HASH_A}`)
    );
    assert.equal(unconfiguredGet.status, 503);
    assert.equal(unconfiguredGet.headers.get("Cache-Control"), "no-store");
    const unconfiguredJson = (await unconfiguredGet.json()) as { ok: false; error: { code: string } };
    assert.equal(unconfiguredJson.error.code, "SUPABASE_UNCONFIGURED");

    const unconfiguredPost = await postProof(
      new NextRequest("http://localhost:3000/api/proofs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
          buyerName: "Nordic Apparel Imports GmbH",
          buyerCountry: "Germany",
          documentType: "commercial_invoice",
          documentReference: "INV-2026-0842",
          fileName: "Invoice.pdf",
          fileSizeBytes: 2048,
          fileMimeType: "application/pdf",
          sha256Hash: SAMPLE_HASH_A,
        }),
      })
    );
    assert.equal(unconfiguredPost.status, 503);
    assert.equal(unconfiguredPost.headers.get("Cache-Control"), "no-store");

    const unconfiguredDetail = await getProofById(
      new NextRequest("http://localhost:3000/api/proofs/EP-2026-0001"),
      { params: Promise.resolve({ id: "EP-2026-0001" }) }
    );
    assert.equal(unconfiguredDetail.status, 503);
    assert.equal(unconfiguredDetail.headers.get("Cache-Control"), "no-store");
  });

  it("rejects invalid JSON, invalid payloads, and anchored updates without cardanoTxHash", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const badJsonPost = await postProof(
      new NextRequest("http://localhost:3000/api/proofs", {
        method: "POST",
        body: "{not-json",
      })
    );
    assert.equal(badJsonPost.status, 400);

    const invalidPost = await postProof(
      new NextRequest("http://localhost:3000/api/proofs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exporterName: "X" }),
      })
    );
    assert.equal(invalidPost.status, 400);

    const badJsonPatch = await patchProofById(
      new NextRequest("http://localhost:3000/api/proofs/EP-2026-0001", {
        method: "PATCH",
        body: "{bad",
      }),
      { params: Promise.resolve({ id: "EP-2026-0001" }) }
    );
    assert.equal(badJsonPatch.status, 400);

    const missingTxPatch = await patchProofById(
      new NextRequest("http://localhost:3000/api/proofs/EP-2026-0001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "anchored" }),
      }),
      { params: Promise.resolve({ id: "EP-2026-0001" }) }
    );
    assert.equal(missingTxPatch.status, 400);

    const revokeUnconfigured = await patchProofById(
      new NextRequest("http://localhost:3000/api/proofs/EP-2026-0001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "revoked" }),
      }),
      { params: Promise.resolve({ id: "EP-2026-0001" }) }
    );
    assert.equal(revokeUnconfigured.status, 503);
  });
});
