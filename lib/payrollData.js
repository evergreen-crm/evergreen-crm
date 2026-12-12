// Loads everything the payroll export needs for one pay period (plan B2). Database rules decide what's visible.
import { addDaysISO, payPeriod } from '@/lib/options';
import { buildPayroll, localDate } from '@/lib/payroll';
import { levelOf } from '@/lib/levels';

export const canExportPayroll = (p) => p?.role === 'admin' || p?.staff_group === 'payroll' || (levelOf(p) >= 6 && !p?.staff_group);

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);

// The report range from the address: ?from=&to= (any dates, up to about a year) or ?p= (the pay period with that day).
export function readRange(sp, today) {
  let from = ISO.test(sp?.from ?? '') ? sp.from : null;
  let to = ISO.test(sp?.to ?? '') ? sp.to : null;
  if (from && to) {
    if (to < from) [from, to] = [to, from];
    if (daysBetween(from, to) > 370) to = addDaysISO(from, 370);
    return { start: from, end: to, custom: true };
  }
  return { ...payPeriod(ISO.test(sp?.p ?? '') ? sp.p : addDaysISO(today, -14)), custom: false };
}
// Address part that keeps the range and filters, for links and downloads.
export function rangeQuery(period, f = {}) {
  const q = new URLSearchParams(period.custom ? { from: period.start, to: period.end } : { p: period.start });
  for (const k of ['house', 'person', 'role']) if (f[k]) q.set(k, f[k]);
  return q.toString();
}

// Role groups for the budget view (from the position in the HR file).
export const ROLE_GROUPS = [
  { key: 'frontline', name: 'Child & Youth Care Workers / frontline', test: (p) => /youth|support worker|team leader|relief|casual|cyw|csw/i.test(p) },
  { key: 'pc', name: 'Program Coordinators', test: (p) => /coordinator/i.test(p) },
  { key: 'pm', name: 'Program Managers', test: (p) => /program manager/i.test(p) },
  { key: 'other', name: 'Office, directors and others', test: () => true },
];
// No position in the HR file: use the access level (2 = Program Coordinator, 3 = Program Manager, 1 = frontline).
export const roleGroup = (position, prof) => {
  if (!position && prof && !prof.staff_group && prof.role !== 'admin') {
    const lv = Number(prof.level ?? 0);
    if (lv === 3) return 'pm'; if (lv === 2) return 'pc'; if (lv === 1) return 'frontline';
  }
  return (ROLE_GROUPS.find((g) => g.test(position ?? '')) ?? ROLE_GROUPS[3]).key;
};

// Rows for the chosen filters: one house (per person and house), one person, one role group.
const ROLE_ORDER = { pm: 0, pc: 1, frontline: 2, other: 3 };
export function selectRows(data, { house = '', person = '', role = '' } = {}, { team = true } = {}) {
  let rows = house ? data.byHouse.filter((r) => (r.home_id ?? '') === (house === 'none' ? '' : house)) : data.rows;
  // A house: everyone on the house team (main house, or Program Manager for the house) gets a row, even with 0 hours.
  if (house && house !== 'none' && team && data.teamOf) {
    const have = new Set(rows.map((r) => r.profile_id));
    const extra = data.teamOf(house).filter((p) => !have.has(p.profile_id)).map((p) => ({
      ...Object.fromEntries(ZERO_KEYS.map((k) => [k, 0])), shifts: 0, total: 0, cost: 0, days: {}, leave: {}, approvers: [],
      ...p, home_id: house, notes: ['No approved hours at this house in these dates'], zero: true,
    }));
    rows = [...rows, ...extra].sort((a, b) => (ROLE_ORDER[a.role_group] - ROLE_ORDER[b.role_group]) || (a.full_name ?? '').localeCompare(b.full_name ?? ''));
  }
  if (person) rows = rows.filter((r) => r.profile_id === person);
  if (role) rows = rows.filter((r) => roleGroup(r.position) === role);
  return rows;
}

// Estimated pay cost (budget): hours x the person's rate. Overtime 1.5x / 2x, stat worked 1.5x / 2x,
// paid sick, vacation and banked at the regular rate; unpaid sick is 0. Before vacation pay, CPP/EI, benefits.
const ZERO_KEYS = ['regular', 'ot15', 'ot2', 'stat15', 'stat2', 'sick_paid', 'sick_unpaid', 'vacation', 'banked'];
const MULT = { regular: 1, ot15: 1.5, ot2: 2, stat15: 1.5, stat2: 2, sick_paid: 1, sick_unpaid: 0, vacation: 1, banked: 1 };
export function costOf(row, rate) {
  if (!rate) return null;
  return Math.round(Object.entries(MULT).reduce((a, [k, m]) => a + (row[k] ?? 0) * m * rate, 0) * 100) / 100;
}

