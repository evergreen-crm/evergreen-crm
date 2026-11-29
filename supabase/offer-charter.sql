-- Offer letters carry the role charter for the position as Schedule 3 (Roles plan C4, Nov 29 2026).
-- Set when the offer is made: {code, title, version, policy_id}. Offers made before this have none and do not change.
alter table offer_letters add column if not exists charter jsonb;
select 'offer_letters.charter ready' as result;

-- Every new offer gets its role charter, whichever way it is made (HR's form or the automatic offer at hire).
create or replace function offer_set_charter() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; c text; pol record; v text;
begin
  if new.charter is not null then return new; end if;
  select position_key into k from pay_rates where position = new.position limit 1;
  c := case k when 'cyw' then 'ECC-ROLE-2026-001' when 'csw' then 'ECC-ROLE-2026-002' when 'team_leader' then 'ECC-ROLE-2026-003'
    when 'pc' then 'ECC-ROLE-2026-004' when 'pm' then 'ECC-ROLE-2026-005' when 'clinical_lead' then 'ECC-ROLE-2026-006'
    when 'hr' then 'ECC-ROLE-2026-007' when 'payroll' then 'ECC-ROLE-2026-008' when 'doo' then 'ECC-ROLE-2026-009'
    when 'ed' then 'ECC-ROLE-2026-010' when 'cso' then 'ECC-ROLE-2026-011' when 'ceo' then 'ECC-ROLE-2026-012' end;
  if c is null then return new; end if;
  select id, title, current_version_id into pol from policies where code = c and active limit 1;
  if pol.id is null then return new; end if;
  select version_label into v from policy_versions where id = pol.current_version_id;
  new.charter := jsonb_build_object('code', c, 'title', pol.title, 'version', v, 'policy_id', pol.id);
  return new;
end $$;
drop trigger if exists offer_set_charter on offer_letters;
create trigger offer_set_charter before insert on offer_letters for each row execute function offer_set_charter();
