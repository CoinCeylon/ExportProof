import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCardanoProofMetadata,
  EXPORTPROOF_METADATA_LABEL,
  getCardanoscanTxUrl,
} from "../src/lib/cardano";
import { sha256HexFromBuffer, sha256HexFromFile } from "../src/lib/hash";
import { verifyExportProof } from "../src/lib/verify-proof";
import type { OnChainTxVerification } from "../src/types/cardano";
import type { ExportProof } from "../src/types/export-proof";

const SAMPLE_TX_HASH = "e".repeat(64);

function makeAnchoredProof(sha256Hash: string): ExportProof {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    proofCode: "EP-2026-0842",
    exporterId: null,
    exporterName: "Lanka Loom Apparel Exports (Pvt) Ltd",
    buyerName: "Nordic Apparel Imports GmbH",
    buyerCountry: "Germany",
    documentType: "commercial_invoice",
    documentReference: "INV-2026-0842",
    shipmentReference: "SHP-CMB-HAM-092",
    fileName: "Commercial_Invoice_SL_Apparel_2026.pdf",
    fileSizeBytes: 2048,
    fileMimeType: "application/pdf",
    sha256Hash,
    status: "anchored",
    cardanoNetwork: "preprod",
    cardanoTxHash: SAMPLE_TX_HASH,
    cardanoBlockHeight: 3120450,
    cardanoSlot: 89100222,
    metadataLabel: EXPORTPROOF_METADATA_LABEL,
    anchoredAt: "2026-12-11T08:00:00.000Z",
    notes: null,
    createdAt: "2026-12-11T07:55:00.000Z",
    updatedAt: "2026-12-11T08:00:00.000Z",
  };
}

describe("Issue #12 end-to-end verification & tamper detection flow", () => {
  it("produces deterministic SHA-256 hashes and detects a 1-character PDF tamper", async () => {
    const authenticPdf = Buffer.from(
      "%PDF-1.4\nCommercial Invoice INV-2026-0842\nTotal USD 18,450.00\n%%EOF",
      "utf8"
    );
    const tamperedPdf = Buffer.from(
      "%PDF-1.4\nCommercial Invoice INV-2026-0842\nTotal USD 18,450.01\n%%EOF",
      "utf8"
    );

    const hashA1 = await sha256HexFromBuffer(authenticPdf);
    const hashA2 = await sha256HexFromFile(
      new File([authenticPdf], "Commercial_Invoice_SL_Apparel_2026.pdf", {
        type: "application/pdf",
      })
    );
    const hashTampered = await sha256HexFromFile(
      new File([tamperedPdf], "Commercial_Invoice_SL_Apparel_2026_TAMPERED.pdf", {
        type: "application/pdf",
      })
    );

    assert.equal(hashA1, hashA2);
    assert.notEqual(hashA1, hashTampered);
  });

  it("enforces Cardano 64-byte UTF-8 metadata limits on label 84720 payloads", async () => {
    const hash = await sha256HexFromBuffer(Buffer.from("sample-export-pdf", "utf8"));
    const payload = buildCardanoProofMetadata({
      proofCode: "EP-2026-0842",
      sha256Hash: hash,
      documentType: "commercial_invoice",
      documentReference: "INV-2026-0842-LONG-REFERENCE-CHECK-1234567890",
      issuedAtIso: "2026-12-11T08:00:00.000Z",
    });

    for (const value of Object.values(payload)) {
      if (typeof value === "string") {
        assert.ok(Buffer.byteLength(value, "utf8") <= 64);
      }
    }
    assert.equal(
      getCardanoscanTxUrl(SAMPLE_TX_HASH),
      `https://preprod.cardanoscan.io/transaction/${SAMPLE_TX_HASH}`
    );
  });

  it("covers verified, mismatch, revoked, and unanchored end-to-end verification outcomes", async () => {
    const authenticHash = await sha256HexFromBuffer(
      Buffer.from("Authentic Export Invoice PDF", "utf8")
    );
    const tamperedHash = await sha256HexFromBuffer(
      Buffer.from("Authentic Export Invoice PDF ", "utf8")
    );

    const anchoredProof = makeAnchoredProof(authenticHash);
    const onChainMatch: OnChainTxVerification = {
      txHash: SAMPLE_TX_HASH,
      network: "preprod",
      foundOnChain: true,
      metadataFound: true,
      hashMatchesOnChain: true,
      onChainHash: authenticHash,
      onChainProofCode: anchoredProof.proofCode,
      blockHeight: 3120450,
      slot: 89100222,
      blockTimeIso: "2026-12-11T08:00:00.000Z",
      explorerUrl: getCardanoscanTxUrl(SAMPLE_TX_HASH),
    };

    const verified = await verifyExportProof(
      { proofCode: anchoredProof.proofCode, sha256Hash: authenticHash },
      {
        findProofByIdOrCode: async () => anchoredProof,
        getBlockfrostConfigError: () => null,
        verifyCardanoProofTx: async () => onChainMatch,
        logVerificationEvent: async () => ({
          id: "44444444-4444-4444-8444-444444444444",
          proofId: anchoredProof.id,
          submittedHash: authenticHash,
          result: "verified",
          onChainChecked: true,
          onChainMatch: true,
          verifierNote: null,
          verifiedAt: "2026-12-11T08:05:00.000Z",
        }),
      }
    );
    assert.equal(verified.result, "verified");
    assert.equal(verified.hashMatch, true);

    const mismatch = await verifyExportProof(
      { proofCode: anchoredProof.proofCode, sha256Hash: tamperedHash },
      {
        findProofByIdOrCode: async () => anchoredProof,
        logVerificationEvent: async () => ({
          id: "44444444-4444-4444-8444-444444444445",
          proofId: anchoredProof.id,
          submittedHash: tamperedHash,
          result: "mismatch",
          onChainChecked: false,
          onChainMatch: null,
          verifierNote: null,
          verifiedAt: "2026-12-11T08:06:00.000Z",
        }),
      }
    );
    assert.equal(mismatch.result, "mismatch");
    assert.equal(mismatch.hashMatch, false);

    const revoked = await verifyExportProof(
      { proofCode: anchoredProof.proofCode, sha256Hash: authenticHash },
      {
        findProofByIdOrCode: async () => ({ ...anchoredProof, status: "revoked" }),
        logVerificationEvent: async () => ({
          id: "44444444-4444-4444-8444-444444444446",
          proofId: anchoredProof.id,
          submittedHash: authenticHash,
          result: "revoked",
          onChainChecked: false,
          onChainMatch: null,
          verifierNote: null,
          verifiedAt: "2026-12-11T08:07:00.000Z",
        }),
      }
    );
    assert.equal(revoked.result, "revoked");

    const unanchored = await verifyExportProof(
      { proofCode: anchoredProof.proofCode, sha256Hash: authenticHash },
      {
        findProofByIdOrCode: async () => ({
          ...anchoredProof,
          status: "draft",
          cardanoTxHash: null,
        }),
        logVerificationEvent: async () => ({
          id: "44444444-4444-4444-8444-444444444447",
          proofId: anchoredProof.id,
          submittedHash: authenticHash,
          result: "unanchored",
          onChainChecked: false,
          onChainMatch: null,
          verifierNote: null,
          verifiedAt: "2026-12-11T08:08:00.000Z",
        }),
      }
    );
    assert.equal(unanchored.result, "unanchored");
  });
});
