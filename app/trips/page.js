// 🚗 Trips and mileage: log every work trip. Company vehicle = start / end odometer. Own car = a mileage claim at
// the CRA rate, approved like house expenses (PC up to $250, PM, directors, finance), shown on the payroll report,
// and marked paid by finance.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { levelOf, groupOf } from '@/lib/levels';
import { canFinance, money, PC_LIMIT } from '@/lib/billing';
import { logTrip, decideTrip, markPaid, setRates } from './actions';
import TripForm from './TripForm';

export const metadata = { title: 'Trips and mileage · Evergreen' };
export const dynamic = 'force-dynamic';

const ST = { 'Company vehicle': '', Submitted: 'warn', Approved: '', Rejected: 'bad', Paid: '' };

export default async function Trips({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const year = today.slice(0, 4);
  const fin = canFinance(profile);
  const lvl = levelOf(profile);
  const [{ data: homes }, { data: vehicles, error }, { data: mine }, { data: rates }, { data: mgr }, ownQ, coQ] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('vehicles').select('id, name, plate, home_id, odometer').eq('status', 'Active').order('name'),
    supabase.from('trips').select('*, vehicle:vehicle_id(name)').eq('driver_id', user.id).order('trip_date', { ascending: false }).order('created_at', { ascending: false }).limit(40),
    supabase.from('fleet_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('manager_homes').select('home_id').eq('profile_id', user.id),
    supabase.rpc('driver_problem', { p_profile: user.id, p_own_car: true }),
    supabase.rpc('driver_problem', { p_profile: user.id, p_own_car: false }),
  ]);
  if (error && /relation|column/i.test(error.message)) return <main><h1>🚗 Trips and mileage</h1><p className="message">Trips are not set up yet (supabase/vehicles.sql).</p></main>;
  // Claims I can decide (database rules decide what I can see; the button shows only where I can approve).
  const [{ data: waiting }, { data: approved }] = await Promise.all([
    supabase.from('trips').select('*, who:driver_id(full_name), home:home_id(name)').eq('claim_status', 'Submitted').neq('driver_id', user.id).order('trip_date'),
    fin ? supabase.from('trips').select('*, who:driver_id(full_name), home:home_id(name)').eq('claim_status', 'Approved').order('trip_date') : { data: [] },
  ]);
  const canApprove = (t) => t.driver_id !== user.id && (fin || (lvl >= 4 && !groupOf(profile)) || (mgr ?? []).some((m) => m.home_id === t.home_id) || (lvl === 2 && !groupOf(profile) && t.home_id === profile.home_id && Number(t.amount) <= PC_LIMIT));
  const toDecide = (waiting ?? []).filter(canApprove);
  const myYearKm = (mine ?? []).filter((t) => !t.vehicle_id && t.trip_date.startsWith(year) && ['Submitted', 'Approved', 'Paid'].includes(t.claim_status)).reduce((a, t) => a + Number(t.km), 0);
  const tripHomes = lvl >= 2 || profile.role === 'admin' ? (homes ?? []) : (homes ?? []).filter((h) => h.id === profile.home_id);
  const owed = (approved ?? []).reduce((a, t) => a + Number(t.amount), 0);
  const byPerson = [...(approved ?? []).reduce((m, t) => { const k = t.who?.full_name ?? '—'; const x = m.get(k) ?? { km: 0, amt: 0, n: 0 }; x.km += Number(t.km); x.amt += Number(t.amount); x.n += 1; m.set(k, x); return m; }, new Map())];
  const cents = (r) => (Number(r) * 100).toFixed(1).replace(/\.0$/, '');

  return (
    <main>
      <h1>🚗 Trips and mileage</h1>
      <p className="small no-print" style={{ marginTop: 0 }}><a href="/downloads">⬇ Excel download of trips and mileage</a></p>
      <p className="muted">Log every work trip the same day. In a company vehicle, write the odometer at the start and end. In your own car, the trip is a mileage claim at {rates ? `${cents(rates.rate_first)}¢/km for the first ${Number(rates.tier_km).toLocaleString('en-CA')} km in the year, then ${cents(rates.rate_after)}¢` : 'the CRA rate'} — it is paid with your pay. No full names in the purpose: initials only. See <Link href="/vehicles">Vehicles</Link> for the pre-trip check.</p>
      {sp.logged === 'trip' && <p className="message ok">Trip logged.</p>}
      {sp.logged === 'claim' && <p className="message ok">Mileage claim sent to your house leaders for approval.</p>}
      {sp.paid && <p className="message ok">{sp.paid} mileage claim(s) marked paid.</p>}
      {sp.rates && <p className="message ok">Mileage rate saved. New claims use it.</p>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Log a trip</h2>
        {coQ.data && ownQ.data ? <p className="message error">🪪 {coQ.data} <Link href="/drivers">Driver records</Link></p> : (
          <>
            {coQ.data && <p className="small muted">Company vehicles: {coQ.data}</p>}
            {ownQ.data && <p className="small muted">Own car: {ownQ.data}</p>}
            {tripHomes.length === 0 ? <p className="muted">You need a house on your profile to log trips.</p> : (
              <TripForm action={logTrip} homes={tripHomes} defaultHome={profile.home_id ?? tripHomes[0]?.id} today={today}
                vehicles={coQ.data ? [] : (vehicles ?? []).map((v) => ({ id: v.id, label: `${v.name}${v.plate ? ` (${v.plate})` : ''}`, odometer: v.odometer }))}
                allowOwn={!ownQ.data} />
            )}
          </>
        )}
      </section>

      {toDecide.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Mileage to approve ({toDecide.length})</h2>
          <ul className="list">{toDecide.map((t) => (
            <li key={t.id} style={{ display: 'block' }}>
              <p style={{ margin: 0 }}><strong>{t.who?.full_name ?? '—'}</strong> · {fmtDate(t.trip_date)} · {Number(t.km)} km · <strong>{money(t.amount)}</strong> <span className="muted small">({t.rate_note})</span></p>
              <p className="small muted" style={{ margin: '2px 0' }}>{t.home?.name} · {t.purpose}</p>
              <form action={decideTrip} className="row small" style={{ gap: 6 }}>
                <input type="hidden" name="id" value={t.id} />
                <input name="note" placeholder="Note (needed to reject)" maxLength={300} style={{ flex: 1, minWidth: 160 }} />
                <button name="decision" value="Approved" className="small">✅ Approve</button>
                <button name="decision" value="Rejected" className="secondary small">Reject</button>
              </form>
            </li>))}</ul>
        </section>
      )}

      {fin && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Approved mileage to pay — {money(owed)}</h2>
          {byPerson.length === 0 ? <p className="muted">Nothing waiting.</p> : (
            <>
              <table className="wide small"><thead><tr><th>Staff</th><th>Trips</th><th>km</th><th>Amount</th></tr></thead>
                <tbody>{byPerson.map(([n, x]) => <tr key={n}><td>{n}</td><td>{x.n}</td><td>{x.km.toFixed(1)}</td><td>{money(x.amt)}</td></tr>)}</tbody></table>
              <form action={markPaid} className="row small" style={{ gap: 6, marginTop: 8 }}>
                <label>Mark approved trips up to<input type="date" name="to" defaultValue={today} max={today} required /></label>
                <button className="secondary small">💵 Mark paid (after payroll)</button>
              </form>
            </>
          )}
          <p className="muted small">Mileage is also on the <Link href="/timesheet/export">payroll report</Link> for the pay period (non-taxable allowance at or below the CRA rate).</p>
          <details>
            <summary className="small">Mileage rate</summary>
            <form action={setRates} className="row small" style={{ gap: 6 }}>
              <label>First km (¢)<input type="number" name="rate_first" step="0.1" min="0" defaultValue={rates ? cents(rates.rate_first) : 73} style={{ width: 80 }} /></label>
              <label>km per year at that rate<input type="number" name="tier_km" min="0" defaultValue={rates?.tier_km ?? 5000} style={{ width: 90 }} /></label>
              <label>After that (¢)<input type="number" name="rate_after" step="0.1" min="0" defaultValue={rates ? cents(rates.rate_after) : 67} style={{ width: 80 }} /></label>
              <button className="secondary small">Save rate</button>
            </form>
            <p className="muted small">2026 CRA reasonable rates: 73¢ for the first 5,000 km, 67¢ after. Paying more than the CRA rate makes the extra taxable.</p>
          </details>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>My trips</h2>
        <p className="small muted">Own-car km claimed in {year}: {myYearKm.toFixed(1)}</p>
        {(mine ?? []).length === 0 ? <p className="muted">None yet.</p> : (
          <table className="wide small">
            <thead><tr><th>Date</th><th>Vehicle</th><th>km</th><th>For</th><th>Claim</th><th>Status</th></tr></thead>
            <tbody>{(mine ?? []).map((t) => (
              <tr key={t.id}><td>{fmtDate(t.trip_date)}</td><td>{t.vehicle?.name ?? 'Own car'}</td><td>{Number(t.km)}</td><td>{t.purpose}</td>
                <td>{t.amount != null ? money(t.amount) : '—'}</td>
                <td><span className={`badge ${ST[t.claim_status] ?? ''}`}>{t.claim_status === 'Company vehicle' ? 'Logged' : t.claim_status}</span>{t.decision_note ? <div className="muted">{t.decision_note}</div> : null}</td></tr>))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
