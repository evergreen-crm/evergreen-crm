-- Careers: Casual / relief job type and email job alerts (Dec 2, 2026). Safe to run again.
alter table public.job_postings drop constraint if exists job_postings_employment_type_check;
alter table public.job_postings add constraint job_postings_employment_type_check
  check (employment_type in ('Full-time', 'Part-time', 'Full-time or part-time', 'Casual / relief'));

-- People who asked to hear about new jobs. Double opt-in (confirmed_at) for Canada's anti-spam law (CASL).
-- Server-only: no policies, so only the server (service key) reads or writes it.
create table if not exists public.job_alerts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (length(email) <= 200),
  regions text[] not null default '{}',          -- empty = every region
  programs text[] not null default '{}',         -- empty = MCFD and CLBC
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  consent_text text not null,
  confirmed_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
alter table public.job_alerts enable row level security;

-- One alert per person per posting, never twice.
create table if not exists public.job_alert_sends (
  alert_id uuid not null references public.job_alerts(id) on delete cascade,
  posting_id uuid not null references public.job_postings(id) on delete cascade,
  sent_at timestamptz not null default now(),
  result text,
  primary key (alert_id, posting_id)
);
alter table public.job_alert_sends enable row level security;

-- HR and the Administrator see how many people get alerts (no emails shown).
create or replace function public.job_alert_count()
returns table (confirmed bigint, waiting bigint) language sql stable security definer set search_path = public as $$
  select count(*) filter (where confirmed_at is not null and stopped_at is null),
         count(*) filter (where confirmed_at is null and stopped_at is null)
  from job_alerts;
$$;
revoke all on function public.job_alert_count() from public, anon;
grant execute on function public.job_alert_count() to authenticated;