export async function loadPayroll(supabase, anyDay) {
  const period = typeof anyDay === 'object' && anyDay?.start ? { start: anyDay.start, end: anyDay.end, custom: !!anyDay.custom } : payPeriod(anyDay);
  const from = addDaysISO(period.start, -32), to = addDaysISO(period.end, 2);
  const [{ data: entries }, { data: absences }, { data: timeOff }, { data: profiles }, { data: homes }, { data: details }, { data: exports }] = await Promise.all([
    supabase.from('time_entries').select('id, profile_id, clock_in, clock_out, break_minutes, approved_at, approved_by, ot_hours, ot_reason, ot_by, home_id')
      .gte('clock_in', from).lte('clock_in', to).limit(20000),
    supabase.from('shift_absences').select('profile_id, home_id, shift_date, pay_type, hours, kind, status')
      .gte('shift_date', period.start).lte('shift_date', period.end),
    supabase.from('time_off_requests').select('profile_id, start_date, end_date, kind, status')
      .eq('status', 'Approved').lte('start_date', period.end).gte('end_date', period.start),
    supabase.from('profiles').select('id, full_name, home_id, active, level, role, staff_group'),
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('staff_details').select('profile_id, employee_no, position, program, hours_per_week, employment_type'),
    supabase.from('payroll_exports').select('exported_at, people, total_hours, not_approved, by:exported_by(full_name)')
      .eq('period_start', period.start).eq('period_end', period.end).order('exported_at', { ascending: false }),
  ]);
  const det = new Map((details ?? []).map((d) => [d.profile_id, d]));
  const people = (profiles ?? []).map((p) => ({ id: p.id, full_name: p.full_name, ...(det.get(p.id) ?? {}) }));
  const all = entries ?? [];
  const inPeriod = (e) => { const d = localDate(e.clock_in); return d >= period.start && d <= period.end; };
  const approved = all.filter((e) => e.clock_out && e.approved_at);
  const notApproved = all.filter((e) => inPeriod(e) && !e.approved_at);
  const profById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const { data: mgrHomes } = await supabase.from('manager_homes').select('profile_id, home_id');
  // Pay rates: the person's accepted offer letter first, then the pay plan for their position (wage grid, step 1).
  const [{ data: offers }, { data: plans }, { data: grid }] = await Promise.all([
    supabase.from('offer_letters').select('profile_id, wage, wage_unit, accepted_at').not('accepted_at', 'is', null).order('accepted_at', { ascending: false }),
    supabase.from('pay_plans').select('position, program, pay_type, grid_level, hourly_rate, annual_salary'),
    supabase.from('wage_grid').select('effective_date, grid_level, step, hourly_rate').lte('effective_date', period.end).order('effective_date', { ascending: false }),
  ]);
  const perHour = (wage, unit) => (!wage ? null : /year|annual|salary/i.test(unit ?? '') ? Number(wage) / 2080 : Number(wage));
  const rateFor = (pid) => {
    const o = (offers ?? []).find((x) => x.profile_id === pid && x.wage);
    if (o) return { rate: perHour(o.wage, o.wage_unit), source: 'offer letter' };
    const d = det.get(pid) ?? {};
    const pl = (plans ?? []).find((x) => x.position === d.position && (x.program === d.program || x.program === 'All'));
    if (pl?.hourly_rate) return { rate: Number(pl.hourly_rate), source: 'pay plan' };
    if (pl?.annual_salary) return { rate: Number(pl.annual_salary) / 2080, source: 'pay plan (salary ÷ 2080 h)' };
    if (pl?.grid_level) {
      const g = (grid ?? []).filter((x) => x.grid_level === pl.grid_level);
      const eff = g[0]?.effective_date; const step1 = g.filter((x) => x.effective_date === eff).sort((a, b) => a.step - b.step)[0];
      if (step1) return { rate: Number(step1.hourly_rate), source: `wage grid level ${pl.grid_level}, step 1` };
    }
    return null;
  };
  const { rows, byHouse, stats } = buildPayroll({ period, entries: approved, absences: absences ?? [], timeOff: timeOff ?? [], people });
  const name = new Map(people.map((p) => [p.id, p.full_name]));
  // Who approved each person's hours (the signed-in approver), for the timesheets and the summary file.
  const approversOf = (r) => [...new Set(Object.values(r.days ?? {}).flat().map((e) => e.approved_by).filter(Boolean))].map((id) => name.get(id) ?? '—');
  for (const r of [...rows, ...byHouse]) {
    r.approvers = approversOf(r);
    const rt = rateFor(r.profile_id); r.rate = rt?.rate ? Math.round(rt.rate * 100) / 100 : null; r.rate_source = rt?.source ?? null;
    r.cost = costOf(r, r.rate); r.role_group = roleGroup(r.position, profById.get(r.profile_id));
  }
  // The house team: active staff whose main house it is, plus Program Managers assigned to the house.
  const activeP = (profiles ?? []).filter((p) => p.active && p.role !== 'family' && p.role !== 'admin');
  const teamOf = (house) => activeP.filter((p) => p.home_id === house || (mgrHomes ?? []).some((m) => m.home_id === house && m.profile_id === p.id))
    .map((p) => { const d = det.get(p.id) ?? {}; const rt = rateFor(p.id);
      return { profile_id: p.id, full_name: p.full_name, employee_no: d.employee_no ?? '', position: d.position ?? '', program: d.program ?? '', employment_type: d.employment_type ?? '', hours_per_week: d.hours_per_week ?? null, rate: rt?.rate ? Math.round(rt.rate * 100) / 100 : null, rate_source: rt?.source ?? null, role_group: roleGroup(d.position, p) }; });
  // Active staff with no approved hours in the range (so a house budget doesn't miss anyone, e.g. salaried staff).
  const withHours = new Set(rows.map((r) => r.profile_id));
  const noHours = (profiles ?? []).filter((p) => p.active && !withHours.has(p.id) && p.role !== 'family' && p.role !== 'admin')
    .map((p) => ({ profile_id: p.id, full_name: p.full_name, home_id: p.home_id, ...(det.get(p.id) ?? {}), role_group: roleGroup(det.get(p.id)?.position, p) }));
  // Overtime approved this period (by a Program Manager, with a reason) and coordinator / manager swaps.
  const otApproved = approved.filter((e) => inPeriod(e) && Number(e.ot_hours) > 0)
    .map((e) => ({ ...e, full_name: name.get(e.profile_id) ?? '—', ot_by_name: name.get(e.ot_by) ?? '—' }));
  const { data: swapRows } = await supabase.from('leader_swaps').select('profile_id, shift_date, shift_label, shift_hours, office_date, home_id, status')
    .eq('status', 'Planned').gte('shift_date', period.start).lte('shift_date', period.end);
  const swaps = (swapRows ?? []).map((w) => ({ ...w, full_name: name.get(w.profile_id) ?? '—' }));
  // Approved own-car mileage with a trip date in the range (supabase/vehicles.sql) — a non-taxable allowance paid with pay.
  const { data: tripRows } = await supabase.from('trips').select('driver_id, home_id, km, amount, claim_status')
    .is('vehicle_id', null).in('claim_status', ['Approved', 'Paid']).gte('trip_date', period.start).lte('trip_date', period.end);
  const mileageMap = new Map();
  for (const t of tripRows ?? []) {
    const m = mileageMap.get(t.driver_id) ?? { profile_id: t.driver_id, full_name: name.get(t.driver_id) ?? '—', km: 0, amount: 0, unpaid: 0, trips: 0, homes: new Set() };
    m.km += Number(t.km); m.amount += Number(t.amount); m.trips += 1; m.homes.add(t.home_id);
    if (t.claim_status === 'Approved') m.unpaid += Number(t.amount);
    mileageMap.set(t.driver_id, m);
  }
  const mileage = [...mileageMap.values()].map((m) => ({ ...m, km: Math.round(m.km * 10) / 10, amount: Math.round(m.amount * 100) / 100, homes: [...m.homes] }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  for (const r of rows) { const m = mileageMap.get(r.profile_id); r.mileage = m ? Math.round(m.amount * 100) / 100 : 0; r.mileage_km = m ? Math.round(m.km * 10) / 10 : 0; }
  const lastExport = exports?.[0] ?? null;
  const changedSince = lastExport ? approved.filter((e) => inPeriod(e) && e.approved_at > lastExport.exported_at).length : 0;
  const houseList = homes ?? [];
  const houseName = (id) => houseList.find((h) => h.id === id)?.name ?? (id ? 'Other house' : 'No house');
  // Short code per house for payroll "department" fields, e.g. CEDAR-HOUSE.
  const houseCode = (id) => (houseList.find((h) => h.id === id)?.name ?? 'NONE').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
  return {
    period, rows, byHouse, stats, otApproved, swaps, mileage, noHours, teamOf, people: people.filter((p) => (profiles ?? []).find((x) => x.id === p.id)?.active), approverName: (id) => name.get(id) ?? '—', homes: houseList, houseName, houseCode, exports: exports ?? [], lastExport, changedSince,
    notApproved: notApproved.map((e) => ({ ...e, full_name: name.get(e.profile_id) ?? '—', open: !e.clock_out })),
  };
}
