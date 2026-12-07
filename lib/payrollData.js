// Loads everything the payroll export needs for one pay period (plan B2). Database rules decide what's visible.
import { addDaysISO, payPeriod } from '@/lib/options';
import { buildPayroll, localDate } from '@/lib/payroll';
import { levelOf } from '@/lib/levels';

export const canExportPayroll = (p) => p?.role === 'admin' || p?.staff_group === 'payroll' || (levelOf(p) >= 6 && !p?.staff_group);

export async function loadPayroll(supabase, anyDay) {
  const period = payPeriod(anyDay);
  const from = addDaysISO(period.start, -32), to = addDaysISO(period.end, 2);
  const [{ data: entries }, { data: absences }, { data: timeOff }, { data: profiles }, { data: homes }, { data: details }, { data: exports }] = await Promise.all([
    supabase.from('time_entries').select('id, profile_id, clock_in, clock_out, break_minutes, approved_at, approved_by, ot_hours, ot_reason, ot_by, home_id')
      .gte('clock_in', from).lte('clock_in', to).limit(20000),
    supabase.from('shift_absences').select('profile_id, home_id, shift_date, pay_type, hours, kind, status')
      .gte('shift_date', period.start).lte('shift_date', period.end),
    supabase.from('time_off_requests').select('profile_id, start_date, end_date, kind, status')
      .eq('status', 'Approved').lte('start_date', period.end).gte('end_date', period.start),
    supabase.from('profiles').select('id, full_name, home_id'),
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('staff_details').select('profile_id, employee_no, position, program, hours_per_week, employment_type'),
    supabase.from('payroll_exports').select('exported_at, people, total_hours, not_approved, by:exported_by(full_name)')
      .eq('period_start', period.start).order('exported_at', { ascending: false }),
  ]);
  const det = new Map((details ?? []).map((d) => [d.profile_id, d]));
  const people = (profiles ?? []).map((p) => ({ id: p.id, full_name: p.full_name, ...(det.get(p.id) ?? {}) }));
  const all = entries ?? [];
  const inPeriod = (e) => { const d = localDate(e.clock_in); return d >= period.start && d <= period.end; };
  const approved = all.filter((e) => e.clock_out && e.approved_at);
  const notApproved = all.filter((e) => inPeriod(e) && !e.approved_at);
  const { rows, byHouse, stats } = buildPayroll({ period, entries: approved, absences: absences ?? [], timeOff: timeOff ?? [], people });
  const name = new Map(people.map((p) => [p.id, p.full_name]));
  // Who approved each person's hours (the signed-in approver), for the timesheets and the summary file.
  const approversOf = (r) => [...new Set(Object.values(r.days ?? {}).flat().map((e) => e.approved_by).filter(Boolean))].map((id) => name.get(id) ?? '—');
  for (const r of rows) r.approvers = approversOf(r);
  for (const r of byHouse) r.approvers = approversOf(r);
  // Overtime approved this period (by a Program Manager, with a reason) and coordinator / manager swaps.
  const otApproved = approved.filter((e) => inPeriod(e) && Number(e.ot_hours) > 0)
    .map((e) => ({ ...e, full_name: name.get(e.profile_id) ?? '—', ot_by_name: name.get(e.ot_by) ?? '—' }));
  const { data: swapRows } = await supabase.from('leader_swaps').select('profile_id, shift_date, shift_label, shift_hours, office_date, home_id, status')
    .eq('status', 'Planned').gte('shift_date', period.start).lte('shift_date', period.end);
  const swaps = (swapRows ?? []).map((w) => ({ ...w, full_name: name.get(w.profile_id) ?? '—' }));
  const lastExport = exports?.[0] ?? null;
  const changedSince = lastExport ? approved.filter((e) => inPeriod(e) && e.approved_at > lastExport.exported_at).length : 0;
  const houseList = homes ?? [];
  const houseName = (id) => houseList.find((h) => h.id === id)?.name ?? (id ? 'Other house' : 'No house');
  // Short code per house for payroll "department" fields, e.g. CEDAR-HOUSE.
  const houseCode = (id) => (houseList.find((h) => h.id === id)?.name ?? 'NONE').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
  return {
    period, rows, byHouse, stats, otApproved, swaps, approverName: (id) => name.get(id) ?? '—', homes: houseList, houseName, houseCode, exports: exports ?? [], lastExport, changedSince,
    notApproved: notApproved.map((e) => ({ ...e, full_name: name.get(e.profile_id) ?? '—', open: !e.clock_out })),
  };
}
