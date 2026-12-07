// Printable 2-week timesheets (Dec 7, 2026): one page per person for a pay period, optionally one house.
// Each day's clock-in / clock-out, break, hours and house; the pay-type totals; lines to sign.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { addDaysISO, todayISO, fmtDate, TZ } from '@/lib/options';
import { COLUMNS } from '@/lib/payroll';
import { loadPayroll, canExportPayroll, readRange, rangeQuery, selectRows } from '@/lib/payrollData';
import PrintButton from '@/app/PrintButton';

export const metadata = { title: 'Timesheets · Evergreen' };
export const dynamic = 'force-dynamic';

const time = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ts));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dow = (d) => DOW[new Date(d + 'T12:00:00Z').getUTCDay()];

export default async function Sheets({ searchParams }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canExportPayroll(profile)) redirect('/timesheet');
  const range = readRange(sp, todayISO());
  const data = await loadPayroll(supabase, range);
  const { period, houseName, stats, approverName } = data;
  const f = { house: sp.house || '', person: sp.person || '', role: sp.role || '' };
  const house = f.house;
  const n = Math.round((new Date(period.end + 'T12:00:00Z') - new Date(period.start + 'T12:00:00Z')) / 864e5) + 1;
  const tooLong = n > 62;
  const rows = tooLong ? [] : selectRows(data, f, { team: false });
  const days = Array.from({ length: Math.min(n, 62) }, (_, i) => addDaysISO(period.start, i));
  const statDay = new Map(stats.map((s) => [s.date, s.name]));
  const cell = { border: '1px solid #bbb', padding: '3px 6px', fontSize: '.85rem' };

  return (
    <main>
      <div className="no-print">
        <p className="small"><Link href={`/timesheet/export?${rangeQuery({ ...period, custom: range.custom }, f)}`}>← Payroll report</Link></p>
        <div className="title-row"><h1>🖨 Timesheets</h1><PrintButton label="Print all" /></div>
        <p className="muted">{tooLong ? <strong>Printable timesheets are for up to 2 months. Choose shorter dates (the report and the files work for any dates). </strong> : null}{rows.length} {rows.length === 1 ? 'timesheet' : 'timesheets'} · {fmtDate(period.start)} to {fmtDate(period.end)}{house ? ` · ${house === 'none' ? 'no house recorded' : houseName(house)}` : ' · all houses'}. Only approved hours are shown. Each person prints on their own page.</p>
        {!rows.length && <p className="card muted">No approved hours in this pay period.</p>}
      </div>
      {rows.map((r) => (
        <section key={`${r.profile_id}|${r.home_id ?? ''}`} className="card" style={{ breakAfter: 'page', pageBreakAfter: 'always' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2 style={{ margin: 0 }}>Timesheet — {r.full_name}</h2>
              <p className="small" style={{ margin: '2px 0' }}>Employee no. {r.employee_no || '—'} · {r.position || 'Position not set'} · {r.employment_type || ''}{r.program ? ` · ${r.program}` : ''}</p>
            </div>
            <div className="small" style={{ textAlign: 'right' }}>
              <strong>Evergreen Community Care</strong><br />{range.custom ? 'Dates' : 'Pay period'} {fmtDate(period.start)} – {fmtDate(period.end)}<br />{house ? (house === 'none' ? 'No house recorded' : houseName(house)) : 'All houses'}
            </div>
          </div>
          <table className="matrix" style={{ display: 'table', width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
            <thead><tr>{['Date', 'Day', 'In', 'Out', 'Break', 'Hours', 'House', 'Approved by'].map((h) => <th key={h} style={{ ...cell, textAlign: 'left' }}>{h}</th>)}</tr></thead>
            <tbody>
              {days.map((d, i) => {
                const es = r.days?.[d] ?? [];
                const ls = r.leave?.[d] ?? [];
                const week = i > 0 && dow(d) === 'Sun' ? { borderTop: '2px solid #555' } : {};
                const leaveRows = ls.map((l, j) => (
                  <tr key={d + 'l' + j}>
                    <td style={{ ...cell, ...week }}>{j === 0 && !es.length ? fmtDate(d) : ''}</td><td style={{ ...cell, ...week }}>{j === 0 && !es.length ? dow(d) : ''}</td>
                    <td style={{ ...cell, ...week }} colSpan={3}><em>{l.pay_type}</em></td>
                    <td style={{ ...cell, ...week }}><strong>{l.hours.toFixed(2)}</strong></td>
                    <td style={{ ...cell, ...week }}>{houseName(l.home_id)}</td><td style={{ ...cell, ...week }}></td>
                  </tr>));
                if (!es.length && ls.length) return leaveRows;
                if (!es.length) return (
                  <tr key={d}><td style={{ ...cell, ...week }}>{fmtDate(d)}</td><td style={{ ...cell, ...week }}>{dow(d)}</td><td style={{ ...cell, ...week }} colSpan={6} className="muted">{statDay.get(d) ? `${statDay.get(d)} (stat holiday)` : '—'}</td></tr>);
                return es.map((e, j) => (
                  <tr key={d + j}>
                    <td style={{ ...cell, ...week }}>{j === 0 ? fmtDate(d) : ''}</td><td style={{ ...cell, ...week }}>{j === 0 ? dow(d) : ''}</td>
                    <td style={{ ...cell, ...week }}>{time(e.clock_in)}</td><td style={{ ...cell, ...week }}>{time(e.clock_out)}</td>
                    <td style={{ ...cell, ...week }}>{e.break_minutes ? `${e.break_minutes} min` : '—'}</td>
                    <td style={{ ...cell, ...week }}><strong>{e.hours.toFixed(2)}</strong></td>
                    <td style={{ ...cell, ...week }}>{houseName(e.home_id)}{statDay.get(d) ? ' · stat holiday' : ''}</td>
                    <td style={{ ...cell, ...week }}>{e.approved_by ? `✓ ${approverName(e.approved_by)}` : ''}{e.ot_hours > 0 ? ` · OT ${e.ot_hours.toFixed(2)} h OK’d` : ''}</td>
                  </tr>)).concat(leaveRows);
              })}
            </tbody>
          </table>
          <table className="matrix" style={{ display: 'table', width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
            <thead><tr>{COLUMNS.filter(([k]) => r[k]).map(([k, l]) => <th key={k} style={cell}>{l}</th>)}<th style={cell}>Total hours</th><th style={cell}>Shifts</th></tr></thead>
            <tbody><tr>{COLUMNS.filter(([k]) => r[k]).map(([k]) => <td key={k} style={{ ...cell, textAlign: 'center' }}>{r[k].toFixed(2)}</td>)}<td style={{ ...cell, textAlign: 'center' }}><strong>{r.total.toFixed(2)}</strong></td><td style={{ ...cell, textAlign: 'center' }}>{r.shifts}</td></tr></tbody>
          </table>
          {(r.notes ?? []).length > 0 && <ul className="small">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <p className="small muted" style={{ marginTop: 6 }}>Overtime is worked out the B.C. Employment Standards way: after 8 hours a day (double after 12) and after 40 hours in a Sunday-to-Saturday week. Hours on a stat holiday at time and a half.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 18 }}>
            <div><div style={{ borderBottom: '1px solid #333', height: 28 }} /><span className="small">Staff member — I confirm these hours are correct · Date</span></div>
            <div>{(r.approvers ?? []).length
              ? <div style={{ borderBottom: '1px solid #333', minHeight: 28, paddingTop: 6 }}><strong>✓ Approved in the CRM by {r.approvers.join(', ')}</strong></div>
              : <div style={{ borderBottom: '1px solid #333', height: 28 }} />}
              <span className="small">Program Coordinator / Manager — approved (signed in, recorded with date and time)</span></div>
          </div>
        </section>
      ))}
    </main>
  );
}
