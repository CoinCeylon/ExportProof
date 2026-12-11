-- ExportProof Sample Seed Data (Sri Lankan SME Exporters + Draft Export Proofs)
-- Run in Supabase SQL Editor AFTER applying `supabase/migrations/001_initial_schema.sql`.
-- All seed proofs are explicitly marked `draft` with NULL Cardano transaction fields.
-- Never fabricate or hardcode mock Cardano transaction hashes.

-- 1. Sample Sri Lankan SME Exporters
insert into public.exporters (
  id,
  company_name,
  registration_number,
  country,
  sector,
  contact_email,
  wallet_address
)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Lanka Loom Apparel Exports (Pvt) Ltd',
    'PV-00248912',
    'Sri Lanka',
    'Apparel',
    'exports@lankaloom.example',
    null
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Serendib Spice & Ceylon Tea Exports (Pvt) Ltd',
    'PV-00319405',
    'Sri Lanka',
    'Agri-Export & Tea',
    'trade@serendibtea.example',
    null
  )
on conflict (id) do nothing;

-- 2. Sample Draft Export Proofs (unanchored until signed with a real Preprod wallet)
insert into public.export_proofs (
  id,
  proof_code,
  exporter_id,
  exporter_name,
  buyer_name,
  buyer_country,
  document_type,
  document_reference,
  shipment_reference,
  file_name,
  file_size_bytes,
  file_mime_type,
  sha256_hash,
  status,
  cardano_network,
  cardano_tx_hash,
  cardano_block_height,
  cardano_slot,
  metadata_label,
  anchored_at,
  notes
)
values
  (
    '22222222-2222-4222-8222-222222222201',
    'EP-2026-0001',
    '11111111-1111-4111-8111-111111111101',
    'Lanka Loom Apparel Exports (Pvt) Ltd',
    'Nordic Apparel Imports GmbH',
    'Germany',
    'commercial_invoice',
    'INV-2026-0842',
    'SHP-CMB-HAM-092',
    'Commercial_Invoice_INV-2026-0842.pdf',
    248320,
    'application/pdf',
    '1f61b5cd6092128103d96347f07b2e4b5b269ae38e0f854570dae66071206ade',
    'draft',
    'preprod',
    null,
    null,
    null,
    84720,
    null,
    'Draft seed record for Q4 organic cotton knitwear shipment (Colombo to Hamburg). Anchor via Preprod wallet.'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'EP-2026-0002',
    '11111111-1111-4111-8111-111111111101',
    'Lanka Loom Apparel Exports (Pvt) Ltd',
    'Thames Retail Sourcing Ltd',
    'United Kingdom',
    'certificate_of_origin',
    'COO-2026-0194',
    'SHP-CMB-FXT-118',
    'Certificate_of_Origin_COO-2026-0194.pdf',
    184960,
    'application/pdf',
    'c0105eca4a150a56e36b2a4edd51a245aa79c73aa80ee333abbecde04e796ede',
    'draft',
    'preprod',
    null,
    null,
    null,
    84720,
    null,
    'Draft seed record for UK DCTS preferential origin certificate (Colombo to Felixstowe).'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'EP-2026-0003',
    '11111111-1111-4111-8111-111111111101',
    'Lanka Loom Apparel Exports (Pvt) Ltd',
    'Benelux Knitwear Trading BV',
    'Netherlands',
    'packing_list',
    'PKL-2026-0411',
    'SHP-CMB-RTM-204',
    'Packing_List_PKL-2026-0411.pdf',
    152480,
    'application/pdf',
    '9f565943138c599e0b5c8b436df70e321151323a1ac6ac2df26f8c88137e675f',
    'draft',
    'preprod',
    null,
    null,
    null,
    84720,
    null,
    'Draft seed record for 40ft container carton manifest (Colombo to Rotterdam).'
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    'EP-2026-0004',
    '11111111-1111-4111-8111-111111111102',
    'Serendib Spice & Ceylon Tea Exports (Pvt) Ltd',
    'Hanseatic Tea & Botanicals GmbH',
    'Germany',
    'quality_certificate',
    'QCT-2026-0088',
    'SHP-CMB-HAM-305',
    'Quality_Certificate_QCT-2026-0088.pdf',
    210440,
    'application/pdf',
    '7abd6250d3cd041311cc5fca461e09c5c05d6df0c39ee89dfa7370530e99dce4',
    'draft',
    'preprod',
    null,
    null,
    null,
    84720,
    null,
    'Draft seed record for EU MRL pesticide compliance & single-origin Ceylon black tea lot certificate.'
  )
on conflict (proof_code) do nothing;
