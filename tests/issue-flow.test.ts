import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidCardanoTxHash } from "@/lib/cardano";
import { sha256HexFromBuffer, sha256HexFromFile, sha256HexFromText } from "@/lib/hash";
import { generateProofQrDataUrl, getVerificationUrl } from "@/lib/qr";
import { createProofSchema, proofCodeSchema } from "@/lib/validation";

describe("Issue #1 hashing, validation & QR contracts", () => {
  it("matches the NIST SHA-256 test vector for Buffer and Blob/File inputs", async () => {
    const expectedAbc =
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    assert.equal(await sha256HexFromText("abc"), expectedAbc);
    assert.equal(
      await sha256HexFromBuffer(new TextEncoder().encode("abc")),
      expectedAbc
    );
    assert.equal(await sha256HexFromFile(new Blob(["abc"])), expectedAbc);
  });

  it("validates CreateProofInput payloads and rejects malformed inputs", async () => {
    const hash = await sha256HexFromText("Commercial Invoice #0842");

    const valid = createProofSchema.safeParse({
      exporterName: "  Lanka Loom Apparel Exports (Pvt) Ltd ",
      buyerName: "Nordic Apparel Imports GmbH",
      buyerCountry: "Germany",
      documentType: "commercial_invoice",
      documentReference: "INV-2026-0842",
      shipmentReference: null,
      fileName: "Commercial_Invoice_0842.pdf",
      fileSizeBytes: 245120,
      fileMimeType: "application/pdf",
      sha256Hash: hash.toUpperCase(),
      notes: "Q4 knitwear shipment",
    });

    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.sha256Hash, hash);
      assert.equal(
        valid.data.exporterName,
        "Lanka Loom Apparel Exports (Pvt) Ltd"
      );
    }

    const invalidHash = createProofSchema.safeParse({
      exporterName: "Lanka Loom",
      buyerName: "Nordic Buyer",
      buyerCountry: "Germany",
      documentType: "commercial_invoice",
      documentReference: "INV-01",
      fileName: "doc.pdf",
      fileSizeBytes: 0,
      fileMimeType: "application/pdf",
      sha256Hash: "not-a-valid-sha256",
    });
    assert.equal(invalidHash.success, false);
  });

  it("normalizes verification URLs and generates a valid PNG QR data URL", async () => {
    assert.equal(
      getVerificationUrl(" ep-2026-0001 ", "https://exportproof.example.com///"),
      "https://exportproof.example.com/verify/EP-2026-0001"
    );

    assert.equal(proofCodeSchema.safeParse("ep-2026-0001").success, true);
    assert.equal(proofCodeSchema.safeParse("BAD-CODE").success, false);

    const qrDataUrl = await generateProofQrDataUrl(
      "EP-2026-0001",
      "https://exportproof.example.com"
    );
    assert.ok(qrDataUrl.startsWith("data:image/png;base64,"));
  });

  it("validates 64-character Cardano transaction hashes strictly", () => {
    assert.equal(isValidCardanoTxHash("a".repeat(64)), true);
    assert.equal(isValidCardanoTxHash("A".repeat(64)), true);
    assert.equal(isValidCardanoTxHash("a".repeat(63)), false);
    assert.equal(isValidCardanoTxHash("g".repeat(64)), false);
  });
});
