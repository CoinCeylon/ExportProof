# ExportProof

**Verifiable exports. Trusted trade.**

ExportProof is a blockchain-powered export document integrity platform built for small and medium-sized exporters—starting with Sri Lanka's apparel sector—to establish instant, tamper-evident trust with international buyers without exposing confidential trade documents on-chain.

Developed for **UniHack 2026 — Blockchain for Real-World Adoption** (*Business & Digital Services* category).

---

## Live Deployment & Verification

- **Web Application:** https://export-proof.vercel.app
- **System Health:** https://export-proof.vercel.app/api/health
- **Sample Verified Proof (`EP-2026-FPQJ`):** https://export-proof.vercel.app/verify/EP-2026-FPQJ
- **Cardano Preprod Transaction (`Label 84720`):** [View on Cardanoscan Preprod](https://preprod.cardanoscan.io/transaction/b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66)

---

## Product Demo

<video src="./docs/ExportProof-Pitch-Video.mp4" controls width="100%" preload="metadata">
  <a href="./docs/ExportProof-Pitch-Video.mp4">Watch ExportProof Product Walkthrough (1080p MP4)</a>
</video>

> Direct video file: [ExportProof-Pitch-Video.mp4](./docs/ExportProof-Pitch-Video.mp4)   <br>
> YouTube Link : https://youtu.be/EK_9E3bX5F4
---

## The Problem & Existing Alternatives

Small and medium-sized exporters routinely email PDFs of Commercial Invoices, Certificates of Origin, Packing Lists, and Bills of Lading to overseas buyers. Existing options force SMEs to choose between low trust and prohibitive cost:

| Approach | Cost for SMEs | Tamper Detection | Cross-Border Neutrality | Buyer Friction | Document Confidentiality |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plain Email PDFs** | Free | None (trivial to edit) | None (spoofing and dispute risk) | Low | Exposed in email threads |
| **Enterprise EDI / Trade-Finance Platforms** | High (unaffordable for SMEs) | High | High | High (requires buyer onboarding) | Vendor-hosted |
| **Centralized Portals / E-Sign Tools** | Medium–High | Platform-dependent | Low (buyer must trust one vendor's database) | Medium (accounts and logins) | Uploaded to third-party servers |
| **ExportProof on Cardano** | **Freemium / Low-cost** | **Cryptographic (SHA-256)** | **Neutral public ledger (Cardano)** | **Zero (no wallet, no login)** | **100% off-chain (0 PDF bytes on-chain)** |

---

## Why Cardano & How It Works

Cross-border trade happens between two parties in different legal jurisdictions who do not share a common database. If an exporter verifies documents solely through their own server, a buyer still has to trust that the exporter did not alter the record after sending the invoice.

Cardano provides a neutral, immutable, low-fee public timestamping layer:

1. **Client-Side Fingerprinting (Off-Chain Privacy):** In `/issue`, the exporter drops their PDF. The browser computes a 64-character **SHA-256** digest locally using Web Crypto (`src/lib/hash.ts`). **The PDF never leaves the exporter's device.**
2. **Cardano Preprod Anchoring (`Label 84720`):** Using **Mesh SDK (`@meshsdk/core`)** and a CIP-30 wallet (**Eternl on Preprod**), the exporter signs a Cardano Preprod transaction containing only non-sensitive metadata under label `84720` (`app`, `ver`, `code`, `hash`, `type`, `ref`, `ts` — within Cardano's 64-byte UTF-8 metadata limit).
3. **Confirmation & Audit Persistence:** The app polls `/api/cardano/tx/[txHash]` (server-side **Blockfrost Preprod** proxy) until confirmed on-chain with block height and slot, while persisting the proof record and lifecycle state in **Supabase PostgreSQL**.
4. **Zero-Wallet Buyer Verification:** The exporter shares a QR code or link (`/verify/EP-2026-FPQJ`). The international buyer drops their received PDF—the browser hashes it locally and `POST /api/verify` cross-checks both the issued record and **live Cardano Preprod metadata via Blockfrost**, logging an audit event in `verification_events`.

> **Trust Boundary:** ExportProof proves **document integrity and timestamped issuance** (that the buyer's PDF matches the exact fingerprint anchored by the exporter at issuance time). It does not certify that factual claims inside the document were audited by a third party.

---

## Key Advantages

- **Under 60-Second Issuance:** Drop a PDF, enter non-sensitive shipment references, sign in Eternl, and share a QR code.
- **Zero Buyer Friction:** Overseas buyers need no crypto wallet, no ADA, and no account—just a browser or phone camera.
- **Independent Verification Beyond Our Database:** Every anchored proof exposes its Cardano transaction hash and Cardanoscan Preprod link, allowing anyone to verify the label `84720` hash directly on-chain.
- **Strict Off-Chain Confidentiality:** Pricing, unit rates, and commercial clauses stay strictly inside the exporter's PDF—never in Supabase and never on Cardano.
- **SME-Accessible Freemium Model:** Free tier for SME onboarding, with paid B2B SaaS plans for higher verification volumes, branded buyer portals, audit trails, and trade-association rollouts. See [Market Research & Business Model](./docs/MARKET.md).

---

## Core Features

- **Exporter Dashboard (`/dashboard`):** KPIs, search by proof code, buyer, reference, or hash, status filters (`anchored`, `draft`, `revoked`), Cardanoscan links, and a downloadable QR modal.
- **Export Document Issuance (`/issue`):** Client-side SHA-256 dropzone, Zod-validated metadata form, Eternl Preprod wallet connection, live confirmation polling, and instant QR generation.
- **Public Buyer Verification (`/verify` & `/verify/[proofId]`):** Lookup by Proof Code, Cardano Tx Hash, or direct PDF drop with instant **Verified** or **Tampered / Hash Mismatch** side-by-side comparison.

---

## Frequently Asked Questions

**Why Cardano instead of a centralized database or Ethereum?** <br>
A centralized database can be altered by whoever controls it; international buyers need a neutral, tamper-evident timestamp. Cardano offers predictable, low transaction fees, native transaction metadata (`label 84720`) without requiring custom smart contracts for MVP anchoring, and reliable TypeScript tooling (`@meshsdk/core`, Blockfrost, Eternl).

**Are confidential invoices or pricing stored on-chain?** <br>
No. Zero bytes of the PDF or unit pricing are uploaded to Cardano or Supabase. Only the 64-character SHA-256 fingerprint and minimal non-sensitive reference metadata (`EP-2026-XXXX`, document type, invoice reference) are anchored under metadata label `84720`.

**Does the overseas buyer need a wallet, account, or ADA?** <br>
No. Buyers open `/verify` or scan the QR code (`/verify/EP-2026-XXXX`) in any desktop or mobile browser, drop their PDF, and receive an instant verification result backed by server-side Blockfrost checks.

**Does ExportProof guarantee the exporter didn't falsify the original invoice?**  <br>
No—ExportProof proves **post-issuance integrity and timestamping** (that the document has not been altered since anchoring and matches the exporter's proof), not third-party customs or auditor verification of the underlying commercial claims.

**What happens if even one character in the PDF is edited?**  <br>
SHA-256 is avalanche-sensitive: changing a single character (for example, `$18,450.00` to `$19,450.00`) produces a completely different 64-character digest, immediately triggering a **Tamper Alert — Hash Mismatch** banner showing both hashes side-by-side.

**What if a document is superseded or cancelled?** <br>
Exporters can revoke a proof (`status = 'revoked'`). Database lifecycle guards (`002_lifecycle_guards.sql`) prevent overwriting an anchored transaction hash, and any subsequent buyer verification immediately returns a **Revoked** warning.

**How is the blockchain integration verified as real?**   <br>
Every blockchain write uses a real CIP-30 wallet signature (`Eternl` on Preprod) via `MeshTxBuilder`, and verification queries live Blockfrost Preprod endpoints (`/txs/{hash}` and `/txs/{hash}/metadata`). You can inspect the live anchored proof [`EP-2026-FPQJ`](https://export-proof.vercel.app/verify/EP-2026-FPQJ) directly on [Cardanoscan Preprod](https://preprod.cardanoscan.io/transaction/b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66).

**How does Midnight fit into the post-MVP roadmap?**  <br>
Once the Cardano integrity MVP is adopted, **Midnight** selective disclosure (via zero-knowledge proofs) is planned as an extension so exporters can prove specific trade attributes—such as shipment value thresholds or origin eligibility—to customs, banks, or buyers without revealing raw commercial invoice figures.

---

## Technology Stack

- **Frontend & API:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), `lucide-react`
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`)
- **Blockchain:** Cardano Preprod testnet (`@meshsdk/core`, Blockfrost REST API, Eternl wallet)
- **Hashing, Validation & QR:** Web Crypto / Node Crypto SHA-256, `zod` v4, `qrcode`

---

## Local Development

### Prerequisites

- Node.js 24 LTS
- `pnpm` (`npm install -g pnpm`)

### Setup

```bash
git clone https://github.com/CoinCeylon/ExportProof.git
cd ExportProof
pnpm install
cp .env.example .env.local
```

Fill in `.env.local` with your Supabase credentials and a **Cardano Preprod** `BLOCKFROST_PROJECT_ID`, apply the SQL files in `supabase/migrations/` and `supabase/seed.sql`, then start the dev server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Verification Commands

```bash
pnpm test
pnpm lint
pnpm build
```

---

## Documentation

- [Product Scope](./docs/PROJECT.md)
- [System Architecture](./docs/ARCHITECTURE.md)
- [Market Research & Business Model](./docs/MARKET.md)
- [Demo Guide & Live Preprod Evidence](./docs/DEMO.md)
- [Product Walkthrough Video (1080p MP4)](./docs/ExportProof-Pitch-Video.mp4)

## License

Licensed under the [Apache License, Version 2.0](./LICENSE).
