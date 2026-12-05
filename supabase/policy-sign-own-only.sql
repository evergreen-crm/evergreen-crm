-- Dec 5 2026: a person can sign only the policies assigned to them (program MCFD/CLBC/Both and, when the policy
-- lists roles, their role), and only policies that staff must sign. Same rule as policyFor() in lib/policyDue.js.
create or replace function policy_is_mine(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from policies pol, profiles me
     where pol.id = pid and me.id = auth.uid() and me.active and pol.active and pol.require_signature
       and program_applies(pol.applies_to, staff_program(me.id))
       and (coalesce(cardinality(pol.applies_roles), 0) = 0 or
            (case when me.role = 'staff' and me.staff_group in ('hr', 'payroll') then me.staff_group
                  when me.role = 'admin' then 'admin'
                  else (array['frontline','pc','pm','doo','ed','cso','ceo','admin'])[greatest(1, least(8,
                       coalesce(me.level, case me.role when 'manager' then 3 else 1 end)))] end) = any (pol.applies_roles))
  )
$$;
revoke execute on function policy_is_mine(uuid) from public;
grant execute on function policy_is_mine(uuid) to authenticated;

drop policy if exists "packs sign" on policy_acks;
create policy "packs sign" on policy_acks for insert with check (
  profile_id = auth.uid()
  and app_role() = any (array['admin'::user_role, 'manager'::user_role, 'staff'::user_role])
  and policy_version_id = (select current_version_id from policies where id = policy_acks.policy_id)
  and policy_is_mine(policy_id)
);
