-- Signed non-disclosure agreements for the closed preview (/setkani/nda, admin /admin/setkani).
-- One row per guest. The drawn signature is kept as a PNG data URL; the PDF is rebuilt from this row on demand.
-- Run once in Supabase → SQL Editor, after setkani.sql. Safe to run again.

create table if not exists public.setkani_nda (
  invite_id   uuid primary key references public.setkani_invites(id) on delete cascade,
  name        text not null,
  birth_date  date not null,
  email       text not null,
  place       text not null,
  signature   text not null,          -- PNG data URL of the signature drawn on screen
  signed_at   timestamptz not null default now(),
  ip          text,
  user_agent  text,
  doc_version text not null,          -- NDA.version in lib/nda/text.ts
  doc_hash    text not null           -- SHA-256 of the signed text, the details and the signature
);

alter table public.setkani_nda add column if not exists birth_date date;
alter table public.setkani_nda enable row level security;
revoke all on public.setkani_nda from anon, authenticated;
