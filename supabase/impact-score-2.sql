-- Impact Score improvements (Nov 29 2026, policy ECC-HR-PERF-2026-001 v1.1):
-- 1. impact_scores.items: how many records the automatic parts were based on; a care worker's month is only
--    put in a band with 10 or more items.
-- 2. Monthly rating duties for supervisors, and a quarterly check-in with each staff member.
alter table impact_scores add column if not exists items int not null default 0;

insert into public.duties (duty_code, title, stream, domain, applies_to, owner_role, trigger_kind, schedule, schedule_param,
                           remind_days, safety_critical, proof, source_doc, source_ref, needs_review, active) values
 ('IMPACT-01', 'Rate your house staff’s Impact Score for last month (care, teamwork, growth) and excuse any miss that was not their fault', 'BOTH', 4, 'home', 'program_coordinator', 'schedule', 'monthly', '5', 3, false, 'Ratings saved on Impact scores', 'ECC-HR-PERF-2026-001', 'Policy §3.3', false, true),
 ('IMPACT-02', 'Rate your Program Coordinators’ Impact Score for last month and review house scores', 'BOTH', 4, 'organization', 'program_manager', 'schedule', 'monthly', '5', 3, false, 'Ratings saved on Impact scores', 'ECC-HR-PERF-2026-001', 'Policy §3.3, §8', false, true),
 ('IMPACT-03', 'Rate the leadership team’s Impact Score for last month (Program Managers, HR, Payroll, Director of Operations)', 'BOTH', 4, 'organization', 'executive_director', 'schedule', 'monthly', '5', 3, false, 'Ratings saved on Impact scores', 'ECC-HR-PERF-2026-001', 'Policy §3.3', false, true),
 ('IMPACT-04', 'Quarterly Impact Score check-in with each staff member in your house: look at the trend together and agree one action', 'BOTH', 4, 'home', 'program_coordinator', 'schedule', 'quarterly', '0', 7, false, 'Check-in noted in supervision record', 'ECC-HR-PERF-2026-001', 'Policy §9', false, true)
on conflict (duty_code) do update set title = excluded.title, applies_to = excluded.applies_to, owner_role = excluded.owner_role,
  schedule = excluded.schedule, schedule_param = excluded.schedule_param, remind_days = excluded.remind_days, proof = excluded.proof,
  source_doc = excluded.source_doc, source_ref = excluded.source_ref, updated_at = now();

select public.duty_link_policies();
