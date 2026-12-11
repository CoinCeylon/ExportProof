-- ExportProof Initial Database Schema (Supabase PostgreSQL)
-- Run in Supabase SQL Editor or via Supabase CLI (`supabase db push`)

create extension if not exists "pgcrypto";

-- 1. Exporters (SME organizations issuing verifiable export proofs)
create table if not exists public.exporters (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  registration_number text,
  country text not null default 'Sri Lanka',
  sector text not null default 'Apparel',
  contact_email text,
  wallet_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Export Proofs (off-chain metadata + SHA-256 fingerprint + Cardano tx anchor)
create table if not exists public.export_proofs (
  id uuid primary key default gen_random_uuid(),
  proof_code text not null unique, -- Human-friendly verification ID, e.g. EP-2026-0001
  exporter_id uuid references public.exporters(id) on delete set null,
  exporter_name text not null,
  buyer_name text not null,
  buyer_country text not null,
  document_type text not null check (
    document_type in (
      'commercial_invoice',
      'certificate_of_origin',
      'packing_list',
      'bill_of_lading',
      'quality_certificate',
      'other'
    )
  ),
  document_reference text not null, -- e.g. INV-2026-0842
  shipment_reference text,
  file_name text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  file_mime_type text not null,
  sha256_hash text not null check (sha256_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'draft' check (
    status in ('draft', 'anchoring', 'anchored', 'revoked', 'failed')
  ),
  cardano_network text not null default 'preprod' check (cardano_network = 'preprod'),
  cardano_tx_hash text unique check (cardano_tx_hash is null or cardano_tx_hash ~ '^[a-f0-9]{64}$'),
  cardano_block_height bigint check (cardano_block_height is null or cardano_block_height >= 0),
  cardano_slot bigint check (cardano_slot is null or cardano_slot >= 0),
  metadata_label integer not null default 84720,
  anchored_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Verification Events (audit trail when buyers verify a proof)
create table if not exists public.verification_events (
  id uuid primary key default gen_random_uuid(),
  proof_id uuid not null references public.export_proofs(id) on delete cascade,
  submitted_hash text check (submitted_hash is null or submitted_hash ~ '^[a-f0-9]{64}$'),
  result text not null check (
    result in ('verified', 'mismatch', 'unanchored', 'revoked', 'not_found')
  ),
  on_chain_checked boolean not null default false,
  on_chain_match boolean,
  verifier_note text,
  verified_at timestamptz not null default now()
);

-- Indexes for fast lookup by proof code, hash, tx hash, and recency
create index if not exists idx_export_proofs_proof_code on public.export_proofs (proof_code);
create index if not exists idx_export_proofs_sha256_hash on public.export_proofs (sha256_hash);
create index if not exists idx_export_proofs_tx_hash on public.export_proofs (cardano_tx_hash);
create index if not exists idx_export_proofs_status on public.export_proofs (status);
create index if not exists idx_export_proofs_created_at on public.export_proofs (created_at desc);
create index if not exists idx_verification_events_proof_id on public.verification_events (proof_id, verified_at desc);

-- Auto-update updated_at timestamp
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_exporters_updated_at on public.exporters;
create trigger trg_exporters_updated_at
before update on public.exporters
for each row execute function public.set_updated_at();

drop trigger if exists trg_export_proofs_updated_at on public.export_proofs;
create trigger trg_export_proofs_updated_at
before update on public.export_proofs
for each row execute function public.set_updated_at();

-- Row Level Security (MVP baseline: refine in Member 3 issue if Auth is enabled)
alter table public.exporters enable row level security;
alter table public.export_proofs enable row level security;
alter table public.verification_events enable row level security;

-- Public read access to export_proofs for buyer verification (no confidential files are stored here)
drop policy if exists "Public can read export proofs" on public.export_proofs;
create policy "Public can read export proofs"
  on public.export_proofs for select
  using (true);

-- Hackathon MVP write policies (tighten with Supabase Auth in production)
drop policy if exists "MVP insert export proofs" on public.export_proofs;
create policy "MVP insert export proofs"
  on public.export_proofs for insert
  with check (true);

drop policy if exists "MVP update export proofs" on public.export_proofs;
create policy "MVP update export proofs"
  on public.export_proofs for update
  using (true)
  with check (true);

drop policy if exists "Public can insert verification events" on public.verification_events;
create policy "Public can insert verification events"
  on public.verification_events for insert
  with check (true);

drop policy if exists "Public can read verification events" on public.verification_events;
create policy "Public can read verification events"
  on public.verification_events for select
  using (true);

drop policy if exists "Public can read exporters" on public.exporters;
create policy "Public can read exporters"
  on public.exporters for select
  using (true);
