-- Closed preview for invited guests (pages /setkani and /setkani/pripominka, admin /admin/setkani).
-- Run once in Supabase → SQL Editor. Safe to run again. The same block is at the end of schema.sql.

create extension if not exists pgcrypto;

create table if not exists public.setkani_invites (
  id               uuid primary key default gen_random_uuid(),
  event            text not null,                                  -- SETKANI.slug in lib/config.ts
  name             text not null default '',
  email            text not null,                                  -- stored lower-case
  source           text not null default 'rucne',                  -- rucne | photowalk | dotaznik
  token            uuid not null default gen_random_uuid(),        -- personal link in both e-mails
  invite_sent_at   timestamptz,                                    -- invitation e-mail
  rsvp             text check (rsvp in ('yes', 'no')),             -- answer on /setkani, null = none yet
  rsvp_at          timestamptz,
  reminder_sent_at timestamptz,                                    -- reminder e-mail
  reconfirm        text check (reconfirm in ('yes', 'no')),        -- answer on /setkani/pripominka
  reconfirm_at     timestamptz,
  created_at       timestamptz not null default now(),
  unique (event, email)
);

create unique index if not exists setkani_invites_token_idx on public.setkani_invites (token);
create index if not exists setkani_invites_event_idx on public.setkani_invites (event, created_at);

-- Server only (service role key), closed to the public API like the other tables.
alter table public.setkani_invites enable row level security;
revoke all on public.setkani_invites from anon, authenticated;

-- Tracking for the closed preview (admin /admin/setkani): when the invitation and the reminder were first opened
-- (a tiny image in the e-mail) and when the guest first opened their page from each e-mail.
-- Run once in Supabase → SQL Editor, after setkani.sql. Safe to run again.

alter table public.setkani_invites
  add column if not exists invite_opened_at   timestamptz,
  add column if not exists invite_viewed_at   timestamptz,
  add column if not exists reminder_opened_at timestamptz,
  add column if not exists reminder_viewed_at timestamptz;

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
