-- Certificates from every source count (mock opening, Dec 3 2026). Hires from a pre-screen, an online application
-- and the staff import put certificates in trainings (title), while clearance (cleared_on) and expiry reminders
-- (cert_daily) only read certifications (cert_type), so new hires showed "No criminal record check on file" and got
-- no expiry reminders. cert_until now reads both. cert_kind also knows CPI / MANDT / de-escalation training.
-- Safe to run again.
create or replace function public.cert_kind(t text) returns text language sql immutable set search_path = public, extensions, pg_temp as $$
  select case
    when t ilike '%criminal%' then 'crc'
    when t ilike '%first aid%' then 'first_aid'
    when t ilike '%nvci%' or t ilike '%crisis intervention%' or t ilike '%cpi%' or t ilike '%mandt%' or t ilike '%de-escalation%' then 'nvci'
    when t ilike '%driver%' or t ilike '%abstract%' then 'driver'
    when t ilike '%medication%' then 'meds'
    when t ilike '%work permit%' or t ilike '%study permit%' or t ilike '%maintained status%' then 'work_permit'
    else 'other' end;
$$;

create or replace function public.cert_until(p_profile uuid, p_kind text) returns date
language sql stable security definer set search_path = public as $$
  select max(u) from (
    select case
        when c.expires_on is not null then c.expires_on
        when p_kind = 'crc' and c.issued_on is not null then (c.issued_on + interval '5 years')::date
        else 'infinity'::date end as u
      from certifications c where c.profile_id = p_profile and cert_kind(c.cert_type) = p_kind
    union all
    select case
        when t.expires_on is not null then t.expires_on
        when p_kind = 'crc' and t.completed_on is not null then (t.completed_on + interval '5 years')::date
        else 'infinity'::date end
      from trainings t where t.profile_id = p_profile and cert_kind(t.title) = p_kind
       and (t.expires_on is not null or p_kind = 'crc')   -- course records without an expiry are not certificates
  ) x;
$$;
