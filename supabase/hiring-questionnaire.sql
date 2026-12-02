-- Hiring questionnaires (Dec 2, 2026): each posting uses one position's questions; the hiring team scores
-- EX answers and interview answers 0–3 (lib/questionnaire.js). Safe to run again.
alter table public.job_postings add column if not exists questionnaire text check (questionnaire in ('cyw','pc','pm','director','hr','hs','relief'));
alter table public.job_applications add column if not exists hr_scores jsonb not null default '{}'::jsonb;

-- Job posting numbers from the date the posting is created (Dec 2, 2026): ECC-JOB-YYMMDD-NN,
-- NN = the posting's number that day. Existing numbers are kept so old links still work.
create or replace function public.job_posting_id()
returns trigger language plpgsql security definer set search_path = public as $$
declare d text; n int;
begin
  if new.job_id is null then
    d := to_char(now() at time zone evg_tz(), 'YYMMDD');
    perform pg_advisory_xact_lock(hashtext('job_posting_id' || d));
    select count(*) + 1 into n from job_postings where job_id like 'ECC-JOB-' || d || '-%';
    loop
      new.job_id := 'ECC-JOB-' || d || '-' || lpad(n::text, 2, '0');
      exit when not exists (select 1 from job_postings where job_id = new.job_id);
      n := n + 1;
    end loop;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Careers page region tabs (Dec 2, 2026).
alter table public.job_postings add column if not exists region text check (region in ('Metro Vancouver','Fraser Valley','Vancouver Island','Interior','Northern BC','Several regions'));
