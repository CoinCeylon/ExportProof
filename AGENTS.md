# ExportProof — Agent Instructions

## Project Objective

Build a practical, reliable export document verification MVP for **UniHack 2026** (*Blockchain for Real-World Adoption*, Business & Digital Services category).

Prioritize working functionality, business value, simplicity, and demonstration quality. ExportProof proves **document integrity** (that a buyer's copy matches the cryptographic fingerprint anchored on Cardano Preprod at issuance time) without placing confidential export documents on-chain.

## Engineering Principles

- Avoid overengineering; keep everything inside this single Next.js application.
- Prefer simple, readable, strictly typed TypeScript (`strict: true`).
- Reuse existing components in `src/components/ui` and shared helpers in `src/lib` before creating new ones.
- Do not introduce unnecessary dependencies.
- Use `pnpm` as the package manager (`pnpm add`, `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm test`).
- Keep changes tightly scoped to your assigned GitHub issue and branch.

## Architecture & Stack

- **Framework:** Next.js 16 (App Router, `src/` directory, Turbopack)
- **Language:** TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4 + `shadcn/ui` (powered by `@base-ui/react` primitives — do **not** use Radix `asChild`; use `buttonVariants(...)` on `Link` or Base UI's `render` prop) + `lucide-react`
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`)
- **Validation:** `zod` v4 (shared schemas in `src/lib/validation.ts`)
- **Blockchain:** Cardano Preprod testnet via Mesh SDK (`@meshsdk/core`) and Blockfrost REST API (server-side only)
- **Hashing & QR:** SHA-256 (`src/lib/hash.ts`) + `qrcode` (`src/lib/qr.ts`)

## Design System — Swiss Brutalist × iOS Fluidity (Light Theme)

We build a premium fintech-grade interface—**brutalist Swiss visual structure paired with Apple-like interaction fluidity**. Avoid generic rounded glass cards and ugly terminal-style blockchain dashboards.

### Visual Tokens (`src/app/globals.css`)
- **Canvas (Off-white):** `#F7F7F4` (`--background`)
- **Card Surface:** `#FFFFFF` (`--card`) with thin 1px structural borders (`#D9D9D2` / `--border`) instead of heavy drop shadows
- **Ink Black:** `#171717` (`--foreground`, `--primary`)
- **Concrete:** `#D9D9D2` (`--border`, subtle structural grid lines & dividers)
- **Brand Accent (Acid Lime):** `#B9F36A` (`--brand-accent`) — **always** pair with `#171717` ink black text (`--brand-accent-foreground`) for WCAG AAA contrast; never put white text on `#B9F36A`.
- **Corner Radius:** Square or subtly rounded (`--radius: 0.375rem` / `6px`–`8px`). Do **not** turn every panel into pill/glass cards.

### Typography & Layout
- Editorial display headings (`tracking-tight`, strong weight & size contrast) with Swiss grid alignment and generous whitespace.
- Strict `font-mono` (`tabular-nums`) for KPI figures, proof codes (`EP-2026-XXXX`), SHA-256 hashes, Cardano transaction IDs, block heights, and timestamps.

### Motion & Interaction (`animate` skill)
- Use the shared CSS easing tokens in `src/app/globals.css`:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entrances/exits)
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (on-screen movement)
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (modals/drawers)
- Animate **only** compositor-friendly properties (`transform`, `opacity`), never `scale(0)` (start from `scale(0.96)`), never `ease-in` on UI entrances.
- Ship `@media (prefers-reduced-motion: reduce)` and `@media (hover: hover)` gating alongside every transition.
- Do not animate frequently repeated actions or distract from readable financial/trade data.

## Blockchain UX Standards

Every blockchain-connected flow must reflect real wallet/provider and Cardano Preprod responses:
- **Wallet states:** Disconnected, connecting, connected (wallet name, truncated `addr_test1...`, `tADA` balance), wrong/missing wallet, disconnect.
- **Network guard:** Enforce Cardano Preprod (`networkId === 0`). Reject Mainnet with a clear warning and switching instructions.
- **Transaction lifecycle:** Awaiting signature, submitted/pending mempool, confirmed on-chain (block height, slot, timestamp), failed/rejected.
- **Fee & signature clarity:** Explain what metadata (label `84720`, hash + non-sensitive ref) is being signed and surface network fee/tADA faucet help on insufficient funds.
- **Transaction history:** Always expose real hash, timestamp, status badge, and direct `preprod.cardanoscan.io` explorer link.
- **Never fabricate blockchain state:** Never show a successful anchor or tx hash simply because a button was clicked.

## Installed Project Skills (`.agents/skills/`)

All four teammates share these project-level skills checked into `.agents/skills/`:
- `ui-ux-pro-max` — Design system intelligence, Swiss layouts, fintech UX patterns, and design reviews.
- `animate` — Emil Kowalski animation engineering (when to animate, compositor-only properties, curves, reduced motion).
- `accessibility` — WCAG 2.2 keyboard navigation, focus management, ARIA patterns, contrast.
- `performance` — Rendering, bundle, asset, and animation performance optimization.
- `core-web-vitals` — LCP, INP, and CLS optimization.

**Frontend Feature Workflow:** Design exploration (`ui-ux-pro-max`) → Implementation → Motion refinement (`animate`) → Accessibility & performance audit (`accessibility`, `performance`, `core-web-vitals`) → Build & visual verification.

## Multi-Agent Development Workflow (Required for PRs)

When implementing any feature or issue with an AI coding agent, run **specialized review agents in parallel** before committing and opening a Pull Request:

1. **QA & UX Reviewer Agent** — Verifies every acceptance criterion from the GitHub issue, edge cases (empty/invalid/race conditions), React lifecycle/cleanup, WCAG 2.2 accessibility, and missing unit tests.
2. **Security & Privacy Auditor Agent** — Audits off-chain document confidentiality, server-only secret boundaries (`BLOCKFROST_PROJECT_ID`, `SUPABASE_SERVICE_ROLE_KEY`), Cardano Preprod-only enforcement, zero mocked transactions, URL/filename sanitization, and Zod validation.
3. **System Integrity Architect Agent** — Verifies team ownership boundaries (zero merge conflicts), shared contract alignment (`src/types/*`, `src/lib/validation.ts`), Next.js 16 SSR/client hydration safety, and Base UI `shadcn/ui` compliance.

Address all **BLOCKER** and **IMPORTANT** findings, re-run `pnpm test`, `pnpm lint`, and `pnpm build`, and summarize the multi-agent review in the Pull Request description.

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

## Definition of Done

Before opening a Pull Request for an issue, verify:

1. The issue's acceptance criteria are met end-to-end.
2. Error, empty, loading, and edge cases are handled gracefully.
3. Multi-agent QA, Security, and System Integrity review passed with no unresolved blockers.
4. `pnpm test`, `pnpm lint`, and `pnpm build` succeed with zero errors.
5. No secrets or unintended files are staged (`git diff --cached --stat`).
6. Documentation is updated if behavior, env vars, or contracts changed.

## Scope Control

Do **not** introduce custom tokens, NFTs, payment gateways, microservices, complex Plutus/Aiken smart contracts, or extra blockchains unless explicitly approved by the team. Midnight selective disclosure is an optional post-MVP extension only after the Cardano MVP works end-to-end.
