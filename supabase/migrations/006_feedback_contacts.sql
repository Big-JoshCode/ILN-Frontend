-- Migration: 006_feedback_contacts.sql
-- Purpose: private storage for optional feedback contact emails (#1467).
-- The public GitHub issue only references the opaque row id. Access is limited
-- to the service role; anon and authenticated clients have no access.

create table if not exists public.feedback_contacts (
  id uuid primary key,
  email text not null,
  created_at timestamptz not null default now()
);

alter table public.feedback_contacts enable row level security;
revoke all on table public.feedback_contacts from anon, authenticated;
grant all on table public.feedback_contacts to service_role;
