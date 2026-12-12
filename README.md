# ExportProof

**Verifiable exports. Trusted trade.**

ExportProof is a Cardano-powered export document integrity platform built for Sri Lankan small and medium-sized exporters (starting with the apparel sector) to establish instant, tamper-evident trust with international buyers—without exposing confidential trade documents on-chain.

Developed for **UniHack 2026 — Blockchain for Real-World Adoption** (*Business & Digital Services* category).

---

## Quick Links for Judges

| Resource | Link |
| :--- | :--- |
| **Live App (Vercel)** | https://export-proof.vercel.app |
| **Live System Health** | https://export-proof.vercel.app/api/health |
| **Sample Buyer Verification (`EP-2026-FPQJ`)** | https://export-proof.vercel.app/verify/EP-2026-FPQJ |
| **Live Cardano Preprod Tx (`Label 84720`)** | [View on Cardanoscan Preprod](https://preprod.cardanoscan.io/transaction/b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66) |
| **Pitch & Demo Video (1080p MP4)** | [Watch / Download Video](./docs/ExportProof-Pitch-Video.mp4) |

---

## Pitch & Demo Video (2–4 Minutes)

<video src="https://github.com/CoinCeylon/ExportProof/raw/main/docs/ExportProof-Pitch-Video.mp4" controls width="100%" preload="metadata">
  Your browser or markdown viewer does not support inline HTML5 video.
  <a href="./docs/ExportProof-Pitch-Video.mp4">Watch ExportProof-Pitch-Video.mp4 (1080p)</a>
</video>

> Direct file link: [ExportProof-Pitch-Video.mp4](./docs/ExportProof-Pitch-Video.mp4)

---

## Existing Systems & Their Problems

Sri Lankan SME exporters routinely email PDFs of Commercial Invoices, Certificates of Origin, Packing Lists, and Bills of Lading to overseas buyers. Existing alternatives fail SMEs on either trust or affordability:

| Approach | Cost for SMEs | Tamper Detection | Cross-Border Neutrality | Buyer Friction | Document Confidentiality |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Plain Email PDFs** | Free | None (trivial to edit) | None (spoofing & dispute risk) | Low | Exposed in email threads |
| **Enterprise EDI / Trade-Finance Platforms** | $$$$ (unaffordable) | High | High | High (requires buyer onboarding) | Vendor-hosted |
| **Centralized Portals / E-Sign Tools** | $$–$$$ | Platform-dependent | Low (buyer must trust 1 vendor DB) | Medium (accounts/logins) | Uploaded to 3rd-party servers |
| **ExportProof on Cardano** | **Freemium / Low-cost** | **Cryptographic (SHA-256)** | **Neutral public ledger (Cardano)** | **Zero (no wallet, no login)** | **100% off-chain (0 PDF bytes on-chain)** |

---

## Why Blockchain & How We Built It on Cardano

Cross-border trade happens between two parties in **different legal jurisdictions** who do not share a common database. If an exporter hosts a verification portal on their own database alone, a skeptical buyer still has to trust that the exporter didn't silently alter the record after sending the invoice.

Cardano acts as a **neutral, immutable, low-fee public timestamping layer**:

1. **Client-Side Fingerprinting (Off-Chain Privacy):** In `/issue`, the exporter drops their PDF. The browser computes a 64-character **SHA-256** digest locally via Web Crypto (`src/lib/hash.ts`). **The PDF never leaves the exporter's device.**
2. **Cardano Preprod Anchoring (`Label 84720`):** Using **Mesh SDK (`@meshsdk/core`)** and a CIP-30 wallet (**Eternl on Preprod**), the exporter signs a real Cardano Preprod transaction carrying only non-sensitive metadata under label `84720` (`app`, `ver`, `code`, `hash`, `type`, `ref`, `ts` — all within Cardano's 64-byte UTF-8 metadata limit).
3. **Confirmation & Audit Persistence:** The app polls `/api/cardano/tx/[txHash]` (server-side **Blockfrost Preprod** proxy) until confirmed on-chain (block height & slot), while persisting the proof record and lifecycle state in **Supabase PostgreSQL**.
4. **Zero-Wallet Buyer Verification:** The exporter shares a QR code or link (`/verify/EP-2026-FPQJ`). The international buyer drops their received PDF—the browser hashes it locally and `POST /api/verify` cross-checks both the issued record and **live Cardano Preprod metadata via Blockfrost**, logging an audit event in `verification_events`.

> **Explicit Trust Boundary:** ExportProof proves **document integrity and timestamped issuance** (that the buyer's PDF matches the exact fingerprint anchored by the exporter at issuance time). It does not certify that factual claims inside the document were audited by a third party.

---

## What ExportProof Gives Over Existing Systems

- **Under 60-Second Issuance:** Drop PDF → fill 4 fields → sign in Eternl → share QR code.
- **Zero Buyer Friction:** Overseas buyers need **no crypto wallet, no ADA, and no account**—just a browser or phone camera.
- **Independent Verification Beyond Our Database:** Every anchored proof exposes its real Cardano Tx Hash and direct `preprod.cardanoscan.io` link, so anyone can verify the label `84720` hash independently on-chain.
- **Strict Off-Chain Confidentiality:** Pricing, unit rates, and customer clauses stay strictly in the exporter's PDF—never in Supabase and never on Cardano.
- **SME-Accessible Freemium Model:** Free tier for SME onboarding; paid B2B SaaS tiers for higher volumes, branded buyer portals, full audit trails, and trade-association (e.g., JAAF / EDB) rollouts. See [Market Research & Business Model](./docs/MARKET.md).

---

## Core Features

- **Exporter Dashboard (`/dashboard`):** KPIs, search by proof code/buyer/ref/hash, status filters (`anchored`, `draft`, `revoked`), Cardanoscan links, and downloadable QR modal.
- **Export Document Issuance (`/issue`):** Client-side SHA-256 dropzone, Zod-validated metadata form, Eternl Preprod wallet connection, live confirmation polling, and instant QR generation.
- **Public Buyer Verification (`/verify` & `/verify/[proofId]`):** Lookup by Proof Code, Cardano Tx Hash, or direct PDF drop with instant green **Verified** or red **Tampered / Hash Mismatch** side-by-side comparison.

---

## Judge-Ready FAQ

**1. Why Cardano instead of a centralized database or Ethereum?**
A centralized database can be altered by whoever controls it; international buyers need a neutral, tamper-evident timestamp. Cardano offers predictable, low transaction fees, native transaction metadata (`label 84720`) without needing custom smart contracts for MVP anchoring, and strong deterministic tooling (`@meshsdk/core`, Blockfrost, Eternl).

**2. Are confidential invoices or pricing stored on-chain?**
**No.** Zero bytes of the PDF or unit pricing are uploaded to Cardano or Supabase. Only the 64-character SHA-256 fingerprint and minimal non-sensitive reference metadata (`EP-2026-XXXX`, document type, invoice ref) are anchored under metadata label `84720`.

**3. Does the overseas buyer need a wallet, account, or ADA?**
**No.** Buyers open `/verify` or scan the QR code (`/verify/EP-2026-XXXX`) in any desktop or mobile browser, drop their PDF, and get an instant result backed by server-side Blockfrost verification.

**4. Does ExportProof guarantee the exporter didn't falsify the original invoice?**
We state this boundary explicitly: ExportProof proves **post-issuance integrity and timestamping** (that the document has not been altered since anchoring and came from the exporter's proof), not third-party customs/auditor verification of the underlying trade claims.

**5. What happens if even 1 character in the PDF is edited?**
SHA-256 is avalanche-sensitive: changing a single digit (e.g., `$18,450.00` → `$19,450.00`) produces a completely different 64-character digest, immediately triggering the red **Tamper Alert — Hash Mismatch** banner showing both hashes side-by-side.

**6. What if a document is superseded or cancelled?**
Exporters can revoke a proof (`status = 'revoked'`). Database lifecycle guards (`002_lifecycle_guards.sql`) prevent overwriting an anchored transaction hash, and any subsequent buyer verification immediately returns a **Revoked** warning.

**7. How can judges verify this is a real Cardano transaction and not mocked?**
Every blockchain write uses a real CIP-30 wallet signature (`Eternl` on Preprod) and `MeshTxBuilder`, and verification queries live Blockfrost Preprod endpoints (`/txs/{hash}` and `/txs/{hash}/metadata`). You can inspect our live anchored proof [`EP-2026-FPQJ`](https://export-proof.vercel.app/verify/EP-2026-FPQJ) directly on [Cardanoscan Preprod](https://preprod.cardanoscan.io/transaction/b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66).

**8. How does Midnight fit into the post-MVP roadmap?**
Once the Cardano integrity MVP is adopted, **Midnight** selective disclosure (via zero-knowledge proofs) is our planned extension so exporters can prove specific trade attributes—such as *"shipment value > \$10,000"* or *"validSriLankanOrigin = true"*—to customs, banks, or buyers without revealing raw commercial invoice figures.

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
- [Pitch & Demo Video (1080p MP4)](./docs/ExportProof-Pitch-Video.mp4)

## License

Licensed under the [Apache License, Version 2.0](./LICENSE).
