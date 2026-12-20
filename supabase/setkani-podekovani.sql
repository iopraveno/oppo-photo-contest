-- After the closed preview (admin /admin/setkani, page /setkani/anketa): the thank-you e-mail with the discount code
-- and the one-click answer to "256 GB for 5 000 Kč less, or 512 GB?".
-- Run once in Supabase → SQL Editor, after setkani.sql. Safe to run again.

alter table public.setkani_invites
  add column if not exists thanks_sent_at  timestamptz,                                    -- thank-you e-mail
  add column if not exists storage_pick    text check (storage_pick in ('256', '512')),    -- latest answer
  add column if not exists storage_pick_at timestamptz;
