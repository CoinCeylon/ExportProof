# ExportProof

**Verifiable exports. Trusted trade.**

ExportProof is a blockchain-powered export document verification platform designed to help Sri Lankan small and medium-sized exporters establish trust with international buyers.

Developed for **UniHack 2026 — Blockchain for Real-World Adoption** (*Business & Digital Services* category).

## The Problem

Small and medium-sized exporters often lack affordable and accessible tools to demonstrate the integrity of their export documentation to international buyers.

Traditional email-based document sharing makes independent verification difficult and exposes businesses to document tampering, disputes, and reduced buyer confidence.

## Our Solution

ExportProof enables exporters to compute cryptographic SHA-256 fingerprints of export documents locally in the browser, anchor those fingerprints on the **Cardano Preprod testnet**, and share verifiable proofs with international buyers via QR codes and verification links.

> ExportProof proves **document integrity and timestamped issuance**, not that the factual claims inside the original document were audited by a third party.

## Core Features

- **Exporter Dashboard** (`/dashboard`) — Manage issued export proofs, track anchoring status, and share QR codes
- **Export Document Issuance** (`/issue`) — Client-side SHA-256 document fingerprinting + Cardano Preprod anchoring via Mesh SDK & Eternl wallet
- **Independent Buyer Verification** (`/verify` & `/verify/[proofId]`) — Public verification portal with file hash comparison and live on-chain Blockfrost verification (no wallet required for buyers)
- **QR-Based Proof Sharing** — Instant downloadable QR codes linking directly to each document's public verification page

## Target Users

Sri Lankan SME exporters—initially focusing on the apparel sector—and their international buyers.

## Business Model

A proposed freemium B2B SaaS model, with paid plans for higher verification volumes, branded verification portals, audit trails, and trade-association onboarding.

## Technology Stack

- **Frontend & API:** Next.js (App Router), React, TypeScript
- **Styling & UI:** Tailwind CSS, `shadcn/ui`, `lucide-react`
- **Database:** Supabase PostgreSQL
- **Blockchain:** Cardano Preprod testnet (`@meshsdk/core`, Blockfrost API, Eternl wallet)
- **Hashing & QR:** SHA-256 (Web Crypto / Node Crypto), `qrcode`, `zod`

## Local Development

### Prerequisites

- Node.js 24 LTS (all team members should stay on the same major version)
- `pnpm` (`npm install -g pnpm`)

### Setup

```bash
git clone https://github.com/CoinCeylon/ExportProof.git
cd ExportProof
pnpm install
cp .env.example .env.local
```

Fill in `.env.local` with your Supabase project credentials and a **Cardano Preprod** Blockfrost project ID, then start the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Verification Commands

```bash
pnpm lint
pnpm build
```

## Team Workflow

We use feature branches merged into `main` via Pull Requests:

```bash
git switch main
git pull origin main
git switch -c feat/<short-feature-name>
```

See [AGENTS.md](./AGENTS.md) for engineering standards, file ownership boundaries, and Definition of Done.

## Documentation

- [Product Scope](./docs/PROJECT.md)
- [System Architecture](./docs/ARCHITECTURE.md)
- [Market Research & Business Model](./docs/MARKET.md)
- [Demo Guide](./docs/DEMO.md)
- [Pitch & Demo Video (1080p MP4)](./docs/ExportProof-Pitch-Video.mp4)

## Blockchain and Privacy

Only document fingerprints (SHA-256) and necessary non-sensitive proof metadata are anchored on Cardano Preprod (metadata label `84720`). Confidential business documents remain strictly off-chain.

Midnight-based selective disclosure is planned as an optional post-MVP extension after the Cardano MVP is complete.

## Project Status

Deployed and live for **UniHack 2026**:
- **Live Demo:** https://export-proof.vercel.app
- **Pitch Video (1080p Full HD):** [ExportProof-Pitch-Video.mp4](./docs/ExportProof-Pitch-Video.mp4)
- **Health Check:** https://export-proof.vercel.app/api/health

## License

Licensed under the [Apache License, Version 2.0](./LICENSE).
