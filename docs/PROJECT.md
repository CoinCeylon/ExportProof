# ExportProof — Product Scope

## Overview

**ExportProof** is a blockchain-powered export document integrity platform built for **UniHack 2026** (*Business & Digital Services* category).

It enables Sri Lankan small and medium-sized exporters (starting with the apparel sector) to anchor cryptographic SHA-256 fingerprints of key trade documents on the **Cardano Preprod testnet** and share tamper-evident verification links and QR codes with international buyers.

## Problem Statement

Sri Lankan SME exporters routinely email PDFs of Commercial Invoices, Certificates of Origin, Packing Lists, Bills of Lading, and Quality Certificates to overseas buyers. Without expensive enterprise EDI/trade-finance software:

- Buyers cannot easily verify whether a received PDF was altered in transit or forged.
- Disputes and manual re-confirmations slow down shipments and hurt SME credibility.
- Exporters cannot upload confidential pricing and buyer records onto public ledgers.

## Solution & Trust Boundary

1. **Off-chain confidentiality:** The exporter's original PDF never leaves their control and is never uploaded to the blockchain. Hashing happens client-side in the browser using SHA-256.
2. **On-chain integrity:** Only the 64-character SHA-256 fingerprint and minimal non-sensitive metadata (proof code, document type, version) are anchored in Cardano Preprod transaction metadata (label `84720`).
3. **Independent buyer verification:** An international buyer opens a verification link (or scans a QR code), drops their received PDF, and sees immediately whether:
   - The file's SHA-256 matches the recorded proof, **and**
   - That exact hash is anchored on-chain in Cardano Preprod via Blockfrost (with direct link to Cardanoscan Preprod).

> **Important trust statement:** ExportProof proves **document integrity and timestamped issuance** (that the document matches what the exporter anchored), not that the factual claims inside the document were audited by a third-party authority.

## MVP Scope (UniHack 2026)

- Exporter Dashboard (`/dashboard`) — KPIs, searchable proof table, status badges, QR modal, Cardanoscan links.
- Issue Export Proof (`/issue`) — Client-side SHA-256 hashing, metadata form, Eternl wallet connection via Mesh SDK, real Cardano Preprod metadata transaction, Supabase persistence, instant QR code generation.
- Public Buyer Verification (`/verify` and `/verify/[proofId]`) — File dropzone hash comparison, Supabase record check, independent Cardano Preprod on-chain verification via Blockfrost, tamper detection demo, verification event log.

## Out of Scope for MVP

- Custom tokens, NFTs, or Plutus/Aiken smart contracts.
- Payment processing or multi-chain support.
- Full KYC/customs authority integration.
- Midnight selective disclosure (optional post-MVP extension once Cardano flow is rock solid).
