# ExportProof — Demo Guide (UniHack 2026)

> Target demo video length: **2–4 minutes** (Judging Weight: Pitch & Demo = 25%).

## Pre-Demo Checklist

- [x] App deployed on Vercel (`https://export-proof.vercel.app`) with `/api/health` green.
- [x] Supabase migrations applied and seeded with Sri Lankan apparel export proofs.
- [x] Eternl wallet set to **Cardano Preprod** with test ADA (`tADA`) from the Cardano Preprod faucet.
- [x] Two sample PDFs prepared:
  1. `Commercial_Invoice_SL_Apparel_2026.pdf` (authentic original)
  2. `Commercial_Invoice_SL_Apparel_2026_TAMPERED.pdf` (1-character edit to simulate tampering)
- [x] `BLOCKFROST_PROJECT_ID` configured for Preprod.

## Live Cardano Preprod Verification Evidence

- **Pitch & Demo Video (1080p Full HD, 3m 52s):** [ExportProof-Pitch-Video.mp4](./ExportProof-Pitch-Video.mp4)
- **Live App:** https://export-proof.vercel.app
- **Proof Code:** `EP-2026-FPQJ` (`https://export-proof.vercel.app/verify/EP-2026-FPQJ`)
- **Cardano Preprod Tx Hash:** `b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66`
- **Cardanoscan Preprod:** https://preprod.cardanoscan.io/transaction/b3e53d3c03b7d64b85afab0e22b4a90365ba7916e420b7de871ccb217ec89a66
- **Block Height / Slot:** `5517767` / `141336353` (`2026-12-11 20:05:53 UTC`, Metadata Label `84720`)

## Recommended 3-Minute Demo Script

1. **0:00 – 0:35 | The Problem & Landing Page (`/`)**
   - Introduce ExportProof: helping Sri Lankan SME apparel exporters prove document integrity to international buyers without exposing confidential trade PDFs on-chain.
2. **0:35 – 1:40 | Exporter Flow (`/issue`)**
   - Drop `Commercial_Invoice_SL_Apparel_2026.pdf` -> show instant client-side SHA-256 calculation (note: file stays off-chain).
   - Fill shipment/invoice metadata and connect **Eternl (Preprod)**.
   - Click **Anchor on Cardano Preprod** -> sign real testnet transaction -> display real Tx Hash + Cardanoscan Preprod link + generated QR code.
3. **1:40 – 2:30 | Buyer Verification & Tamper Detection (`/verify/[proofCode]`)**
   - Open the verification link (no wallet needed for the buyer!).
   - Drop the authentic PDF -> **VERIFIED** badge (local SHA-256 matches both off-chain proof and live Cardano Preprod on-chain metadata via Blockfrost).
   - Drop the tampered PDF -> **TAMPERED / MISMATCH** alert showing the two hashes differ.
4. **2:30 – 3:00 | Dashboard & Business Impact (`/dashboard`)**
   - Show the exporter dashboard with live status, verification count, and freemium SaaS positioning for Sri Lankan SMEs.
