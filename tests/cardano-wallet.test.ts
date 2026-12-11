import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { UTxO } from "@meshsdk/core";
import {
  anchorProofOnCardanoPreprod,
  classifyWalletError,
  extractLovelaceFromAssets,
  formatLovelaceToAda,
  isPreprodAddress,
  normalizeSubmittedTxHash,
  persistProofAnchor,
  readWalletConnectionState,
  selectPreferredWallet,
  truncateCardanoAddress,
  type CardanoWalletLike,
  type InstalledWalletInfo,
} from "@/lib/cardano-wallet";
import type { ExportProof } from "@/types/export-proof";

const SAMPLE_HASH = "a".repeat(64);
const SAMPLE_TX_HASH = "f".repeat(64);
const INPUT_TX_HASH = "1".repeat(64);
const PREPROD_ADDR =
  "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp";
const MAINNET_ADDR =
  "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwqfjkjv7";

function makeSampleProof(overrides: Partial<ExportProof> = {}): ExportProof {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    proofCode: "EP-2026-0001",
    exporterId: null,
    exporterName: "Serendib Spice Exports (Pvt) Ltd",
    buyerName: "Azteca Spice Imports SA",
    buyerCountry: "Mexico",
    documentType: "commercial_invoice",
    documentReference: "INV-2026-0842",
    shipmentReference: "SHP-CIN-001",
    fileName: "Commercial_Invoice_0842.pdf",
    fileSizeBytes: 128_000,
    fileMimeType: "application/pdf",
    sha256Hash: SAMPLE_HASH,
    status: "draft",
    cardanoNetwork: "preprod",
    cardanoTxHash: null,
    cardanoBlockHeight: null,
    cardanoSlot: null,
    metadataLabel: 84720,
    anchoredAt: null,
    notes: null,
    createdAt: "2026-12-11T07:00:00.000Z",
    updatedAt: "2026-12-11T07:00:00.000Z",
    ...overrides,
  };
}

function makePreprodUtxo(address = PREPROD_ADDR, lovelace = "10000000"): UTxO {
  return {
    input: {
      txHash: INPUT_TX_HASH,
      outputIndex: 0,
    },
    output: {
      address,
      amount: [{ unit: "lovelace", quantity: lovelace }],
    },
  };
}

function makeMockWallet(
  overrides: Partial<CardanoWalletLike> = {}
): CardanoWalletLike {
  return {
    getNetworkId: async () => 0,
    getChangeAddress: async () => PREPROD_ADDR,
    getUsedAddresses: async () => [PREPROD_ADDR],
    getBalance: async () => [{ unit: "lovelace", quantity: "12500000" }],
    getUtxos: async () => [makePreprodUtxo()],
    signTx: async (unsignedTx) => unsignedTx,
    submitTx: async () => SAMPLE_TX_HASH,
    ...overrides,
  };
}

