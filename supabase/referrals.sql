-- Referrals and bed board (CRM Gap Review C8, Dec 11 2026). Builds on the Intake portal (intake_cases).
--   Stages: Open (new) → Reviewing → Waitlist → Accepted (bed held) → Closed (admitted or finished);
--           Declined / Withdrawn. Declined, Waitlist and Withdrawn need a reason; every decision records who and when.
--   Accepting a referral for a house tells the house leaders a bed is held.
-- Safe to run more than once.

alter table intake_cases add column if not exists referred_by      text check (length(referred_by) <= 120);
alter table intake_cases add column if not exists referrer_contact text check (length(referrer_contact) <= 200);
alter table intake_cases add column if not exists age              int check (age is null or age between 0 and 110);
alter table intake_cases add column if not exists gender           text check (length(gender) <= 40);
alter table intake_cases add column if not exists needs            text check (length(needs) <= 2000);
alter table intake_cases add column if not exists risks            text check (length(risks) <= 2000);
alter table intake_cases add column if not exists requested_start  date;
alter table intake_cases add column if not exists planned_admission date;
alter table intake_cases add column if not exists priority         text not null default 'Normal';
alter table intake_cases add column if not exists decision_reason  text check (length(decision_reason) <= 1000);
alter table intake_cases add column if not exists decided_by       uuid references profiles;
alter table intake_cases add column if not exists decided_at       timestamptz;

alter table intake_cases drop constraint if exists intake_cases_status_check;
alter table intake_cases add constraint intake_cases_status_check
  check (status in ('Open', 'Reviewing', 'Waitlist', 'Accepted', 'Declined', 'Withdrawn', 'Closed'));
alter table intake_cases drop constraint if exists intake_cases_priority_check;
alter table intake_cases add constraint intake_cases_priority_check check (priority in ('Urgent', 'High', 'Normal'));

create or replace function intake_decision() returns trigger
language plpgsql security definer set search_path = public as $$
declare l uuid; hn text;
begin
  if new.status is distinct from old.status then
    if new.status in ('Declined', 'Waitlist', 'Withdrawn') and coalesce(trim(new.decision_reason), '') = '' then
      raise exception 'Write the reason for "%" (it is kept on the referral record).', new.status;
    end if;
    if new.status in ('Accepted', 'Declined', 'Waitlist', 'Withdrawn') then
      new.decided_by := auth.uid(); new.decided_at := now();
    end if;
    if new.status = 'Accepted' and new.home_id is not null then
      select name into hn from homes where id = new.home_id;
      for l in select x from house_leaders(new.home_id) x where x is distinct from auth.uid() loop
        perform notify(l, '🛏 Bed held at ' || coalesce(hn, 'your house'),
          'Referral accepted: ' || split_part(new.person_name, ' ', 1) || ' (' || new.stream || ')'
          || coalesce(' · planned admission ' || to_char(new.planned_admission, 'Mon DD'), '') || '. Get the room and the welcome ready.',
          '/intake/' || new.id, 'ibed:' || new.id || ':' || l);
      end loop;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists intake_decision on intake_cases;
create trigger intake_decision before update on intake_cases for each row execute function intake_decision();

select 'referrals ready' as result;
