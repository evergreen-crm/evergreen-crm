// Payroll export (plan B2): approved hours for a pay period, split the way B.C. Employment Standards pays them.
//   Regular · Overtime 1.5x · Overtime 2x · Stat worked (1.5x) · Stat worked over 12 h (2x)
//   BC paid sick · Unpaid sick · Vacation · Banked time
// Daily overtime: over 8 hours in a shift-day at 1.5x, over 12 at 2x (the whole shift counts on the day it started).
// Weekly overtime: regular hours over 40 in a Sunday-to-Saturday week at 1.5x (ESA "week").
// Stat holidays: hours worked on the day at 1.5x (2x over 12). "Stat pay eligible" = worked on 15 of the 30 days before.
// Only APPROVED time entries are paid; anything not approved is listed so Payroll can chase it.
import { addDaysISO, TZ } from '@/lib/options';

export const localDate = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ts));
const hoursOf = (e) => !e.clock_out ? 0 : Math.max(0, (new Date(e.clock_out) - new Date(e.clock_in)) / 3600000 - (e.break_minutes ?? 0) / 60);
const r2 = (n) => Math.round(n * 100) / 100;
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dow = (isoDate) => new Date(isoDate + 'T12:00:00Z').getUTCDay(); // 0 = Sunday

function nthWeekday(y, month, weekday, n) { // n-th weekday (0=Sun) of a month
  const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
  return iso(y, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}
function easter(y) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

// B.C. statutory holidays (Employment Standards Act).
export function bcStatHolidays(y) {
  const may25 = new Date(Date.UTC(y, 4, 25)).getUTCDay();
  return [
    [iso(y, 1, 1), "New Year's Day"],
    [nthWeekday(y, 2, 1, 3), 'Family Day'],
    [addDaysISO(easter(y), -2), 'Good Friday'],
    [iso(y, 5, 25 - (may25 === 1 ? 7 : (may25 + 6) % 7)), 'Victoria Day'],
    [iso(y, 7, 1), 'Canada Day'],
    [nthWeekday(y, 8, 1, 1), 'B.C. Day'],
    [nthWeekday(y, 9, 1, 1), 'Labour Day'],
    [iso(y, 9, 30), 'National Day for Truth and Reconciliation'],
    [nthWeekday(y, 10, 1, 2), 'Thanksgiving Day'],
    [iso(y, 11, 11), 'Remembrance Day'],
    [iso(y, 12, 25), 'Christmas Day'],
  ];
}
export function statsBetween(start, end) {
  const ys = [...new Set([start.slice(0, 4), end.slice(0, 4)])].map(Number);
  return ys.flatMap(bcStatHolidays).filter(([d]) => d >= start && d <= end).map(([date, name]) => ({ date, name }));
}

export const COLUMNS = [
  ['regular', 'Regular'], ['ot15', 'Overtime 1.5x'], ['ot2', 'Overtime 2x'], ['stat15', 'Stat worked 1.5x'], ['stat2', 'Stat worked 2x'],
  ['sick_paid', 'BC paid sick'], ['sick_unpaid', 'Unpaid sick'], ['vacation', 'Vacation'], ['banked', 'Banked time'],
];

// entries: approved time entries from (period.start - 31 days) to (period.end + 7 days), with profile_id, clock_in, clock_out, break_minutes
// absences: shift_absences in the period (pay_type, hours, shift_date, profile_id)
// timeOff: approved time_off_requests overlapping the period
// people: [{ id, full_name, employee_no, position, program, hours_per_week, employment_type }]
export function buildPayroll({ period, entries, absences = [], timeOff = [], people = [] }) {
  const stats = statsBetween(addDaysISO(period.start, -31), period.end);
  const statSet = new Map(stats.map((s) => [s.date, s.name]));
  const inPeriod = (d) => d >= period.start && d <= period.end;
  const rows = new Map();
  const row = (pid) => {
    if (!rows.has(pid)) rows.set(pid, { profile_id: pid, ...Object.fromEntries(COLUMNS.map(([k]) => [k, 0])), shifts: 0, notes: [] });
    return rows.get(pid);
  };

  // Hours per person per shift-day (and per house, for the house split and the printable timesheets).
  const byPerson = new Map();
  const houseHours = new Map();   // pid -> date -> Map(home_id -> hours)
  const detail = new Map();       // pid -> date -> [entries]
  for (const e of entries) {
    if (!e.clock_out) continue;
    const d = localDate(e.clock_in);
    const h = hoursOf(e);
    const m = byPerson.get(e.profile_id) ?? new Map();
    m.set(d, (m.get(d) ?? 0) + h);
    byPerson.set(e.profile_id, m);
    const hm = houseHours.get(e.profile_id) ?? new Map(); const dm = hm.get(d) ?? new Map();
    dm.set(e.home_id ?? null, (dm.get(e.home_id ?? null) ?? 0) + h); hm.set(d, dm); houseHours.set(e.profile_id, hm);
    if (inPeriod(d)) { const pd = detail.get(e.profile_id) ?? new Map(); pd.set(d, [...(pd.get(d) ?? []), { clock_in: e.clock_in, clock_out: e.clock_out, hours: r2(h), home_id: e.home_id ?? null, break_minutes: e.break_minutes ?? 0, approved_by: e.approved_by ?? null, ot_hours: Number(e.ot_hours ?? 0) }]); detail.set(e.profile_id, pd); }
  }
  const houseRows = new Map();
  const hrow = (pid, home) => {
    const k = `${pid}|${home ?? ''}`;
    if (!houseRows.has(k)) houseRows.set(k, { profile_id: pid, home_id: home ?? null, ...Object.fromEntries(COLUMNS.map(([c]) => [c, 0])), shifts: 0 });
    return houseRows.get(k);
  };
  const homeOf = (pid) => people.find((p) => p.id === pid)?.home_id ?? null;

  for (const [pid, days] of byPerson) {
    // Daily split first.
    const split = new Map();
    for (const [d, h] of days) {
      if (statSet.has(d)) split.set(d, { reg: 0, ot15: 0, ot2: Math.max(0, h - 12), stat15: Math.min(h, 12), h });
      else split.set(d, { reg: Math.min(h, 8), ot15: Math.max(0, Math.min(h, 12) - 8), ot2: Math.max(0, h - 12), stat15: 0, h });
    }
    // Weekly: regular hours past 40 in a Sunday-Saturday week become 1.5x, on the day the 40 is crossed.
    const sorted = [...split.keys()].sort();
    let weekKey = null, weekReg = 0;
    for (const d of sorted) {
      const wk = addDaysISO(d, -dow(d));
      if (wk !== weekKey) { weekKey = wk; weekReg = 0; }
      const s = split.get(d);
      const over = Math.max(0, weekReg + s.reg - 40);
      weekReg += s.reg;
      if (over > 0) { const move = Math.min(over, s.reg); s.reg -= move; s.ot15 += move; }
    }
    for (const d of sorted) {
      if (!inPeriod(d)) continue;
      const s = split.get(d); const r = row(pid);
      r.regular += s.reg; r.ot15 += s.ot15;
      if (statSet.has(d)) { r.stat15 += s.stat15; r.stat2 += s.ot2; } else r.ot2 += s.ot2;
      r.shifts += 1;
      // The same day split between houses, in proportion to the hours worked in each.
      for (const [home, hh] of houseHours.get(pid)?.get(d) ?? []) {
        const f = s.h ? hh / s.h : 0; const x = hrow(pid, home);
        x.regular += s.reg * f; x.ot15 += s.ot15 * f;
        if (statSet.has(d)) { x.stat15 += s.stat15 * f; x.stat2 += s.ot2 * f; } else x.ot2 += s.ot2 * f;
        x.shifts += 1;
      }
    }
  }

  const leaveDays = new Map(); // pid -> date -> [{ pay_type, hours, home_id }] (sick, vacation, banked days)
  for (const a of absences) {
    if (!inPeriod(a.shift_date) || !a.pay_type || !a.hours) continue;
    const r = row(a.profile_id);
    const key = { 'BC paid sick': 'sick_paid', 'Unpaid sick': 'sick_unpaid', Vacation: 'vacation', 'Banked time': 'banked' }[a.pay_type];
    if (key) {
      const home = a.home_id ?? homeOf(a.profile_id);
      r[key] += Number(a.hours); hrow(a.profile_id, home)[key] += Number(a.hours);
      const lm = leaveDays.get(a.profile_id) ?? new Map();
      lm.set(a.shift_date, [...(lm.get(a.shift_date) ?? []), { pay_type: a.pay_type, hours: r2(Number(a.hours)), home_id: home }]);
      leaveDays.set(a.profile_id, lm);
    }
  }

  const pInfo = new Map(people.map((p) => [p.id, p]));
  for (const t of timeOff) {
    if (t.kind !== 'Vacation') continue;
    const daily = Number(pInfo.get(t.profile_id)?.hours_per_week || 36) / 5;
    let n = 0;
    for (let d = t.start_date > period.start ? t.start_date : period.start; d <= (t.end_date < period.end ? t.end_date : period.end); d = addDaysISO(d, 1)) {
      if (dow(d) !== 0 && dow(d) !== 6) n += 1;
    }
    if (n) { hrow(t.profile_id, homeOf(t.profile_id)).vacation += n * daily; }
    if (n) { const r = row(t.profile_id); r.vacation += n * daily; r.notes.push(`Vacation ${n} weekday(s) at ${r2(daily)} h (from hours per week; check against the schedule)`); }
  }

  // Stat pay eligibility (ESA s.44): worked or earned wages on 15 of the 30 days before the holiday.
  const periodStats = stats.filter((s) => inPeriod(s.date));
  for (const s of periodStats) {
    for (const [pid, days] of byPerson) {
      let worked = 0;
      for (let i = 1; i <= 30; i++) if (days.has(addDaysISO(s.date, -i))) worked += 1;
      if (worked >= 15) row(pid).notes.push(`${s.name}: eligible for stat holiday pay (worked ${worked} of the 30 days before)`);
    }
  }

  const list = [...rows.values()].map((r) => {
    const p = pInfo.get(r.profile_id) ?? {};
    const out = { ...r, full_name: p.full_name ?? '—', employee_no: p.employee_no ?? '', position: p.position ?? '', program: p.program ?? '', employment_type: p.employment_type ?? '', home_id: p.home_id ?? null };
    for (const [k] of COLUMNS) out[k] = r2(out[k]);
    out.total = r2(COLUMNS.reduce((a, [k]) => a + out[k], 0));
    out.days = Object.fromEntries([...(detail.get(r.profile_id) ?? new Map())].sort());
    out.leave = Object.fromEntries(leaveDays.get(r.profile_id) ?? new Map());
    return out;
  }).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const byHouse = [...houseRows.values()].map((x) => {
    const base = list.find((r) => r.profile_id === x.profile_id) ?? {};
    const out = { ...x, full_name: base.full_name ?? '—', employee_no: base.employee_no ?? '', position: base.position ?? '', program: base.program ?? '', employment_type: base.employment_type ?? '', notes: base.notes ?? [] };
    for (const [k] of COLUMNS) out[k] = r2(out[k]);
    out.total = r2(COLUMNS.reduce((a, [k]) => a + out[k], 0));
    out.days = Object.fromEntries(Object.entries(base.days ?? {}).map(([d, es]) => [d, es.filter((e) => (e.home_id ?? null) === x.home_id)]).filter(([, es]) => es.length));
    out.leave = Object.fromEntries(Object.entries(base.leave ?? {}).map(([d, ls]) => [d, ls.filter((l) => (l.home_id ?? null) === x.home_id)]).filter(([, ls]) => ls.length));
    return out;
  }).filter((x) => x.total > 0).sort((a, b) => a.full_name.localeCompare(b.full_name));
  // Houses each person's hours fell in (most hours first), so the summary names the right house(s),
  // not just the person's main house.
  for (const r of list) {
    const hs = byHouse.filter((x) => x.profile_id === r.profile_id).sort((a, b) => b.total - a.total).map((x) => x.home_id);
    r.houses = hs.length ? hs : [r.home_id];
  }
  return { rows: list, byHouse, stats: periodStats };
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function payrollCsv({ period, rows, houseName = () => '' }) {
  const head = ['Employee no', 'Name', 'House', 'Position', 'Program', 'Employment type', 'Pay period start', 'Pay period end', 'Shifts',
    ...COLUMNS.map(([, l]) => `${l} hours`), 'Total hours', 'Hourly rate', 'Estimated pay (CAD)', 'Mileage km', 'Mileage allowance (CAD)', 'Approved by', 'Notes'];
  const lines = rows.map((r) => [r.employee_no, r.full_name, (r.houses ?? [r.home_id]).map((h) => houseName(h)).join('; '), r.position, r.program, r.employment_type, period.start, period.end, r.shifts,
    ...COLUMNS.map(([k]) => r[k].toFixed(2)), r.total.toFixed(2), r.rate != null ? r.rate.toFixed(2) : '', r.cost != null ? r.cost.toFixed(2) : '', r.mileage_km ? r.mileage_km.toFixed(1) : '', r.mileage ? r.mileage.toFixed(2) : '', (r.approvers ?? []).join('; '), (r.notes ?? []).join('; ')]);
  return [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// Earnings codes for batch imports (one line per person, house and pay type). Change a code here if the payroll
// provider uses its own (e.g. Powerpay earning numbers, ADP "Hours 3 code", Wagepoint/Payworks pay item names).
export const EARNING_CODES = {
  regular: 'REG', ot15: 'OT15', ot2: 'OT20', stat15: 'STAT15', stat2: 'STAT20',
  sick_paid: 'SICKPD', sick_unpaid: 'SICKUP', vacation: 'VAC', banked: 'BANK',
};
// The "batch" layout most payroll systems import (Dayforce Powerpay custom import, ADP pay data batch,
// Wagepoint, Payworks, QuickBooks Payroll): Employee number + earnings code + hours, one line each.
export function payrollBatchCsv({ period, rows, houseName = () => '', houseCode = () => '' }) {
  const head = ['Employee Number', 'Employee Name', 'Pay Period Start', 'Pay Period End', 'Earnings Code', 'Earnings Description', 'Hours', 'Department Code', 'Department (House)'];
  const lines = [];
  for (const r of rows) for (const [k, label] of COLUMNS) {
    if (!r[k]) continue;
    lines.push([r.employee_no, r.full_name, period.start, period.end, EARNING_CODES[k], label, r[k].toFixed(2), houseCode(r.home_id), houseName(r.home_id)]);
  }
  return [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
