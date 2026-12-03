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
