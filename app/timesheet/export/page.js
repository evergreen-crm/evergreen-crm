// Payroll export (plan B2): approved hours for a pay period, by pay type, as a file for the payroll provider.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { addDaysISO, todayISO, fmtDate, fmtDateTime, payPeriod } from '@/lib/options';
import { localDate } from '@/lib/payroll';
import { COLUMNS } from '@/lib/payroll';
import { loadPayroll, canExportPayroll, readRange, rangeQuery, selectRows, ROLE_GROUPS } from '@/lib/payrollData';

export const metadata = { title: 'Payroll export · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function PayrollExport({ searchParams }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canExportPayroll(profile)) redirect('/timesheet');
  const today = todayISO();
  const period = readRange(sp, today);
  const data = await loadPayroll(supabase, period);
  const { stats, exports, lastExport, changedSince, notApproved, homes, houseName } = data;
  const f = { house: sp.house || '', person: sp.person || '', role: sp.role || '' };
  const { house } = f;
  const rows = selectRows(data, f);
  const q = (o = {}) => rangeQuery(o.period ?? period, { ...f, ...o });
  const housesWithHours = [...new Set(data.byHouse.map((r) => r.home_id ?? 'none'))];
  const sum = (k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  const total = rows.reduce((a, r) => a + r.total, 0);
  const cost = rows.reduce((a, r) => a + (r.cost ?? 0), 0);
  const noRate = rows.filter((r) => r.cost == null && r.total > 0);
  const money = (n) => n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
  const days = Math.round((new Date(period.end + 'T12:00:00Z') - new Date(period.start + 'T12:00:00Z')) / 864e5) + 1;
  // Quick picks.
  const pp = payPeriod(today);
  const monthStart = today.slice(0, 8) + '01';
  const lastMonthEnd = addDaysISO(monthStart, -1);
  const lastMonthStart = lastMonthEnd.slice(0, 8) + '01';
  const monthsBack = (n) => { const d = new Date(monthStart + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); };
  const picks = [
    ['This pay period', { start: pp.start, end: pp.end, custom: false }],
    ['Last pay period', { start: addDaysISO(pp.start, -14), end: addDaysISO(pp.start, -1), custom: false }],
    ['This month', { start: monthStart, end: today, custom: true }],
    ['Last month', { start: lastMonthStart, end: lastMonthEnd, custom: true }],
    ['Last 3 months', { start: monthsBack(3), end: lastMonthEnd, custom: true }],
    ['Last 6 months', { start: monthsBack(6), end: lastMonthEnd, custom: true }],
    ['Year to date', { start: today.slice(0, 4) + '-01-01', end: today, custom: true }],
  ];
  const groupTotals = ROLE_GROUPS.map((g) => {
    const rs = rows.filter((r) => r.role_group === g.key);
    return { ...g, people: new Set(rs.map((r) => r.profile_id)).size, hours: rs.reduce((a, r) => a + r.total, 0), ot: rs.reduce((a, r) => a + r.ot15 + r.ot2, 0), cost: rs.reduce((a, r) => a + (r.cost ?? 0), 0) };
  }).filter((g) => g.people);
  const houseTotals = housesWithHours.map((id) => {
    let rs = data.byHouse.filter((r) => (r.home_id ?? 'none') === id);
    if (f.person) rs = rs.filter((r) => r.profile_id === f.person);
    if (f.role) rs = rs.filter((r) => r.role_group === f.role);
    return { id, people: new Set(rs.map((r) => r.profile_id)).size, hours: rs.reduce((a, r) => a + r.total, 0), cost: rs.reduce((a, r) => a + (r.cost ?? 0), 0) };
  }).filter((h) => h.people);
  const missing = house ? [] : data.noHours.filter((p) => (!f.role || p.role_group === f.role) && (!f.person || p.profile_id === f.person));
  const zeroRows = rows.filter((r) => r.zero);
  const scope = [house ? (house === 'none' ? 'no house recorded' : houseName(house)) : 'all houses', f.person ? (data.people.find((p) => p.id === f.person)?.full_name ?? 'one person') : null, f.role ? ROLE_GROUPS.find((g) => g.key === f.role)?.name : null].filter(Boolean).join(' · ');

  return (
    <main>
      <div className="title-row">
        <h1>💵 Payroll and hours report</h1>
        {!period.custom && (
          <span className="small no-print">
            <Link href={`/timesheet/export?${q({ period: { start: addDaysISO(period.start, -14), custom: false } })}`}>← Previous pay period</Link>{' · '}
            <Link href={`/timesheet/export?${q({ period: { start: addDaysISO(period.start, 14), custom: false } })}`}>Next →</Link>
          </span>
        )}
      </div>
      <p className="muted"><strong>{fmtDate(period.start)} to {fmtDate(period.end)}</strong> ({days} days{period.custom ? '' : ', one pay period'}) · {scope}. Only approved hours count. Overtime is worked out the B.C. Employment Standards way: after 8 hours a day (double after 12) and after 40 hours a week (Sunday to Saturday); hours worked on a stat holiday at time and a half.</p>

      <section className="card no-print">
        <p className="small" style={{ margin: '0 0 6px' }}><strong>Dates:</strong> {picks.map(([l, r], i) => <span key={l}>{i ? ' · ' : ''}<Link href={`/timesheet/export?${q({ period: r })}`}>{l}</Link></span>)}</p>
        <form className="row" method="get" style={{ alignItems: 'flex-end' }}>
          <label>From<input type="date" name="from" defaultValue={period.start} required /></label>
          <label>To<input type="date" name="to" defaultValue={period.end} required /></label>
          <label>House
            <select name="house" defaultValue={house}>
              <option value="">All houses</option>
              {homes.map((h) => <option key={h.id} value={h.id}>{h.name}{housesWithHours.includes(h.id) ? '' : ' (no hours)'}</option>)}
              {housesWithHours.includes('none') && <option value="none">No house recorded</option>}
            </select>
          </label>
          <label>Role
            <select name="role" defaultValue={f.role}>
              <option value="">Everyone (all roles)</option>
              {ROLE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
            </select>
          </label>
          <label>Person
            <select name="person" defaultValue={f.person}>
              <option value="">Everyone</option>
              {data.people.slice().sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? '')).map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.position ? ` — ${p.position}` : ''}</option>)}
            </select>
          </label>
          <button>Show report</button>
          {(house || f.role || f.person) && <Link className="small" href={`/timesheet/export?${rangeQuery(period)}`}>Clear filters</Link>}
        </form>
        <p className="muted small" style={{ marginBottom: 0 }}>Pick any dates (up to a year), or a quick pick above. Choose one house to see everyone on that house team (Program Manager, Program Coordinators, youth workers) with only the hours worked at that house, plus anyone from another house who worked shifts there — for that house’s budget and contract. Choose one person for just their hours.</p>
      </section>

      {lastExport && (
        <p className={`message${changedSince ? '' : ' ok'}`}>
          Last downloaded {fmtDateTime(lastExport.exported_at)} by {lastExport.by?.full_name ?? '—'} ({lastExport.people} people, {Number(lastExport.total_hours).toFixed(2)} hours).
          {changedSince > 0 && <> <strong>{changedSince} time {changedSince === 1 ? 'entry was' : 'entries were'} approved after that download</strong> — download again and send the new file.</>}
        </p>
      )}

      {notApproved.length > 0 && (
        <section className="card" style={{ borderLeft: '4px solid #c77700' }}>
          <h2 style={{ marginTop: 0 }}>⚠ {notApproved.length} {notApproved.length === 1 ? 'entry is' : 'entries are'} not approved yet</h2>
          <p className="small">These hours are <strong>not</strong> in the report. Approve them in <Link href={`/timesheet?p=${period.start}`}>Staff hours</Link>, then come back.</p>
          <ul className="small">{notApproved.slice(0, 15).map((e) => (
            <li key={e.id}>{e.full_name} · {fmtDateTime(e.clock_in)} {e.open ? <span className="badge warn">still clocked in</span> : <span className="badge warn">pending</span>}</li>))}
            {notApproved.length > 15 && <li>…and {notApproved.length - 15} more</li>}
          </ul>
        </section>
      )}

      {stats.length > 0 && <p className="small">📅 Stat holiday{stats.length > 1 ? 's' : ''} in these dates: {stats.map((s) => `${s.name} (${fmtDate(s.date)})`).join(', ')}. Stat holiday pay (an average day's pay) is worked out by the payroll provider; the Notes column says who is eligible.</p>}

      <div className="stats">
        <div className="stat"><strong>{new Set(rows.map((r) => r.profile_id)).size}</strong><span>{house ? `people on the house team${zeroRows.length ? ` (${zeroRows.length} with no hours)` : ''}` : 'people'}</span></div>
        <div className="stat"><strong>{total.toFixed(2)}</strong><span>total hours</span></div>
        <div className="stat"><strong>{(sum('ot15') + sum('ot2')).toFixed(2)}</strong><span>overtime hours</span></div>
        <div className="stat"><strong>{money(cost)}</strong><span>estimated pay{noRate.length ? ` (${noRate.length} without a rate)` : ''}</span></div>
        <div className={`stat ${notApproved.length ? 'warn' : ''}`}><strong>{notApproved.length}</strong><span>not approved</span></div>
      </div>

      {(groupTotals.length > 1 || houseTotals.length > 1) && (
        <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
          {houseTotals.length > 0 && (
            <section className="card" style={{ flex: 1, minWidth: 280 }}>
              <h2 style={{ marginTop: 0 }}>🏠 By house</h2>
              <table className="matrix" style={{ display: 'table', width: '100%' }}>
                <thead><tr><th>House</th><th>People</th><th>Hours</th><th>Estimated pay</th></tr></thead>
                <tbody>{houseTotals.map((h) => <tr key={h.id}><td><Link href={`/timesheet/export?${q({ house: h.id })}`}>{h.id === 'none' ? 'No house' : houseName(h.id)}</Link></td><td>{h.people}</td><td>{h.hours.toFixed(2)}</td><td>{money(h.cost)}</td></tr>)}</tbody>
              </table>
            </section>
          )}
          {groupTotals.length > 0 && (
            <section className="card" style={{ flex: 1, minWidth: 280 }}>
              <h2 style={{ marginTop: 0 }}>👥 By role</h2>
              <table className="matrix" style={{ display: 'table', width: '100%' }}>
                <thead><tr><th>Role</th><th>People</th><th>Hours</th><th>Overtime</th><th>Estimated pay</th></tr></thead>
                <tbody>{groupTotals.map((g) => <tr key={g.key}><td><Link href={`/timesheet/export?${q({ role: g.key })}`}>{g.name}</Link></td><td>{g.people}</td><td>{g.hours.toFixed(2)}</td><td>{g.ot.toFixed(2)}</td><td>{money(g.cost)}</td></tr>)}</tbody>
              </table>
            </section>
          )}
        </div>
      )}

      {rows.length === 0 ? <p className="card muted">No approved hours for these dates and filters.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table className="wide">
            <thead><tr><th>Staff</th>{house ? null : <th>House(s)</th>}{COLUMNS.map(([k, l]) => <th key={k} className="small">{l}</th>)}<th>Total</th><th>Rate</th><th>Est. pay</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.profile_id + (r.home_id ?? '')} style={r.zero ? { opacity: 0.7 } : undefined}>
                <td><Link href={`/timesheet/export?${q({ person: r.profile_id })}`}>{r.full_name}</Link>
                  <div className="muted small">{r.employee_no}{r.position ? ` · ${r.position}` : ''}{house ? ` · ${ROLE_GROUPS.find((g) => g.key === r.role_group)?.name ?? ''}` : ''}</div>
                  {(r.notes ?? []).map((n, i) => <div key={i} className="small">ℹ {n}</div>)}</td>
                {house ? null : <td className="small">{(r.houses ?? [r.home_id]).map((h) => houseName(h)).join(', ')}</td>}
                {COLUMNS.map(([k]) => <td key={k}>{r[k] ? r[k].toFixed(2) : '—'}</td>)}
                <td><strong>{r.total.toFixed(2)}</strong></td>
                <td className="small" title={r.rate_source ?? ''}>{r.rate != null ? `$${r.rate.toFixed(2)}` : <span className="badge warn">no rate</span>}</td>
                <td>{r.cost != null ? money(r.cost) : '—'}</td>
              </tr>))}
            </tbody>
            <tfoot><tr><td><strong>Total</strong></td>{house ? null : <td></td>}{COLUMNS.map(([k]) => <td key={k}><strong>{sum(k).toFixed(2)}</strong></td>)}<td><strong>{total.toFixed(2)}</strong></td><td></td><td><strong>{money(cost)}</strong></td></tr></tfoot>
          </table>
        </div>
      )}
      <p className="muted small">Estimated pay = hours × the person’s rate (accepted offer letter, otherwise the pay plan for their position on the wage grid, step 1). Overtime at 1.5× / 2×, stat holiday worked at 1.5× / 2×; paid sick, vacation and banked time at the regular rate. It is before vacation pay, CPP / EI, WorkSafeBC and benefits — a budget estimate, not a pay stub. Salaried staff are costed at salary ÷ 2,080 hours for the hours recorded.</p>

      {missing.length > 0 && (
        <details className="card">
          <summary><strong>{missing.length} active staff with no approved hours in these dates</strong>{house ? ' (main house: this house)' : ''}</summary>
          <ul className="list compact small">{missing.map((p) => <li key={p.profile_id}><span>{p.full_name}{p.position ? ` — ${p.position}` : ''}{p.hours_per_week ? ` · ${p.hours_per_week} h/week in their HR file` : ''}{!house && p.home_id ? ` · ${houseName(p.home_id)}` : ''}</span></li>)}</ul>
          <p className="muted small">Salaried coordinators and managers who don’t clock in show here. Ask them to clock in from their ID card so their hours count toward the house budget.</p>
        </details>
      )}

      <section className="card" id="coverage">
        <h2 style={{ marginTop: 0 }}>🔁 Coverage and overtime in these dates</h2>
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
              {swH >= 24 && <p className="message">Coordinators and managers covered {swH.toFixed(0)} hours in these dates. That is a sign the houses need more relief staff — consider hiring (HR → Jobs).</p>}
              <p className="muted small">Cover order for an open shift: relief staff without overtime → a coordinator swap → a Program Manager swap → overtime last (a Program Manager approves it with a reason).</p>
            </>
          );
        })()}
      </section>

      {(() => {
        const mil = (data.mileage ?? []).filter((m) => (!house || m.homes.includes(house)) && (!f.person || m.profile_id === f.person));
        if (!mil.length) return null;
        const tot = mil.reduce((a, m) => a + m.amount, 0);
        return (
          <section className="card" id="mileage">
            <h2 style={{ marginTop: 0 }}>🚗 Mileage to pay in these dates — {money(tot)}</h2>
            <table className="wide small"><thead><tr><th>Staff</th><th>Trips</th><th>km</th><th>Allowance</th><th>Status</th></tr></thead>
              <tbody>{mil.map((m) => <tr key={m.profile_id}><td>{m.full_name}</td><td>{m.trips}</td><td>{m.km.toFixed(1)}</td><td>{money(m.amount)}</td><td>{m.unpaid > 0 ? <span className="badge warn">{money(m.unpaid)} to pay</span> : <span className="badge">Paid</span>}</td></tr>)}</tbody></table>
            <p className="muted small">Approved own-car mileage at the CRA rate — a non-taxable allowance, added to pay (also in the Summary file). After payroll, finance marks it paid on <Link href="/trips">Trips and mileage</Link>.</p>
          </section>
        );
      })()}

      <section className="card no-print">
        <h2 style={{ marginTop: 0 }}>Files — {scope}, {fmtDate(period.start)} to {fmtDate(period.end)}</h2>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
          <a className="button" href={`/timesheet/export/csv?${q()}&format=batch`}>⬇ Batch import file (CSV)</a>
          <a className="button secondary" href={`/timesheet/export/csv?${q()}`}>⬇ Summary (one row per person, CSV)</a>
          <Link className="button secondary" href={`/timesheet/export/sheets?${q()}`}>🖨 Timesheets to print and sign</Link>
        </p>
        <ul className="small">
          <li><strong>Batch import file</strong> — the standard payroll import layout: one line per person, house and pay type (Employee Number, Earnings Code, Hours, Department = house). It imports into Dayforce Powerpay (Custom Import), ADP, Wagepoint, Payworks, QuickBooks Payroll and most others: map the columns once and save the template. Earnings codes: REG, OT15, OT20, STAT15, STAT20, SICKPD, SICKUP, VAC, BANK — tell Claude if your provider uses different codes.</li>
          <li><strong>Summary</strong> — one row per person with every pay type in columns, the hourly rate and the estimated pay; opens in Excel for checking or for the house budget.</li>
          <li><strong>Timesheets</strong> — one page per person for the dates chosen (up to 2 months): each day’s clock-in and clock-out, hours, house, the pay-type totals, and lines for the staff member and the Program Coordinator to sign.</li>
        </ul>
        <p className="muted small">The files follow the dates and filters above: choose one house for that house only, one role, or one person. Salaried Program Coordinators and Program Managers are listed with their hours for the record; pay them by their salary. Each download is recorded below.</p>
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
