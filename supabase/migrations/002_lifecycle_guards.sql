-- ExportProof Lifecycle & Security Hardening Migration
-- Idempotent migration safe to run after `001_initial_schema.sql`.

-- 1. Pin function search_path to satisfy PostgreSQL / Supabase security checks
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Enforce DB-level constraints for anchored proofs and Cardano Preprod metadata label
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_export_proofs_anchored_requires_tx'
  ) then
    alter table public.export_proofs
      add constraint chk_export_proofs_anchored_requires_tx
      check (status <> 'anchored' or cardano_tx_hash is not null);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_export_proofs_metadata_label'
  ) then
    alter table public.export_proofs
      add constraint chk_export_proofs_metadata_label
      check (metadata_label = 84720);
  end if;
end $$;

-- 3. Enforce immutable core fingerprint, anchored tx hash, and terminal revoked status at the DB layer
create or replace function public.guard_export_proof_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.proof_code is distinct from old.proof_code
    or new.sha256_hash is distinct from old.sha256_hash
    or new.cardano_network is distinct from old.cardano_network then
    raise exception 'Core export proof fingerprint fields are immutable.'
      using errcode = '23514';
  end if;

  if old.status = 'revoked' then
    if new.status is distinct from 'revoked'
      or new.cardano_tx_hash is distinct from old.cardano_tx_hash
      or new.cardano_block_height is distinct from old.cardano_block_height
      or new.cardano_slot is distinct from old.cardano_slot
      or new.anchored_at is distinct from old.anchored_at then
      raise exception 'Revoked export proofs are immutable.'
        using errcode = '23514';
    end if;
  end if;

  if old.status = 'anchored' then
    if new.status not in ('anchored', 'revoked') then
      raise exception 'Anchored export proofs can only remain anchored or transition to revoked.'
        using errcode = '23514';
    end if;

    if old.cardano_tx_hash is not null
      and new.cardano_tx_hash is distinct from old.cardano_tx_hash then
      raise exception 'Cardano transaction hash is immutable once anchored.'
        using errcode = '23514';
    end if;

    if old.cardano_block_height is not null
      and new.cardano_block_height is distinct from old.cardano_block_height then
      raise exception 'Confirmed Cardano block height is immutable.'
        using errcode = '23514';
    end if;

    if old.cardano_slot is not null
      and new.cardano_slot is distinct from old.cardano_slot then
      raise exception 'Confirmed Cardano slot is immutable.'
        using errcode = '23514';
    end if;

    if old.anchored_at is not null
      and new.anchored_at is distinct from old.anchored_at then
      raise exception 'Anchored timestamp is immutable once set.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_export_proofs_immutability on public.export_proofs;
create trigger trg_export_proofs_immutability
before update on public.export_proofs
for each row execute function public.guard_export_proof_immutability();

-- 4. Remove public anonymous read access to `exporters` (contains contact_email and wallet_address)
drop policy if exists "Public can read exporters" on public.exporters;
