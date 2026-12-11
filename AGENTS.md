# ExportProof — Agent Instructions

## Project Objective

Build a practical, reliable export document verification MVP for **UniHack 2026** (*Blockchain for Real-World Adoption*, Business & Digital Services category).

Prioritize working functionality, business value, simplicity, and demonstration quality. ExportProof proves **document integrity** (that a buyer's copy matches the cryptographic fingerprint anchored on Cardano Preprod at issuance time) without placing confidential export documents on-chain.

## Engineering Principles

- Avoid overengineering; keep everything inside this single Next.js application.
- Prefer simple, readable, strictly typed TypeScript (`strict: true`).
- Reuse existing components in `src/components/ui` and shared helpers in `src/lib` before creating new ones.
- Do not introduce unnecessary dependencies.
- Use `pnpm` as the package manager (`pnpm add`, `pnpm dev`, `pnpm build`, `pnpm lint`).
- Keep changes tightly scoped to your assigned GitHub issue and branch.

## Architecture & Stack

- **Framework:** Next.js 16 (App Router, `src/` directory, Turbopack)
- **Language:** TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4 + `shadcn/ui` (powered by `@base-ui/react` primitives — do **not** use Radix `asChild`; use `buttonVariants(...)` on `Link` or Base UI's `render` prop) + `lucide-react`
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`)
- **Validation:** `zod` v4 (shared schemas in `src/lib/validation.ts`)
- **Blockchain:** Cardano Preprod testnet via Mesh SDK (`@meshsdk/core`) and Blockfrost REST API (server-side only)
- **Hashing & QR:** SHA-256 (`src/lib/hash.ts`) + `qrcode` (`src/lib/qr.ts`)

## Team Ownership Boundaries (Avoid Merge Conflicts)

We work as 4 teammates on feature branches merged into `main` via Pull Requests:

| Role | Primary Paths |
| --- | --- |
| **Member 1 — Frontend, Dashboard & UX** | `src/app/dashboard/**`, `src/app/issue/**` (form & UI), `src/components/dashboard/**`, `src/components/issue/**`, `src/components/layout/**` |
| **Member 2 — Cardano, Wallet & Blockchain** | `src/lib/cardano.ts`, `src/lib/blockfrost.ts`, `src/components/wallet/**`, `src/app/api/cardano/**` |
| **Member 3 — Database, Backend & Business Logic** | `supabase/**`, `src/lib/supabase.ts`, `src/lib/proofs-repo.ts`, `src/app/api/proofs/**` |
| **Member 4 — Public Verification, Testing & Demo** | `src/app/verify/**`, `src/app/api/verify/**`, `src/components/verify/**`, `tests/**`, `docs/DEMO.md` |

### Shared Contract Rule

- `src/types/export-proof.ts`, `src/types/cardano.ts`, `src/types/api.ts`, and `src/lib/validation.ts` are **shared contracts**.
- Do not make breaking changes to shared contracts without updating dependent consumers and noting it clearly in your PR description.

## Security Rules

- **Never** commit secrets, `.env.local`, private keys, wallet seed phrases, Blockfrost keys, or real confidential export documents.
- **Testnet only:** always target Cardano `preprod` (`CARDANO_NETWORK=preprod`). Never mainnet.
- Keep confidential export documents strictly off-chain. Only SHA-256 fingerprints and non-sensitive proof metadata go on Cardano.
- Keep `BLOCKFROST_PROJECT_ID` and `SUPABASE_SERVICE_ROLE_KEY` strictly on the server (never prefix with `NEXT_PUBLIC_`).
- Validate all API inputs with Zod schemas.
- **Never present mock or simulated blockchain transactions as real Cardano transactions.** If wallet/Blockfrost is unconfigured, display a clear error or configuration state.

## UI and UX Standards

- Professional, trustworthy B2B SaaS appearance tailored for exporters and international buyers.
- Responsive and accessible layouts (keyboard navigable, clear labels, proper contrast).
- Explicit loading, empty, success, and error states for every async action (file hashing, wallet connection, tx submission, confirmation lookup, verification).
- Avoid excessive animations and visual clutter.

## Definition of Done

Before opening a Pull Request for an issue, verify:

1. The issue's acceptance criteria are met end-to-end.
2. Error and edge cases are handled gracefully.
3. `pnpm lint` and `pnpm build` succeed with zero errors.
4. Relevant tests pass (`pnpm test`).
5. No secrets or unintended files are staged (`git diff --cached --stat`).
6. Documentation is updated if behavior, env vars, or contracts changed.

## Scope Control

Do **not** introduce custom tokens, NFTs, payment gateways, microservices, complex Plutus/Aiken smart contracts, or extra blockchains unless explicitly approved by the team. Midnight selective disclosure is an optional post-MVP extension only after the Cardano MVP works end-to-end.
