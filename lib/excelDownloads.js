// Excel downloads (Dec 12 2026): incidents, mileage, school attendance and house expenses for any dates and house.
// Each file is read with the signed-in person's own access, so it holds only what they can already see in the CRM.
// Incident narratives are left out on purpose: the file is for counts and trends; full reports stay in the CRM.
import 'server-only';
import { levelOf, groupOf } from '@/lib/levels';

const name = (p) => p?.full_name ?? '';
const person = (r) => (r ? `${r.preferred_name || r.first_name || ''} ${r.last_name || ''}`.trim() : '');
const yes = (b) => (b ? 'Yes' : '');
const local = (ts) => (ts ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Etc/GMT+7', dateStyle: 'short', timeStyle: 'short', hour12: false }).format(new Date(ts)) : '');

export const KINDS = {
  incidents: {
    label: 'Incidents', icon: '⚠️', blurb: 'Date, person, house, type, critical, physical intervention, police, reporting dates, status. No narratives.',
    who: (p) => p?.role === 'admin' || (levelOf(p) >= 2 && !groupOf(p)),
    cols: [['Date', 12], ['Time', 8], ['Person', 22], ['House', 22], ['Type', 26], ['Class', 14], ['Critical', 9], ['Physical intervention', 12], ['Police', 8], ['Verbal report at', 18], ['Written report sent', 14], ['Funder told at', 18], ['Manager review at', 18], ['Status', 12], ['Closed at', 18]],
    async rows(sb, { from, to, house }) {
      let q = sb.from('incidents').select('occurred_on, occurred_time, incident_type, incident_class, is_critical, physical_intervention, police_involved, verbal_report_at, written_report_sent_on, funder_told_at, manager_review_at, status, closed_at, residents(first_name, last_name, preferred_name), homes(name)')
        .gte('occurred_on', from).lte('occurred_on', to).order('occurred_on').limit(20000);
      if (house) q = q.eq('home_id', house);
      const { data, error } = await q; if (error) throw error;
      return (data ?? []).map((i) => [i.occurred_on, i.occurred_time?.slice(0, 5) ?? '', person(i.residents), i.homes?.name ?? '', i.incident_type ?? '', i.incident_class ?? '', yes(i.is_critical), yes(i.physical_intervention), yes(i.police_involved), local(i.verbal_report_at), i.written_report_sent_on ?? '', local(i.funder_told_at), local(i.manager_review_at), i.status ?? '', local(i.closed_at)]);
    },
  },
  mileage: {
    label: 'Trips and mileage', icon: '🚗', blurb: 'Every trip: driver, house, vehicle or own car, odometer, km, purpose, claim amount, status, approver, paid.',
    who: (p) => p?.role === 'admin' || levelOf(p) >= 2 || groupOf(p) === 'payroll',
    cols: [['Date', 12], ['Driver', 22], ['House', 22], ['Vehicle', 22], ['Start km', 10], ['End km', 10], ['km', 8], ['Purpose', 40], ['Claim (CAD)', 12], ['Rate', 30], ['Status', 14], ['Decided by', 20], ['Note', 30], ['Paid at', 18]],
    num: [4, 5, 6, 8],
    async rows(sb, { from, to, house }) {
      let q = sb.from('trips').select('trip_date, start_km, end_km, km, purpose, amount, rate_note, claim_status, decision_note, paid_at, driver:driver_id(full_name), decider:decided_by(full_name), homes(name), vehicles(name)')
        .gte('trip_date', from).lte('trip_date', to).order('trip_date').limit(20000);
      if (house) q = q.eq('home_id', house);
      const { data, error } = await q; if (error) throw error;
      return (data ?? []).map((t) => [t.trip_date, name(t.driver), t.homes?.name ?? '', t.vehicles?.name ?? 'Own car', t.start_km, t.end_km, Number(t.km), t.purpose, t.amount != null ? Number(t.amount) : null, t.rate_note ?? '', t.claim_status === 'Company vehicle' ? 'Logged' : t.claim_status, name(t.decider), t.decision_note ?? '', local(t.paid_at)]);
    },
  },
  school: {
    label: 'School attendance', icon: '🎒', blurb: 'One row per person per school day: status (attended, late, sick, skipped…) and note.',
    who: (p) => p?.role === 'admin' || (levelOf(p) >= 1 && !groupOf(p)),
    cols: [['Date', 12], ['Person', 22], ['House', 22], ['Status', 18], ['Note', 50], ['Recorded by', 20]],
    async rows(sb, { from, to, house }) {
      let q = sb.from('school_days').select('day, status, note, residents(first_name, last_name, preferred_name), homes(name), by:recorded_by(full_name)')
        .gte('day', from).lte('day', to).order('day').limit(50000);
      if (house) q = q.eq('home_id', house);
      const { data, error } = await q; if (error) throw error;
      return (data ?? []).map((d) => [d.day, person(d.residents), d.homes?.name ?? '', d.status, d.note ?? '', name(d.by)]);
    },
  },
  expenses: {
    label: 'House expenses', icon: '🧾', blurb: 'Every expense: house, date, amount, category, store, what for, paid with, status, approver, reimbursed.',
    who: (p) => p?.role === 'admin' || levelOf(p) >= 2 || groupOf(p) === 'payroll',
    cols: [['Date', 12], ['House', 22], ['Amount (CAD)', 12], ['Category', 18], ['Store', 20], ['What for', 40], ['Paid with', 18], ['Receipt', 9], ['Status', 12], ['Sent by', 20], ['Decided by', 20], ['Note', 30], ['Reimbursed at', 18]],
    num: [2],
    async rows(sb, { from, to, house }) {
      let q = sb.from('house_expenses').select('spent_on, amount, category, vendor, description, paid_with, receipt_path, status, decision_note, reimbursed_at, homes(name), sender:submitted_by(full_name), decider:decided_by(full_name)')
        .gte('spent_on', from).lte('spent_on', to).order('spent_on').limit(20000);
      if (house) q = q.eq('home_id', house);
      const { data, error } = await q; if (error) throw error;
      return (data ?? []).map((x) => [x.spent_on, x.homes?.name ?? '', Number(x.amount), x.category ?? '', x.vendor ?? '', x.description ?? '', x.paid_with ?? '', x.receipt_path ? 'Yes' : 'No', x.status ?? '', name(x.sender), name(x.decider), x.decision_note ?? '', local(x.reimbursed_at)]);
    },
  },
};

export async function buildWorkbook(kind, rows, { from, to, houseName }) {
  const k = KINDS[kind];
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Evergreen Community Care';
  const ws = wb.addWorksheet(k.label.slice(0, 31), { views: [{ state: 'frozen', ySplit: 2 }] });
  ws.addRow([`${k.label} · ${from} to ${to} · ${houseName || 'all houses you can see'} · ${rows.length} rows · confidential`]).font = { italic: true, color: { argb: 'FF555555' } };
  const head = ws.addRow(k.cols.map(([h]) => h));
  head.font = { bold: true };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6EFE8' } };
  k.cols.forEach(([, w], i) => { ws.getColumn(i + 1).width = w; });
  for (const r of rows) ws.addRow(r);
  for (const i of k.num ?? []) ws.getColumn(i + 1).numFmt = k.cols[i][0].includes('CAD') ? '#,##0.00' : '#,##0.##';
  if (rows.length) ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: k.cols.length } };
  return wb.xlsx.writeBuffer();
}