describe("Issue #4 Cardano Preprod wallet helpers", () => {
  it("formats lovelace to tADA using exact BigInt arithmetic", () => {
    assert.equal(formatLovelaceToAda("0"), "0.00 tADA");
    assert.equal(formatLovelaceToAda("1500000"), "1.50 tADA");
    assert.equal(formatLovelaceToAda("10000000000"), "10,000.00 tADA");
    assert.equal(formatLovelaceToAda("12345678901234567"), "12,345,678,901.23 tADA");
    assert.equal(formatLovelaceToAda(null), "—");
    assert.equal(formatLovelaceToAda("not-a-number"), "—");
  });

  it("extracts lovelace accurately from CIP-30 asset balances", () => {
    assert.equal(
      extractLovelaceFromAssets([
        { unit: "lovelace", quantity: "5000000" },
        { unit: "policy123asset", quantity: "42" },
        { unit: "lovelace", quantity: "2500000" },
      ]),
      "7500000"
    );
    assert.equal(
      extractLovelaceFromAssets([{ unit: "policy123asset", quantity: "1" }]),
      "0"
    );
  });

  it("validates Preprod testnet addresses and truncates long addresses cleanly", () => {
    assert.equal(isPreprodAddress(PREPROD_ADDR), true);
    assert.equal(isPreprodAddress(MAINNET_ADDR), false);
    assert.equal(isPreprodAddress(null), false);

    const truncated = truncateCardanoAddress(PREPROD_ADDR, 14, 6);
    assert.equal(truncated, `${PREPROD_ADDR.slice(0, 14)}...${PREPROD_ADDR.slice(-6)}`);
    assert.equal(truncateCardanoAddress("addr_test1short", 14, 6), "addr_test1short");
  });

  it("prefers Eternl wallet and falls back to other installed CIP-30 wallets", () => {
    const wallets: InstalledWalletInfo[] = [
      { id: "lace", name: "Lace", icon: "", version: "1.0" },
      { id: "eternl", name: "Eternl", icon: "", version: "1.11" },
    ];
    assert.equal(selectPreferredWallet(wallets)?.id, "eternl");

    const withoutEternl: InstalledWalletInfo[] = [
      { id: "lace", name: "Lace", icon: "", version: "1.0" },
      { id: "nami", name: "Nami", icon: "", version: "1.0" },
    ];
    assert.equal(selectPreferredWallet(withoutEternl)?.id, "lace");
    assert.equal(selectPreferredWallet([]), null);
  });

  it("validates and normalizes real 64-character Cardano tx hashes", () => {
    assert.equal(
      normalizeSubmittedTxHash(`  ${SAMPLE_TX_HASH.toUpperCase()}  `),
      SAMPLE_TX_HASH
    );
    assert.throws(() => normalizeSubmittedTxHash("not-a-tx-hash"));
    assert.throws(() => normalizeSubmittedTxHash(""));
    assert.throws(() => normalizeSubmittedTxHash(null));
  });

  it("classifies CIP-30 sign vs submit errors, insufficient funds, Mainnet, and sanitizes long text", () => {
    // CIP-30 TxSignError code 2 -> user_rejected
    assert.equal(
      classifyWalletError({ code: 2, info: "User declined to sign tx" }, "sign").kind,
      "user_rejected"
    );

    // CIP-30 TxSendError code 2 -> wallet_error (preserves node rejection message)
    const sendErr = classifyWalletError(
      { code: 2, info: "BadInputsUTxO: input already spent" },
      "submit"
    );
    assert.equal(sendErr.kind, "wallet_error");
    assert.ok(sendErr.message.includes("BadInputsUTxO"));

    // Narrow insufficient-funds matching does not misclassify unrelated balance errors
    assert.equal(
      classifyWalletError(new Error("Failed to fetch balance from wallet")).kind,
      "wallet_error"
    );
    assert.equal(
      classifyWalletError(new Error("Insufficient input in transaction: no utxos found"))
        .kind,
      "insufficient_funds"
    );

    assert.equal(
      classifyWalletError(new Error("Mainnet wallet detected")).kind,
      "wrong_network"
    );
    assert.equal(
      classifyWalletError(new Error("No CIP-30 wallet installed")).kind,
      "no_wallet"
    );

    // Truncates & strips control chars
    const longErr = classifyWalletError(new Error(`Err\u0000\n${"x".repeat(400)}`));
    assert.ok(longErr.message.length <= 280);
    assert.equal(longErr.message.includes("\u0000"), false);
  });

  it("reads wallet connection state with fallback when getChangeAddress throws or returns empty", async () => {
    const throwingWallet = makeMockWallet({
      getChangeAddress: async () => {
        throw new Error("change address unavailable");
      },
      getUsedAddresses: async () => [PREPROD_ADDR],
    });
    const stateA = await readWalletConnectionState(throwingWallet, "Eternl");
    assert.equal(stateA.connected, true);
    assert.equal(stateA.address, PREPROD_ADDR);
    assert.equal(stateA.lovelaceBalance, "12500000");

    const emptyChangeWallet = makeMockWallet({
      getChangeAddress: async () => "   ",
      getUsedAddresses: async () => [PREPROD_ADDR],
    });
    const stateB = await readWalletConnectionState(emptyChangeWallet, "Lace");
    assert.equal(stateB.address, PREPROD_ADDR);
  });

  it("builds, signs, and submits a real Cardano Preprod metadata transaction via MeshTxBuilder", async () => {
    const stages: string[] = [];
    let observedUnsignedCbor = "";
    let observedSignedCbor = "";

    const wallet = makeMockWallet({
      getChangeAddress: async () => "",
      getUsedAddresses: async () => [PREPROD_ADDR],
      signTx: async (unsignedTx) => {
        observedUnsignedCbor = unsignedTx;
        return `${unsignedTx}`;
      },
      submitTx: async (signedTx) => {
        observedSignedCbor = signedTx;
        return SAMPLE_TX_HASH.toUpperCase();
      },
    });

    const proof = makeSampleProof();
    const result = await anchorProofOnCardanoPreprod({
      wallet,
      proof,
      issuedAtIso: "2026-12-11T08:15:00.000Z",
      onStageChange: (stage) => stages.push(stage),
    });

    assert.deepEqual(stages, ["building", "awaiting_signature", "submitting"]);
    assert.ok(observedUnsignedCbor.length > 40);
    assert.match(observedUnsignedCbor, /^[a-f0-9]+$/i);
    assert.equal(observedSignedCbor, observedUnsignedCbor);
    assert.equal(result.txHash, SAMPLE_TX_HASH);
    assert.equal(result.anchoredAt, "2026-12-11T08:15:00.000Z");
    assert.equal(result.metadata.code, "EP-2026-0001");
    assert.equal(result.metadata.hash, SAMPLE_HASH);
  });

  it("hard-blocks revoked proofs, Mainnet wallets/addresses/UTxOs, empty UTxOs, and invalid submitTx hashes", async () => {
    let signed = false;
    const proof = makeSampleProof();

    // 0. Revoked proof
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            signTx: async () => {
              signed = true;
              return "cbor";
            },
          }),
          proof: makeSampleProof({ status: "revoked" }),
        }),
      /revoked/i
    );
    assert.equal(signed, false);

    // 1. Mainnet networkId === 1
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            getNetworkId: async () => 1,
            signTx: async () => {
              signed = true;
              return "cbor";
            },
          }),
          proof,
        }),
      /Mainnet wallet detected/i
    );
    assert.equal(signed, false);

    // 2. Mainnet address prefix (addr1...) even if networkId claims 0
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            getNetworkId: async () => 0,
            getChangeAddress: async () => MAINNET_ADDR,
            signTx: async () => {
              signed = true;
              return "cbor";
            },
          }),
          proof,
        }),
      /Preprod testnet address/i
    );
    assert.equal(signed, false);

    // 3. Mainnet UTxO output address
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            getUtxos: async () => [makePreprodUtxo(MAINNET_ADDR)],
            signTx: async () => {
              signed = true;
              return "cbor";
            },
          }),
          proof,
        }),
      /non-Preprod UTxO/i
    );
    assert.equal(signed, false);

    // 4. Empty UTxOs -> insufficient tADA error before tx building/signing
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            getUtxos: async () => [],
            signTx: async () => {
              signed = true;
              return "cbor";
            },
          }),
          proof,
        }),
      /Insufficient tADA/i
    );
    assert.equal(signed, false);

    // 5. Malformed submitTx return hash rejected
    await assert.rejects(
      () =>
        anchorProofOnCardanoPreprod({
          wallet: makeMockWallet({
            submitTx: async () => "not-a-valid-64-char-hash",
          }),
          proof,
        }),
      /unexpected transaction hash/i
    );
  });

  it("persists anchored proof hash via PATCH /api/proofs/[id] with optional block/slot and handles errors safely", async () => {
    const anchoredProof = makeSampleProof({
      status: "anchored",
      cardanoTxHash: SAMPLE_TX_HASH,
      cardanoBlockHeight: 3_124_500,
      cardanoSlot: 84_720_111,
      anchoredAt: "2026-12-11T08:00:00.000Z",
    });

    let observedMethod = "";
    let observedUrl = "";
    let observedBody: Record<string, unknown> | null = null;

    const okResult = await persistProofAnchor({
      proofId: anchoredProof.id,
      txHash: SAMPLE_TX_HASH.toUpperCase(),
      anchoredAt: "2026-12-11T08:00:00.000Z",
      cardanoBlockHeight: 3_124_500,
      cardanoSlot: 84_720_111,
      fetchImpl: async (input, init) => {
        observedUrl = String(input);
        observedMethod = init?.method ?? "";
        observedBody = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({ ok: true, data: anchoredProof }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    assert.equal(okResult.ok, true);
    if (okResult.ok) {
      assert.equal(okResult.proof.cardanoTxHash, SAMPLE_TX_HASH);
    }
    assert.equal(observedMethod, "PATCH");
    assert.equal(observedUrl, `/api/proofs/${anchoredProof.id}`);
    assert.deepEqual(observedBody, {
      status: "anchored",
      cardanoTxHash: SAMPLE_TX_HASH,
      anchoredAt: "2026-12-11T08:00:00.000Z",
      cardanoBlockHeight: 3_124_500,
      cardanoSlot: 84_720_111,
    });

    // Rejects invalid proofId / path traversal segments and invalid txHash without throwing
    const badId = await persistProofAnchor({
      proofId: "..",
      txHash: SAMPLE_TX_HASH,
      anchoredAt: "2026-12-11T08:00:00.000Z",
    });
    assert.equal(badId.ok, false);
    if (!badId.ok) {
      assert.equal(badId.code, "INVALID_PROOF_ID");
    }

    const badHash = await persistProofAnchor({
      proofId: anchoredProof.id,
      txHash: "bad-tx",
      anchoredAt: "2026-12-11T08:00:00.000Z",
    });
    assert.equal(badHash.ok, false);
    if (!badHash.ok) {
      assert.equal(badHash.code, "INVALID_TX_HASH");
    }

    // 501 NOT_IMPLEMENTED from Member 3 stub
    const notImplResult = await persistProofAnchor({
      proofId: anchoredProof.id,
      txHash: SAMPLE_TX_HASH,
      anchoredAt: "2026-12-11T08:00:00.000Z",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: {
              code: "NOT_IMPLEMENTED",
              message: "PATCH /api/proofs is not implemented yet.",
            },
          }),
          { status: 501, headers: { "Content-Type": "application/json" } }
        ),
    });
    assert.equal(notImplResult.ok, false);
    if (!notImplResult.ok) {
      assert.equal(notImplResult.status, 501);
      assert.equal(notImplResult.code, "NOT_IMPLEMENTED");
    }

    // HTTP 200 with non-JSON body
    const malformedOk = await persistProofAnchor({
      proofId: anchoredProof.id,
      txHash: SAMPLE_TX_HASH,
      anchoredAt: "2026-12-11T08:00:00.000Z",
      fetchImpl: async () => new Response("<html>OK</html>", { status: 200 }),
    });
    assert.equal(malformedOk.ok, false);
    if (!malformedOk.ok) {
      assert.equal(malformedOk.code, "PERSIST_FAILED");
    }

    // Network failure
    const netFailResult = await persistProofAnchor({
      proofId: anchoredProof.id,
      txHash: SAMPLE_TX_HASH,
      anchoredAt: "2026-12-11T08:00:00.000Z",
      fetchImpl: async () => {
        throw new Error("Offline");
      },
    });
    assert.equal(netFailResult.ok, false);
    if (!netFailResult.ok) {
      assert.equal(netFailResult.code, "NETWORK_ERROR");
    }
  });
});
