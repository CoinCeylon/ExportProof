# ExportProof — System Architecture

## High-Level Architecture

ExportProof uses a single, lightweight **Next.js (App Router) + TypeScript** monolith connected to **Supabase PostgreSQL** and the **Cardano Preprod testnet** (via Mesh SDK + Blockfrost).

```text
+-------------------------------------------------------------------+
|                     Next.js Full-Stack App                        |
|                                                                   |
|  [Browser / Client]                   [Next.js API Routes]        |
|  - /dashboard (Exporter view)         - GET/POST /api/proofs      |
|  - /issue (SHA-256 + Mesh Wallet)     - GET/PATCH /api/proofs/:id |
|  - /verify (Buyer file check + QR)    - POST /api/verify          |
|                                       - GET /api/cardano/tx/:hash |
+-----------+------------------------------------+------------------+
            |                                    |
            | Browser Wallet (Eternl / Mesh)     | Server-side SDKs
            v                                    v
+-----------------------+            +-----------------------+
|   Cardano Preprod     |<-----------|   Blockfrost API      |
|   (Tx Metadata 84720) |  Verify    |   (Server-only key)   |
+-----------------------+            +-----------------------+
                                                 ^
                                                 |
                                     +-----------------------+
                                     |  Supabase PostgreSQL  |
                                     |  - exporters          |
                                     |  - export_proofs      |
                                     |  - verification_events|
                                     +-----------------------+
```

## Core Flows

### 1. Issue & Anchor Export Proof

1. Exporter selects a document (e.g., `Commercial_Invoice_0842.pdf`) in `/issue`.
2. Browser computes the SHA-256 hash locally via Web Crypto API (`src/lib/hash.ts`). The raw file is never uploaded to Cardano.
3. Exporter enters non-sensitive metadata (exporter name, buyer name/country, document type, reference number).
4. App creates a `draft` proof record via `POST /api/proofs` (receiving a unique `proof_code` like `EP-2026-0001`).
5. Exporter connects their **Eternl** wallet (on **Preprod**) using Mesh SDK (`src/components/wallet/`).
6. App builds and submits a Cardano Preprod transaction carrying transaction metadata under label **`84720`** (`src/lib/cardano.ts`).
7. Once submitted, the app updates the proof via `PATCH /api/proofs/[id]` with `cardano_tx_hash` and transitions status to `anchored`.
8. App generates a shareable verification URL (`/verify/EP-2026-0001`) and QR code (`src/lib/qr.ts`).

### 2. Independent Buyer Verification

1. Buyer scans the QR code or opens `/verify/[proofCode]`.
2. Buyer uploads/drops the PDF they received from the exporter.
3. Browser computes SHA-256 locally and calls `POST /api/verify` with `{ proofCode, sha256Hash }` (or searches by hash/tx hash).
4. Server loads the proof from Supabase **and** queries Blockfrost (`GET /txs/{hash}/metadata` + `GET /txs/{hash}`) to independently verify the on-chain Cardano Preprod metadata under label `84720`.
5. Server logs a `verification_events` audit entry and returns a structured result (`verified`, `mismatch`, `unanchored`, `revoked`, or `not_found`) with block height, slot, timestamp, and Cardanoscan Preprod URL.

## Cardano Metadata Schema (Label `84720`)

Cardano transaction metadata strings must be **≤ 64 UTF-8 bytes**. ExportProof uses a strictly bounded JSON payload under integer label `84720`:

```json
{
  "84720": {
    "app": "ExportProof",
    "ver": "1.0",
    "code": "EP-2026-0001",
    "hash": "<64-char lowercase hex sha256>",
    "type": "commercial_invoice",
    "ref": "INV-2026-0842",
    "ts": "2026-12-11T07:00:00Z"
  }
}
```

Every field is validated/truncated to ≤ 64 bytes by `buildCardanoProofMetadata()` in `src/lib/cardano.ts`.

## Security Boundaries

- `BLOCKFROST_PROJECT_ID` and `SUPABASE_SERVICE_ROLE_KEY` are strictly server-only.
- No private keys or seed phrases are stored anywhere in the app; signing is delegated to the user's Eternl browser wallet.
- Testnet enforcement: `CARDANO_NETWORK=preprod` is checked in both DB constraint and Cardano helpers.
