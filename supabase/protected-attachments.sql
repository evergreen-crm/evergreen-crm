-- Password-protected attachments (Nov 30, 2026). Every PDF the CRM emails is locked (AES-256) with a new
-- automatic password, and the password goes in a second, separate email. This log records what was sent,
-- to whom and when. The password itself is never stored.
create table if not exists public.protected_sends (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  to_email text not null,
  recipient_name text,
  kind text not null,                 -- 'signed_copy' | 'orientation_certificate' | ...
  source_id uuid,
  file_names text[] not null default '{}',
  file_email_ok boolean not null default false,
  password_email_ok boolean not null default false,
  error text,
  sent_at timestamptz not null default now()
);
alter table public.protected_sends enable row level security;
-- Read only, for the Administrator and directors (level 4+). Only the server writes.
drop policy if exists protected_sends_read on public.protected_sends;
create policy protected_sends_read on public.protected_sends for select to authenticated
  using (coalesce(app_level(), 0) >= 4 or app_role() = 'admin');
revoke all on public.protected_sends from anon;
grant select on public.protected_sends to authenticated;
