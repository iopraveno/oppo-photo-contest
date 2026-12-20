-- OPPO Photo Contest: Lovci světla
-- Run once in Supabase → SQL Editor.

create extension if not exists pgcrypto;

-- One row per approved Instagram post.
create table if not exists public.entries (
  id            uuid primary key default gen_random_uuid(),
  shortcode     text not null unique,          -- Instagram post code, e.g. C9xYz12AbCd
  permalink     text not null,                 -- https://www.instagram.com/p/<shortcode>/
  author_handle text not null,                 -- Instagram username without @
  shot_on_oppo  boolean not null default false,
  hidden        boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists entries_author_idx on public.entries (lower(author_handle));

-- One vote per user per entry.
create table if not exists public.votes (
  id          bigint generated always as identity primary key,
  entry_id    uuid not null references public.entries (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  voter_email text,
  ip_hash     text,
  created_at  timestamptz not null default now(),
  unique (entry_id, user_id)
);

create index if not exists votes_entry_idx on public.votes (entry_id);
create index if not exists votes_ip_idx on public.votes (ip_hash, created_at);
create index if not exists votes_user_idx on public.votes (user_id);

-- Entries with their vote counts.
create or replace view public.entry_scores as
select e.*, count(v.id)::int as votes
from public.entries e
left join public.votes v on v.entry_id = e.id
group by e.id;

-- The website talks to the database only from the server with the service role key.
-- Row level security with no policies keeps the tables closed to the public API.
alter table public.entries enable row level security;
alter table public.votes enable row level security;

revoke all on public.entries from anon, authenticated;
revoke all on public.votes from anon, authenticated;
revoke all on public.entry_scores from anon, authenticated;


-- Photo walk sign-ups (page /photowalk, admin /admin/photowalk).
create table if not exists public.photowalk_signups (
  id                    uuid primary key default gen_random_uuid(),
  event                 text not null,                 -- PHOTOWALK.slug in lib/config.ts
  name                  text not null,
  email                 text not null,                 -- stored lower-case
  phone                 text not null,
  brand                 text not null check (brand in ('OPPO', 'OnePlus', 'Jiná značka')),
  model                 text not null,
  status                text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  ip_hash               text,
  created_at            timestamptz not null default now(),
  confirmed_at          timestamptz,
  confirm_email_sent_at timestamptz,
  unique (event, email)
);

create index if not exists photowalk_signups_event_idx on public.photowalk_signups (event, status, created_at);
create index if not exists photowalk_signups_ip_idx on public.photowalk_signups (ip_hash, created_at);

-- Server only (service role key), closed to the public API like the other tables.
alter table public.photowalk_signups enable row level security;
revoke all on public.photowalk_signups from anon, authenticated;

-- Reminder and attendance confirmation (also in photowalk-ucast.sql).
alter table public.photowalk_signups
  add column if not exists rsvp_token       uuid not null default gen_random_uuid(), -- personal link in the reminder e-mail
  add column if not exists attendance       text check (attendance in ('yes', 'no')), -- null = no answer yet
  add column if not exists attendance_at    timestamptz,
  add column if not exists reminder_sent_at timestamptz;

create unique index if not exists photowalk_signups_rsvp_token_idx on public.photowalk_signups (rsvp_token);

-- Thank-you e-mail with a discount code (also in photowalk-podekovani.sql).
alter table public.photowalk_signups
  add column if not exists thanks_sent_at timestamptz, -- when the thank-you e-mail went out
  add column if not exists discount_code  text;        -- the code it carried

-- ---------------------------------------------------------------------------
-- Wide phone survey (also in dotaznik.sql).
create extension if not exists pgcrypto;

create table if not exists public.survey_responses (
  id               uuid primary key default gen_random_uuid(),
  survey           text not null,                    -- SURVEY.slug in lib/survey.ts
  answers          jsonb not null,                   -- { questionId: value | [values] | { row: value } }
  open_answers     jsonb not null default '{}'::jsonb, -- optional free text
  src              text not null default 'primo',    -- ?src= from the link (influencer, newsletter, sharing)
  wants_meeting    boolean,                          -- invite to an in-person session; null = not asked (under 18)
  email            text,                             -- only with contact_consent
  contact_consent  boolean not null default false,
  duration_s       integer,                          -- time from start to submit
  device           text,                             -- 'mobil' or 'pocitac'
  ip_hash          text,
  created_at       timestamptz not null default now()
);

create index if not exists survey_responses_survey_idx on public.survey_responses (survey, created_at);
create index if not exists survey_responses_ip_idx on public.survey_responses (ip_hash, created_at);

-- Server only (service role key), closed to the public API like the other tables.
alter table public.survey_responses enable row level security;
revoke all on public.survey_responses from anon, authenticated;

-- ---- Closed preview for invited guests (also in setkani.sql) ----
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

-- After the closed preview (admin /admin/setkani, page /setkani/anketa): the thank-you e-mail with the discount code
-- and the one-click answer to "256 GB for 5 000 Kč less, or 512 GB?".
-- Run once in Supabase → SQL Editor, after setkani.sql. Safe to run again.

alter table public.setkani_invites
  add column if not exists thanks_sent_at  timestamptz,                                    -- thank-you e-mail
  add column if not exists storage_pick    text check (storage_pick in ('256', '512')),    -- latest answer
  add column if not exists storage_pick_at timestamptz;
