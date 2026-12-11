import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProofsApiUrl,
  filterProofs,
  formatProofDate,
  getProofStatusMeta,
  hasValidCardanoTxHash,
  isProofAnchoredOnChain,
  MAX_DASHBOARD_SEARCH_LENGTH,
} from "@/components/dashboard/dashboard-utils";
import { PROOF_STATUSES, type ExportProof } from "@/types/export-proof";

const SAMPLE_TX_HASH = "a".repeat(64);
const SAMPLE_SHA256 = "b".repeat(64);

function makeProof(overrides: Partial<ExportProof> = {}): ExportProof {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    proofCode: "EP-2026-0001",
    exporterId: null,
    exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
    buyerName: "Nordic Apparel Imports GmbH",
    buyerCountry: "Germany",
    documentType: "commercial_invoice",
    documentReference: "INV-2026-0842",
    shipmentReference: "SHP-CMB-HAM-092",
    fileName: "Commercial_Invoice_0842.pdf",
    fileSizeBytes: 245120,
    fileMimeType: "application/pdf",
    sha256Hash: SAMPLE_SHA256,
    status: "anchored",
    cardanoNetwork: "preprod",
    cardanoTxHash: SAMPLE_TX_HASH,
    cardanoBlockHeight: 123456,
    cardanoSlot: 98765432,
    metadataLabel: 84720,
    anchoredAt: "2026-12-11T07:00:00Z",
    notes: "Q4 knitwear batch",
    createdAt: "2026-12-11T06:55:00Z",
    updatedAt: "2026-12-11T07:00:00Z",
    ...overrides,
  };
}

describe("Issue #2 Exporter Dashboard helpers", () => {
  it("builds GET /api/proofs query URLs with safe encoding and length bounds", () => {
    assert.equal(buildProofsApiUrl({}), "/api/proofs");
    assert.equal(buildProofsApiUrl({ status: "all", q: "" }), "/api/proofs");
    assert.equal(
      buildProofsApiUrl({ q: "EP-2026-0001" }),
      "/api/proofs?q=EP-2026-0001"
    );
    assert.equal(
      buildProofsApiUrl({ status: "anchored", q: "  Nordic  " }),
      "/api/proofs?status=anchored&q=Nordic"
    );
    assert.equal(
      buildProofsApiUrl({ status: "draft", q: "   " }),
      "/api/proofs?status=draft"
    );
    assert.equal(
      buildProofsApiUrl({ q: "A&B / #1 + 100%" }),
      "/api/proofs?q=A%26B+%2F+%231+%2B+100%25"
    );

    const longQuery = "x".repeat(MAX_DASHBOARD_SEARCH_LENGTH + 50);
    const url = buildProofsApiUrl({ q: longQuery });
    assert.equal(
      new URLSearchParams(url.split("?")[1]).get("q")?.length,
      MAX_DASHBOARD_SEARCH_LENGTH
    );
  });

  it("filters proofs across code, buyer, country, ref, shipment, hash, tx, and type without mutating input", () => {
    const list: ExportProof[] = [
      makeProof({ id: "1", proofCode: "EP-2026-0001", status: "anchored" }),
      makeProof({
        id: "2",
        proofCode: "EP-2026-0002",
        buyerName: "Thames Retail UK Ltd",
        buyerCountry: "United Kingdom",
        documentType: "certificate_of_origin",
        documentReference: "COO-2026-019",
        shipmentReference: "SHP-CMB-LON-44",
        fileName: "Certificate_of_Origin_019.pdf",
        status: "draft",
        cardanoTxHash: null,
      }),
      makeProof({
        id: "3",
        proofCode: "EP-2026-0003",
        status: "revoked",
      }),
      makeProof({
        id: "4",
        proofCode: "EP-2026-0004",
        status: "anchoring",
      }),
    ];

    assert.equal(filterProofs([], "all", "").length, 0);
    assert.equal(filterProofs(list, "all", "").length, 4);
    assert.equal(filterProofs(list, "anchored", "").length, 1);
    assert.equal(filterProofs(list, "draft", "  thames ").length, 1);
    assert.equal(filterProofs(list, "all", "COO-2026-019").length, 1);
    assert.equal(filterProofs(list, "all", "SHP-CMB-LON-44").length, 1);
    assert.equal(filterProofs(list, "all", "United Kingdom").length, 1);
    assert.equal(filterProofs(list, "all", "Certificate of Origin").length, 1);
    assert.equal(filterProofs(list, "all", SAMPLE_SHA256.slice(0, 12)).length, 4);
    assert.equal(filterProofs(list, "revoked", "EP-2026-0003").length, 1);
    assert.equal(filterProofs(list, "anchored", "thames").length, 0);
    assert.equal(list.length, 4);
  });

  it("distinguishes valid tx hashes from active on-chain anchored status", () => {
    assert.equal(hasValidCardanoTxHash(makeProof()), true);
    assert.equal(
      hasValidCardanoTxHash(makeProof({ status: "revoked", cardanoTxHash: "F".repeat(64) })),
      true
    );
    assert.equal(hasValidCardanoTxHash(makeProof({ cardanoTxHash: "" })), false);
    assert.equal(
      hasValidCardanoTxHash(makeProof({ cardanoTxHash: "a".repeat(63) })),
      false
    );
    assert.equal(
      hasValidCardanoTxHash(makeProof({ cardanoTxHash: "a".repeat(65) })),
      false
    );

    assert.equal(isProofAnchoredOnChain(makeProof()), true);
    assert.equal(
      isProofAnchoredOnChain(makeProof({ cardanoTxHash: null })),
      false
    );
    assert.equal(
      isProofAnchoredOnChain(makeProof({ status: "draft" })),
      false
    );
    assert.equal(
      isProofAnchoredOnChain(makeProof({ status: "revoked" })),
      false
    );
    assert.equal(
      isProofAnchoredOnChain(makeProof({ status: "anchoring" })),
      false
    );
    assert.equal(
      isProofAnchoredOnChain(makeProof({ status: "failed" })),
      false
    );
  });

  it("formats UTC dates safely and exposes metadata for every ProofStatus", () => {
    assert.equal(formatProofDate("2026-12-11T07:00:00Z"), "11 Dec 2026");
    assert.equal(formatProofDate("2026-12-31T23:30:00Z"), "31 Dec 2026");
    assert.equal(formatProofDate(""), "—");
    assert.equal(formatProofDate(null), "—");
    assert.equal(formatProofDate("not-a-date"), "—");

    for (const status of PROOF_STATUSES) {
      const meta = getProofStatusMeta(status);
      assert.ok(meta.label.length > 0);
      assert.ok(meta.badgeClassName.length > 0);
      assert.ok(meta.dotClassName.length > 0);
    }

    const anchoredMeta = getProofStatusMeta("anchored");
    assert.ok(anchoredMeta.badgeClassName.includes("bg-brand-accent"));
    assert.ok(
      anchoredMeta.badgeClassName.includes("text-brand-accent-foreground")
    );
  });
});
