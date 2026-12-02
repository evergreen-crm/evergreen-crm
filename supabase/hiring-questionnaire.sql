-- Hiring questionnaires (Dec 2, 2026): each posting uses one position's questions; the hiring team scores
-- EX answers and interview answers 0–3 (lib/questionnaire.js). Safe to run again.
alter table public.job_postings add column if not exists questionnaire text check (questionnaire in ('cyw','pc','pm','director','hr','hs','relief'));
alter table public.job_applications add column if not exists hr_scores jsonb not null default '{}'::jsonb;
