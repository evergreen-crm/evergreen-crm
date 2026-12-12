-- Funder billing and house expenses (CRM Gap Review B5 + B6, Dec 11 2026).
-- Billing: contracts (rate per day / per month / block / per hour) → monthly invoices built from nights in care →
--          sent → payments → money owed by funder (aging). Occupancy = nights in care / (beds × nights in month).
-- Expenses: staff submit house spending with a receipt photo → the PC (up to $250) or the PM / directors approve →
--          petty-cash balance, staff reimbursements and budget vs actual per house and month.
-- Finance: the administrator, CSO / CEO (level 6+) and the Payroll group.
-- Safe to run more than once.

create or replace function can_finance() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role() = 'admin' or coalesce(app_level(), 0) >= 6 or coalesce(app_group(), '') = 'payroll', false);
$$;
grant execute on function can_finance() to authenticated;

-- ---------- Contracts ----------
alter table contracts add column if not exists beds int check (beds is null or beds between 0 and 50);
alter table contracts add column if not exists payment_days int not null default 30 check (payment_days between 0 and 180);
alter table residents add column if not exists contract_id uuid references contracts on delete set null;
drop policy if exists "contracts finance" on contracts;
create policy "contracts finance" on contracts for all using (can_finance()) with check (can_finance());

-- ---------- Invoices ----------
create sequence if not exists billing_invoice_seq start 1001;
create table if not exists billing_invoices (
  id           uuid primary key default gen_random_uuid(),
  invoice_no   text not null unique default ('EVG-' || nextval('billing_invoice_seq')),
  funder_code  text references funders(code),
  contract_id  uuid references contracts on delete set null,
  home_id      uuid references homes on delete set null,
  period_start date not null,
  period_end   date not null,
  issued_on    date,
  due_on       date,
  status       text not null default 'Draft' check (status in ('Draft', 'Sent', 'Partly paid', 'Paid', 'Void')),
  total        numeric(12,2) not null default 0,
  paid         numeric(12,2) not null default 0,
  bill_to      text check (length(bill_to) <= 500),
  notes        text check (length(notes) <= 1000),
  created_by   uuid references profiles default auth.uid(),
  created_at   timestamptz not null default now(),
  check (period_end >= period_start)
);
create table if not exists billing_lines (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references billing_invoices on delete cascade,
  resident_id uuid references residents on delete set null,
  description text not null check (length(description) <= 300),
  quantity    numeric(10,2) not null default 0,
  unit        text not null default 'night',
  rate        numeric(10,2) not null default 0,
  amount      numeric(12,2) generated always as (round(quantity * rate, 2)) stored,
  sort        int not null default 0
);
create table if not exists billing_payments (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references billing_invoices on delete cascade,
  paid_on     date not null,
  amount      numeric(12,2) not null check (amount > 0),
  method      text,
  reference   text check (length(reference) <= 120),
  recorded_by uuid references profiles default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists billing_lines_inv on billing_lines (invoice_id);
create index if not exists billing_pay_inv on billing_payments (invoice_id);
alter table billing_invoices enable row level security;
alter table billing_lines enable row level security;
alter table billing_payments enable row level security;
drop policy if exists "invoices finance" on billing_invoices;
drop policy if exists "lines finance" on billing_lines;
drop policy if exists "payments finance" on billing_payments;
create policy "invoices finance" on billing_invoices for all using (can_finance()) with check (can_finance());
create policy "lines finance" on billing_lines for all using (can_finance()) with check (can_finance());
create policy "payments finance" on billing_payments for all using (can_finance()) with check (can_finance());
drop trigger if exists audit_billing_invoices on billing_invoices;
drop trigger if exists audit_billing_lines on billing_lines;
drop trigger if exists audit_billing_payments on billing_payments;
create trigger audit_billing_invoices after insert or update or delete on billing_invoices for each row execute function write_audit();
create trigger audit_billing_lines after insert or update or delete on billing_lines for each row execute function write_audit();
create trigger audit_billing_payments after insert or update or delete on billing_payments for each row execute function write_audit();

-- Lines can only change while the invoice is a draft.
create or replace function billing_lines_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from billing_invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if st is not null and st <> 'Draft' then raise exception 'This invoice was already sent. Void it and make a new one, or add a credit on the next invoice.'; end if;
  return coalesce(new, old);
end $$;
drop trigger if exists billing_lines_guard on billing_lines;
create trigger billing_lines_guard before insert or update or delete on billing_lines for each row execute function billing_lines_guard();

-- Keep the invoice total, paid amount and status up to date.
create or replace function billing_recalc() returns trigger
language plpgsql security definer set search_path = public as $$
declare iid uuid := coalesce(new.invoice_id, old.invoice_id); t numeric; p numeric; st text;
begin
  select coalesce(sum(amount), 0) into t from billing_lines where invoice_id = iid;
  select coalesce(sum(amount), 0) into p from billing_payments where invoice_id = iid;
  select status into st from billing_invoices where id = iid;
  update billing_invoices set total = t, paid = p,
    status = case when st in ('Draft', 'Void') then st when p >= t and t > 0 then 'Paid' when p > 0 then 'Partly paid' else 'Sent' end
   where id = iid;
  return null;
end $$;
drop trigger if exists billing_lines_recalc on billing_lines;
drop trigger if exists billing_payments_recalc on billing_payments;
create trigger billing_lines_recalc after insert or update or delete on billing_lines for each row execute function billing_recalc();
create trigger billing_payments_recalc after insert or update or delete on billing_payments for each row execute function billing_recalc();

-- ---------- Build a draft invoice from nights in care ----------
-- Nights: the admission day counts, the discharge day doesn't (same as the Days-in-care report).
-- rate_unit: 'per day' → nights × rate; 'per month (per person)' → 1 month, or nights × (rate ÷ days) for a part month;
-- 'per month (house block)' → one line for the house; 'per hour' → funded hours a week × weeks (check against actual).
create or replace function billing_make_invoice(p_contract uuid, p_from date, p_to date) returns uuid
language plpgsql security definer set search_path = public as $$
declare c contracts; f funders; iid uuid; r record; days int := p_to - p_from + 1; n int; i int := 0; nm text;
begin
  if not can_finance() then raise exception 'Only finance can make invoices.'; end if;
  if p_to < p_from or days > 62 then raise exception 'Choose a period of up to two months.'; end if;
  select * into c from contracts where id = p_contract;
  if c.id is null then raise exception 'Contract not found.'; end if;
  if c.rate is null or c.rate <= 0 then raise exception 'Set the contract rate first.'; end if;
  if exists (select 1 from billing_invoices b where b.contract_id = c.id and b.status <> 'Void' and b.period_start <= p_to and b.period_end >= p_from) then
    raise exception 'There is already an invoice for this contract in these dates. Open it, or void it first.';
  end if;
  select * into f from funders where code = c.funder_code;
  insert into billing_invoices (funder_code, contract_id, home_id, period_start, period_end, bill_to, created_by)
  values (c.funder_code, c.id, c.home_id, p_from, p_to,
          coalesce(f.name, c.funder_code) || coalesce(E'\nContract ' || c.contract_no, ''), auth.uid())
  returning id into iid;

  if c.rate_unit in ('per day', 'per month (per person)') then
    for r in
      select x.id, coalesce(x.preferred_name, x.first_name) || ' ' || left(coalesce(x.last_name, ''), 1) || '.' as nm, x.file_number,
             greatest(0, least(coalesce(x.discharge_date, p_to + 1), p_to + 1,
               case when c.rate_unit = 'per day' then (now() at time zone evg_tz())::date + 1 else p_to + 1 end) - greatest(x.admission_date, p_from)) as nights
        from residents x
       where (x.contract_id = c.id or (x.contract_id is null and x.home_id = c.home_id))
         and x.admission_date is not null and x.admission_date <= p_to and (x.discharge_date is null or x.discharge_date > p_from)
       order by x.last_name, x.first_name
    loop
      continue when r.nights = 0;
      i := i + 1;
      if c.rate_unit = 'per day' then
        insert into billing_lines (invoice_id, resident_id, description, quantity, unit, rate, sort)
        values (iid, r.id, r.nm || coalesce(' (file ' || r.file_number || ')', '') || ' — nights in care ' || to_char(p_from, 'Mon DD') || '–' || to_char(p_to, 'Mon DD, YYYY'),
                r.nights, 'night', c.rate, i);
      elsif r.nights = days then
        insert into billing_lines (invoice_id, resident_id, description, quantity, unit, rate, sort)
        values (iid, r.id, r.nm || coalesce(' (file ' || r.file_number || ')', '') || ' — ' || to_char(p_from, 'FMMonth YYYY'), 1, 'month', c.rate, i);
      else
        insert into billing_lines (invoice_id, resident_id, description, quantity, unit, rate, sort)
        values (iid, r.id, r.nm || coalesce(' (file ' || r.file_number || ')', '') || ' — part month: ' || r.nights || ' of ' || days || ' nights',
                r.nights, 'night', round(c.rate / days, 2), i);
      end if;
    end loop;
  elsif c.rate_unit = 'per month (house block)' then
    select name into nm from homes where id = c.home_id;
    insert into billing_lines (invoice_id, description, quantity, unit, rate, sort)
    values (iid, coalesce(c.service_type, 'Residential services') || ' — ' || coalesce(nm, '') || ', ' || to_char(p_from, 'FMMonth YYYY') || ' (block funding)', 1, 'month', c.rate, 1);
  elsif c.rate_unit = 'per hour' then
    insert into billing_lines (invoice_id, description, quantity, unit, rate, sort)
    values (iid, coalesce(c.service_type, 'Support hours') || ' — funded hours ' || to_char(p_from, 'Mon DD') || '–' || to_char(p_to, 'Mon DD, YYYY') || ' (check against hours delivered)',
            round(coalesce(c.funded_hours_week, 0) * days / 7.0, 2), 'hour', c.rate, 1);
  else
    raise exception 'Set how this contract pays (per day, per month, block or per hour).';
  end if;
  return iid;
end $$;
grant execute on function billing_make_invoice(uuid, date, date) to authenticated;

-- Mark sent: the issue date is today, and the due date follows the contract's payment terms.
create or replace function billing_send(p_invoice uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b billing_invoices; d int;
begin
  if not can_finance() then raise exception 'Only finance can send invoices.'; end if;
  select * into b from billing_invoices where id = p_invoice for update;
  if b.status <> 'Draft' then raise exception 'Only a draft can be sent.'; end if;
  if b.total <= 0 then raise exception 'The invoice is empty.'; end if;
  select coalesce(payment_days, 30) into d from contracts where id = b.contract_id;
  update billing_invoices set status = 'Sent', issued_on = (now() at time zone evg_tz())::date,
    due_on = (now() at time zone evg_tz())::date + coalesce(d, 30) where id = p_invoice;
end $$;
grant execute on function billing_send(uuid) to authenticated;

-- Occupancy: nights in care against beds (the house capacity, or the beds on its contracts).
create or replace function billing_occupancy(p_from date, p_to date)
returns table (home_id uuid, home_name text, beds int, nights int, possible int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (can_finance() or (coalesce(app_level(), 0) >= 3 and app_group() is null)) then raise exception 'Not allowed.'; end if;
  return query
  select h.id, h.name,
         coalesce(h.capacity, (select sum(k.beds)::int from contracts k where k.home_id = h.id and (k.end_date is null or k.end_date >= p_from))) as beds,
         coalesce((select sum(greatest(0, least(coalesce(x.discharge_date, p_to + 1), p_to + 1, (now() at time zone evg_tz())::date + 1) - greatest(x.admission_date, p_from)))::int
                     from residents x where x.home_id = h.id and x.admission_date is not null and x.admission_date <= p_to), 0) as nights,
         (coalesce(h.capacity, (select sum(k.beds)::int from contracts k where k.home_id = h.id and (k.end_date is null or k.end_date >= p_from)), 0)
           * (least(p_to, (now() at time zone evg_tz())::date) - p_from + 1))::int as possible
    from homes h order by h.name;
end $$;
grant execute on function billing_occupancy(date, date) to authenticated;

-- ---------- House expenses ----------
create table if not exists house_expenses (
  id            uuid primary key default gen_random_uuid(),
  home_id       uuid not null references homes,
  spent_on      date not null,
  amount        numeric(10,2) not null check (amount > 0 and amount < 100000),
  category      text not null check (category in ('Groceries', 'Household supplies', 'Youth activities and outings', 'Transportation and fuel',
                  'Repairs and maintenance', 'Medical and pharmacy', 'Clothing and personal (youth)', 'Office and phone', 'Other')),
  vendor        text check (length(vendor) <= 120),
  description   text check (length(description) <= 500),
  paid_with     text not null check (paid_with in ('House petty cash', 'Company card', 'Staff paid (reimburse me)')),
  resident_id   uuid references residents on delete set null,
  receipt_path  text,
  status        text not null default 'Submitted' check (status in ('Submitted', 'Approved', 'Rejected', 'Reimbursed')),
  submitted_by  uuid not null references profiles default auth.uid(),
  created_at    timestamptz not null default now(),
  decided_by    uuid references profiles,
  decided_at    timestamptz,
  decision_note text check (length(decision_note) <= 300),
  reimbursed_at timestamptz
);
create index if not exists house_expenses_home on house_expenses (home_id, spent_on desc);
create table if not exists house_budgets (
  home_id uuid not null references homes on delete cascade,
  month   date not null check (extract(day from month) = 1),
  amount  numeric(10,2) not null check (amount >= 0),
  set_by  uuid references profiles default auth.uid(),
  primary key (home_id, month)
);
create table if not exists petty_cash_topups (
  id       uuid primary key default gen_random_uuid(),
  home_id  uuid not null references homes on delete cascade,
  given_on date not null,
  amount   numeric(10,2) not null check (amount <> 0),
  note     text check (length(note) <= 200),
  given_by uuid references profiles default auth.uid(),
  created_at timestamptz not null default now()
);

-- Who can see a house's money: finance, directors, the PM of the house, the PC of the house.
create or replace function can_see_house_money(p_home uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(can_finance() or (coalesce(app_level(), 0) >= 4 and app_group() is null)
    or exists (select 1 from manager_homes m where m.profile_id = auth.uid() and m.home_id = p_home)
    or (coalesce(app_level(), 0) = 2 and app_group() is null and app_home() = p_home), false);
$$;
grant execute on function can_see_house_money(uuid) to authenticated;

-- Who can approve: finance and directors (any), the PM of the house (any), the PC of the house up to $250.
create or replace function can_approve_expense(p_home uuid, p_amount numeric) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(can_finance() or (coalesce(app_level(), 0) >= 4 and app_group() is null)
    or exists (select 1 from manager_homes m where m.profile_id = auth.uid() and m.home_id = p_home)
    or (coalesce(app_level(), 0) = 2 and app_group() is null and app_home() = p_home and p_amount <= 250), false);
$$;
grant execute on function can_approve_expense(uuid, numeric) to authenticated;

alter table house_expenses enable row level security;
alter table house_budgets enable row level security;
alter table petty_cash_topups enable row level security;
drop policy if exists "expenses see" on house_expenses;
drop policy if exists "expenses submit" on house_expenses;
create policy "expenses see" on house_expenses for select using (submitted_by = auth.uid() or can_see_house_money(home_id));
create policy "expenses submit" on house_expenses for insert to authenticated with check (
  submitted_by = auth.uid() and status = 'Submitted' and (home_id = app_home() or can_see_house_money(home_id)));
drop policy if exists "budgets see" on house_budgets;
drop policy if exists "budgets set" on house_budgets;
create policy "budgets see" on house_budgets for select using (can_see_house_money(home_id));
create policy "budgets set" on house_budgets for all using (can_finance()) with check (can_finance());
drop policy if exists "topups see" on petty_cash_topups;
drop policy if exists "topups add" on petty_cash_topups;
create policy "topups see" on petty_cash_topups for select using (can_see_house_money(home_id));
create policy "topups add" on petty_cash_topups for insert with check (can_finance() or (coalesce(app_level(), 0) >= 3 and app_group() is null and can_see_house_money(home_id)));
drop trigger if exists audit_house_expenses on house_expenses;
drop trigger if exists audit_house_budgets on house_budgets;
drop trigger if exists audit_petty_cash on petty_cash_topups;
create trigger audit_house_expenses after insert or update or delete on house_expenses for each row execute function write_audit();
create trigger audit_house_budgets after insert or update or delete on house_budgets for each row execute function write_audit();
create trigger audit_petty_cash after insert or update or delete on petty_cash_topups for each row execute function write_audit();

-- A new expense alerts the people who can approve it.
create or replace function house_expense_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid; nm text; hn text;
begin
  select full_name into nm from profiles where id = new.submitted_by;
  select name into hn from homes where id = new.home_id;
  for who in select l from house_leaders(new.home_id) l where l is distinct from new.submitted_by loop
    perform notify(who, '🧾 Expense to approve: $' || to_char(new.amount, 'FM999,990.00') || ' · ' || coalesce(hn, ''),
      coalesce(nm, 'Staff') || ' · ' || new.category || coalesce(' · ' || new.vendor, '') || ' · ' || new.paid_with,
      '/expenses?home=' || new.home_id, 'hexp:' || new.id || ':' || who);
  end loop;
  return null;
end $$;
drop trigger if exists house_expense_alert on house_expenses;
create trigger house_expense_alert after insert on house_expenses for each row execute function house_expense_alert();

-- Approve / reject / mark reimbursed.
create or replace function decide_expense(p_id uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare e house_expenses;
begin
  select * into e from house_expenses where id = p_id for update;
  if e.id is null then raise exception 'Expense not found.'; end if;
  if e.submitted_by = auth.uid() and not can_finance() then raise exception 'You can’t approve your own expense.'; end if;
  if p_decision in ('Approved', 'Rejected') then
    if e.status <> 'Submitted' then raise exception 'This expense was already decided.'; end if;
    if not can_approve_expense(e.home_id, e.amount) then
      raise exception 'You can’t approve this one. A Program Coordinator approves up to $250 for their house; the Program Manager or a director approves more.';
    end if;
    if p_decision = 'Rejected' and coalesce(trim(p_note), '') = '' then raise exception 'Give a reason for rejecting it.'; end if;
    update house_expenses set status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
    perform notify(e.submitted_by, case when p_decision = 'Approved' then '✅ Expense approved' else '❌ Expense not approved' end,
      '$' || to_char(e.amount, 'FM999,990.00') || ' · ' || e.category || coalesce(' — ' || nullif(trim(p_note), ''), ''), '/expenses', 'hexd:' || p_id);
  elsif p_decision = 'Reimbursed' then
    if not can_finance() then raise exception 'Only finance marks an expense as reimbursed.'; end if;
    if e.status <> 'Approved' or e.paid_with <> 'Staff paid (reimburse me)' then raise exception 'Only approved expenses the staff member paid for are reimbursed.'; end if;
    update house_expenses set status = 'Reimbursed', reimbursed_at = now() where id = p_id;
    perform notify(e.submitted_by, '💵 You were reimbursed', '$' || to_char(e.amount, 'FM999,990.00') || ' · ' || e.category, '/expenses', 'hexr:' || p_id);
  else
    raise exception 'Unknown decision.';
  end if;
end $$;
grant execute on function decide_expense(uuid, text, text) to authenticated;

-- Receipts: private storage. Staff upload into their house folder; the people who can see the house's money can read.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
drop policy if exists "receipts upload" on storage.objects;
drop policy if exists "receipts read" on storage.objects;
create policy "receipts upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'receipts' and ((storage.foldername(name))[1] = app_home()::text or can_see_house_money(((storage.foldername(name))[1])::uuid)));
create policy "receipts read" on storage.objects for select to authenticated using (
  bucket_id = 'receipts' and (owner = auth.uid() or can_see_house_money(((storage.foldername(name))[1])::uuid)));

select 'billing and expenses ready' as result;
