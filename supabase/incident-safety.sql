-- 🚨 Incident safety rules (mock opening finding 16, Dec 3 2026). Safe to run again.
--  * Serious incident types are ALWAYS critical, whatever kind was picked: missing / unauthorized absence,
--    abuse or neglect, serious injury or illness, death, police contact, arrest, attempted suicide, self-harm,
--    weapon use, poisoning, choking, physical intervention and restricted practice.
--    Missing, abuse, death, attempted suicide and serious injury are also urgent (phone the funder now).
--  * Leaders and whoever is on call get an immediate urgent alert when one is saved (restraint keeps its own alert).
--  * Only a Program Coordinator, Program Manager or above can close an incident, and must write review notes.
--  * A critical incident can't be closed until the funder was phoned, the written report was sent
--    and the internal review is done.

alter table incidents add column if not exists close_review text;
alter table incidents add column if not exists closed_at    timestamptz;
alter table incidents add column if not exists closed_by    uuid references profiles;

create or replace function incident_always_critical(p_type text) returns boolean language sql immutable as $$
  select coalesce(p_type, '') ~ '^(Unauthorized absence|Abuse or neglect|Serious injury|Death|Police contact|Arrest|Attempted suicide|Self-harm|Weapon use|Poisoning|Choking|Physical intervention|Restricted practice)';
$$;

create or replace function incident_always_urgent(p_type text) returns boolean language sql immutable as $$
  select coalesce(p_type, '') ~ '^(Unauthorized absence|Abuse or neglect|Serious injury|Death|Attempted suicide)';
$$;

-- What's still missing before a critical incident can be closed (plain words). Empty = ready.
create or replace function incident_close_missing(i incidents) returns text[] language sql stable as $$
  select array_remove(array[
    case when i.is_critical and i.verbal_report_at is null then 'phone the social worker / CLBC and mark it called' end,
    case when i.is_critical and i.written_report_sent_on is null and i.form_sent_at is null then 'send the written report and mark it sent' end,
    case when i.is_critical and i.internal_review_on is null then 'internal review' end
  ], null);
$$;

-- Named "incidents_aa_…" so it runs before the form countdown and restraint triggers (they read is_critical).
create or replace function incident_safety_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare missing text[]; who text; nm text; hname text; pid uuid;
begin
  if incident_always_critical(new.incident_type) then
    new.incident_class := 'Critical';
    new.is_critical := true;
  end if;
  if incident_always_urgent(new.incident_type) then new.is_urgent := true; end if;
  if new.incident_class = 'Critical' then new.is_critical := true; end if;

  if tg_op = 'UPDATE' and new.status = 'Closed' and old.status is distinct from 'Closed' then
    if coalesce(app_level(), 0) < 2 and auth.uid() is not null then
      raise exception 'Only a Program Coordinator or Manager can close an incident, after reviewing it.';
    end if;
    if nullif(trim(coalesce(new.close_review, '')), '') is null and auth.uid() is not null then
      raise exception 'Finish the review before closing: write the review notes (what was done and any plan changes).';
    end if;
    missing := incident_close_missing(new);
    if array_length(missing, 1) > 0 then
      raise exception 'Finish these before closing: %.', array_to_string(missing, ', ');
    end if;
    new.closed_at := now();
    new.closed_by := auth.uid();
  end if;
  if tg_op = 'UPDATE' and new.status = 'Open' and old.status = 'Closed' then
    new.closed_at := null; new.closed_by := null;
  end if;

  -- Immediate alert for serious incidents (restraint already alerts in restraint_rules()).
  if tg_op = 'INSERT' and new.is_critical and not incident_is_restraint(new) then
    select full_name into who from profiles where id = coalesce(new.reported_by, auth.uid());
    select concat_ws(' ', coalesce(preferred_name, first_name), nullif(left(coalesce(last_name, ''), 1), '') || '.') into nm from residents where id = new.resident_id;
    select name into hname from homes where id = new.home_id;
    for pid in select x from house_leaders(new.home_id) x loop
      perform notify(pid, '⚠️ Safety: ' || coalesce(new.incident_type, 'critical incident') || ' – ' || coalesce(nm, 'a resident'),
        coalesce(hname || '. ', '') || 'Reported by ' || coalesce(who, 'staff') || '. Call the house now'
          || case when new.is_urgent then ', and make sure the social worker / CLBC is phoned right away' else '' end
          || '. The written report is due within 24 hours.',
        '/residents/' || new.resident_id || '?tab=incidents', 'incsafe:' || coalesce(new.id::text, gen_random_uuid()::text) || ':' || pid);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists incidents_aa_safety on incidents;
create trigger incidents_aa_safety before insert or update on incidents for each row execute function incident_safety_rules();

-- Incidents already open with a serious type but a lower class: correct them (no alerts are sent for these).
-- They get no countdown (that would send "overdue" alerts at once); the countdown is for new incidents.
drop table if exists _inc_fix;
create temp table _inc_fix as
  select id from incidents
   where status = 'Open' and incident_always_critical(incident_type) and (incident_class is distinct from 'Critical' or not is_critical);
update incidents set incident_class = 'Critical', is_critical = true where id in (select id from _inc_fix);
update incidents set form_due_at = null where id in (select id from _inc_fix) and form_sent_at is null;

drop table if exists _inc_fix;

select 'incident safety rules ready' as result;
