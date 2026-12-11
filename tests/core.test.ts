import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatShortHash,
  isValidSha256Hex,
  sha256HexFromText,
} from "@/lib/hash";
import {
  buildCardanoProofMetadata,
  getCardanoscanTxUrl,
  truncateCardanoMetadataString,
} from "@/lib/cardano";

describe("ExportProof core utilities", () => {
  it("computes deterministic lowercase SHA-256 digests", async () => {
    const hash = await sha256HexFromText("ExportProof-UniHack-2026");
    assert.equal(hash.length, 64);
    assert.equal(isValidSha256Hex(hash), true);
    assert.equal(hash, await sha256HexFromText("ExportProof-UniHack-2026"));

    const alteredHash = await sha256HexFromText("ExportProof-UniHack-2026!");
    assert.notEqual(hash, alteredHash);
  });

  it("formats short hashes cleanly", () => {
    const sample = "a".repeat(64);
    assert.equal(formatShortHash(sample, 6, 4), "aaaaaa...aaaa");
  });

  it("enforces Cardano 64-byte UTF-8 metadata string limits", () => {
    const longAscii = "X".repeat(100);
    const truncated = truncateCardanoMetadataString(longAscii);
    assert.equal(new TextEncoder().encode(truncated).length, 64);

    const longUnicode = "සිංහල".repeat(20);
    const truncatedUnicode = truncateCardanoMetadataString(longUnicode);
    assert.ok(new TextEncoder().encode(truncatedUnicode).length <= 64);
  });

  it("builds valid Cardano metadata payload and Cardanoscan Preprod URL", async () => {
    const hash = await sha256HexFromText("invoice-001");
    const metadata = buildCardanoProofMetadata({
      proofCode: "ep-2026-0001",
      sha256Hash: hash,
      documentType: "commercial_invoice",
      documentReference: "INV-2026-0842",
      issuedAtIso: "2026-12-11T07:00:00Z",
    });

    assert.equal(metadata.app, "ExportProof");
    assert.equal(metadata.ver, "1.0");
    assert.equal(metadata.code, "EP-2026-0001");
    assert.equal(metadata.hash, hash);

    const url = getCardanoscanTxUrl(hash);
    assert.equal(url, `https://preprod.cardanoscan.io/transaction/${hash}`);
  });
});
