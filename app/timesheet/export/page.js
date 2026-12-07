// Payroll export (plan B2): approved hours for a pay period, by pay type, as a file for the payroll provider.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { addDaysISO, todayISO, fmtDate, fmtDateTime } from '@/lib/options';
import { localDate } from '@/lib/payroll';
import { COLUMNS } from '@/lib/payroll';
import { loadPayroll, canExportPayroll } from '@/lib/payrollData';

export const metadata = { title: 'Payroll export · Evergreen' };

export default async function PayrollExport({ searchParams }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canExportPayroll(profile)) redirect('/timesheet');
  const today = todayISO();
  const data = await loadPayroll(supabase, sp.p ?? addDaysISO(today, -14));
  const { period, stats, exports, lastExport, changedSince, notApproved, homes, houseName } = data;
  const house = sp.house || '';
  const rows = house ? data.byHouse.filter((r) => (r.home_id ?? '') === (house === 'none' ? '' : house)) : data.rows;
  const hq = house ? `&house=${house}` : '';
  const housesWithHours = [...new Set(data.byHouse.map((r) => r.home_id ?? 'none'))];
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const total = rows.reduce((a, r) => a + r.total, 0);
  const link = (d) => `/timesheet/export?p=${d}${hq}`;

  return (
    <main>
      <div className="title-row">
        <h1>💵 Payroll export</h1>
        <span className="small no-print">
          <Link href={link(addDaysISO(period.start, -14))}>← Previous period</Link>{' · '}
          <Link href={link(addDaysISO(today, -14))}>Last period</Link>{' · '}
          <Link href={link(today)}>Current</Link>{' · '}
          <Link href={link(addDaysISO(period.start, 14))}>Next →</Link>
        </span>
      </div>
      <p className="muted">Pay period <strong>{fmtDate(period.start)} to {fmtDate(period.end)}</strong>. Only approved hours are paid. Hours are split the B.C. Employment Standards way: overtime after 8 hours a day (double after 12) and after 40 hours a week (Sunday to Saturday); hours worked on a stat holiday at time and a half.</p>

      {lastExport && (
        <p className={`message${changedSince ? '' : ' ok'}`}>
          Last downloaded {fmtDateTime(lastExport.exported_at)} by {lastExport.by?.full_name ?? '—'} ({lastExport.people} people, {Number(lastExport.total_hours).toFixed(2)} hours).
          {changedSince > 0 && <> <strong>{changedSince} time {changedSince === 1 ? 'entry was' : 'entries were'} approved after that download</strong> — download again and send the new file.</>}
        </p>
      )}

      {notApproved.length > 0 && (
        <section className="card" style={{ borderLeft: '4px solid #c77700' }}>
          <h2 style={{ marginTop: 0 }}>⚠ {notApproved.length} {notApproved.length === 1 ? 'entry is' : 'entries are'} not approved yet</h2>
          <p className="small">These hours are <strong>not</strong> in the file. Approve them in <Link href={`/timesheet?p=${period.start}`}>Staff hours</Link>, then come back.</p>
          <ul className="small">{notApproved.slice(0, 15).map((e) => (
            <li key={e.id}>{e.full_name} · {fmtDateTime(e.clock_in)} {e.open ? <span className="badge warn">still clocked in</span> : <span className="badge warn">pending</span>}</li>))}
            {notApproved.length > 15 && <li>…and {notApproved.length - 15} more</li>}
          </ul>
        </section>
      )}

      {stats.length > 0 && <p className="small">📅 Stat holiday{stats.length > 1 ? 's' : ''} in this period: {stats.map((s) => `${s.name} (${fmtDate(s.date)})`).join(', ')}. Stat holiday pay (an average day's pay) is worked out by the payroll provider; the Notes column says who is eligible.</p>}

      <form className="row no-print" method="get" style={{ alignItems: 'flex-end' }}>
        <input type="hidden" name="p" value={period.start} />
        <label>House
          <select name="house" defaultValue={house}>
            <option value="">All houses (one line per person)</option>
            {homes.map((h) => <option key={h.id} value={h.id}>{h.name}{housesWithHours.includes(h.id) ? '' : ' (no hours)'}</option>)}
            {housesWithHours.includes('none') && <option value="none">No house recorded</option>}
          </select>
        </label>
        <button className="secondary">Show</button>
      </form>
      {!house && data.byHouse.length > 0 && (
        <p className="small">By house: {housesWithHours.map((id) => { const hrs = data.byHouse.filter((r) => (r.home_id ?? 'none') === id).reduce((a, r) => a + r.total, 0); return <span key={id}><Link href={`/timesheet/export?p=${period.start}&house=${id}`}>{id === 'none' ? 'No house' : houseName(id)}</Link> {hrs.toFixed(2)} h · </span>; })}</p>
      )}

      <div className="stats">
        <div className="stat"><strong>{rows.length}</strong><span>people</span></div>
        <div className="stat"><strong>{total.toFixed(2)}</strong><span>total hours</span></div>
        <div className="stat"><strong>{(sum('ot15') + sum('ot2')).toFixed(2)}</strong><span>overtime hours</span></div>
        <div className={`stat ${notApproved.length ? 'warn' : ''}`}><strong>{notApproved.length}</strong><span>not approved</span></div>
      </div>

      {rows.length === 0 ? <p className="card muted">No approved hours in this pay period.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Staff</th>{COLUMNS.map(([k, l]) => <th key={k} className="small">{l}</th>)}<th>Total</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.profile_id}>
                <td><Link href={`/timesheet?p=${period.start}&staff=${r.profile_id}`}>{r.full_name}</Link>
                  <div className="muted small">{r.employee_no}{r.position ? ` · ${r.position}` : ''}</div>
                  {r.notes.map((n, i) => <div key={i} className="small">ℹ {n}</div>)}</td>
                {COLUMNS.map(([k]) => <td key={k}>{r[k] ? r[k].toFixed(2) : '—'}</td>)}
                <td><strong>{r.total.toFixed(2)}</strong></td>
              </tr>))}
            </tbody>
            <tfoot><tr><td><strong>Total</strong></td>{COLUMNS.map(([k]) => <td key={k}><strong>{sum(k).toFixed(2)}</strong></td>)}<td><strong>{total.toFixed(2)}</strong></td></tr></tfoot>
          </table>
        </div>
      )}

      <section className="card" id="coverage">
        <h2 style={{ marginTop: 0 }}>🔁 Coverage and overtime this pay period</h2>
        {(() => {
          const otH = data.otApproved.reduce((a, e) => a + Number(e.ot_hours), 0);
          const swH = data.swaps.reduce((a, w) => a + Number(w.shift_hours), 0);
          return (
            <>
              <div className="stats">
                <div className="stat"><strong>{swH.toFixed(2)}</strong><span>hours covered by coordinator / manager swaps ({data.swaps.length} shifts) — no overtime</span></div>
                <div className={`stat ${otH ? 'warn' : ''}`}><strong>{otH.toFixed(2)}</strong><span>overtime hours approved ({data.otApproved.length} shifts)</span></div>
              </div>
              {data.otApproved.length > 0 && (
                <ul className="list compact small">{data.otApproved.map((e) => <li key={e.id}><span>{e.full_name} · {fmtDate(localDate(e.clock_in))} · {Number(e.ot_hours).toFixed(2)} h overtime · approved by {e.ot_by_name} — {e.ot_reason}</span></li>)}</ul>
              )}
              {data.swaps.length > 0 && (
                <ul className="list compact small">{data.swaps.map((w, i) => <li key={i}><span>🔁 {w.full_name} covered {w.shift_label ?? 'a shift'} {fmtDate(w.shift_date)} at {houseName(w.home_id)} · office day {fmtDate(w.office_date)} cut by {Number(w.shift_hours).toFixed(2)} h</span></li>)}</ul>
              )}
              {swH >= 24 && <p className="message">Coordinators and managers covered {swH.toFixed(0)} hours this pay period. That is a sign the houses need more relief staff — consider hiring (HR → Jobs).</p>}
              <p className="muted small">Cover order for an open shift: relief staff without overtime → a coordinator swap → a Program Manager swap → overtime last (a Program Manager approves it with a reason).</p>
            </>
          );
        })()}
      </section>

      <section className="card no-print">
        <h2 style={{ marginTop: 0 }}>Files for the payroll provider{house ? ` — ${house === 'none' ? 'no house' : houseName(house)}` : ' — all houses'}</h2>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
          <a className="button" href={`/timesheet/export/csv?p=${period.start}&format=batch${hq}`}>⬇ Batch import file (CSV)</a>
          <a className="button secondary" href={`/timesheet/export/csv?p=${period.start}${hq}`}>⬇ Summary (one row per person, CSV)</a>
          <Link className="button secondary" href={`/timesheet/export/sheets?p=${period.start}${hq}`}>🖨 2-week timesheets to print and sign</Link>
        </p>
        <ul className="small">
          <li><strong>Batch import file</strong> — the standard payroll import layout: one line per person, house and pay type (Employee Number, Earnings Code, Hours, Department = house). It imports into Dayforce Powerpay (Custom Import), ADP, Wagepoint, Payworks, QuickBooks Payroll and most others: map the columns once and save the template. Earnings codes: REG, OT15, OT20, STAT15, STAT20, SICKPD, SICKUP, VAC, BANK — tell Claude if your provider uses different codes.</li>
          <li><strong>Summary</strong> — one row per person with every pay type in columns; opens in Excel for checking.</li>
          <li><strong>2-week timesheets</strong> — one page per person: each day’s clock-in and clock-out, hours, house, the pay-type totals, and lines for the staff member and the Program Coordinator to sign.</li>
        </ul>
        <p className="muted small">Choose a house above to get files for that house only (for houses paid or costed separately). Salaried Program Coordinators and Program Managers are listed with their hours for the record; pay them by their salary. Each download is recorded below.</p>
      </section>

      {exports.length > 0 && (
        <details className="card"><summary>Download history for this period ({exports.length})</summary>
          <table><tbody>{exports.map((x, i) => (
            <tr key={i}><td>{fmtDateTime(x.exported_at)}</td><td>{x.by?.full_name ?? '—'}</td><td>{x.people} people</td><td>{Number(x.total_hours).toFixed(2)} h</td><td>{x.not_approved ? `${x.not_approved} not approved at the time` : ''}</td></tr>))}
          </tbody></table>
        </details>
      )}
    </main>
  );
}
