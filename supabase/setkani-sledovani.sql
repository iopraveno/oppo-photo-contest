-- Tracking for the closed preview (admin /admin/setkani): when the invitation and the reminder were first opened
-- (a tiny image in the e-mail) and when the guest first opened their page from each e-mail.
-- Run once in Supabase → SQL Editor, after setkani.sql. Safe to run again.

alter table public.setkani_invites
  add column if not exists invite_opened_at   timestamptz,
  add column if not exists invite_viewed_at   timestamptz,
  add column if not exists reminder_opened_at timestamptz,
  add column if not exists reminder_viewed_at timestamptz;
