// 🚐 Vehicles: the company vehicles, their insurance and service dates, the pre-trip check and the trip log.
// Program Managers, directors and finance add and update vehicles; every cleared driver does the pre-trip check.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, fmtDateTime, todayISO, addDaysISO } from '@/lib/options';
import { canFleet, CHECK_ITEMS, VEHICLE_STATUS } from '@/lib/fleet';
import { saveVehicle, recordCheck } from './actions';

export const metadata = { title: 'Vehicles · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function Vehicles({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const fleet = canFleet(profile);
  const [{ data: homes }, { data: vehicles, error }, { data: checks }, { data: trips }, { data: problem }] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('vehicles').select('*').neq('status', 'Retired').order('name'),
    supabase.from('vehicle_checks').select('id, vehicle_id, checked_at, odometer, failed, unsafe, note, repair_id, who:checked_by(full_name)').order('checked_at', { ascending: false }).limit(60),
    supabase.from('trips').select('id, vehicle_id, trip_date, start_km, end_km, km, purpose, who:driver_id(full_name)').not('vehicle_id', 'is', null).order('trip_date', { ascending: false }).limit(60),
    supabase.rpc('driver_problem', { p_profile: user.id, p_own_car: false }),
  ]);
  if (error && /relation|column/i.test(error.message)) return <main><h1>🚐 Vehicles</h1><p className="message">Vehicles are not set up yet (supabase/vehicles.sql).</p></main>;
  const list = vehicles ?? [];
  const hName = (id) => (homes ?? []).find((h) => h.id === id)?.name ?? 'Shared (all houses)';
  const soon = (d, days) => d && d <= addDaysISO(today, days);
  const flags = (v) => [
    v.status === 'Out of service' && ['bad', '⛔ Out of service'],
    v.insurance_expiry && v.insurance_expiry < today && ['bad', 'Insurance expired'],
    v.insurance_expiry && v.insurance_expiry >= today && soon(v.insurance_expiry, 30) && ['warn', `Insurance renews ${fmtDate(v.insurance_expiry)}`],
    ((v.service_due_date && soon(v.service_due_date, 14)) || (v.service_due_km && v.odometer >= v.service_due_km - 500)) && ['warn', 'Service due'],
  ].filter(Boolean);
  const usable = list.filter((v) => v.status === 'Active');

  const VehicleForm = ({ v }) => (
    <form action={saveVehicle} className="stack">
      {v && <input type="hidden" name="id" value={v.id} />}
      <div className="row">
        <label>Name<input name="name" defaultValue={v?.name ?? ''} required maxLength={80} placeholder="e.g. Cedar van" /></label>
        <label>Plate<input name="plate" defaultValue={v?.plate ?? ''} maxLength={12} style={{ width: 110 }} /></label>
        <label>Make and model<input name="make_model" defaultValue={v?.make_model ?? ''} maxLength={80} /></label>
        <label>Year<input type="number" name="year" defaultValue={v?.year ?? ''} min="1990" max="2100" style={{ width: 90 }} /></label>
        <label>Seats<input type="number" name="seats" defaultValue={v?.seats ?? ''} min="1" max="20" style={{ width: 70 }} /></label>
      </div>
      <div className="row">
        <label>House<select name="home_id" defaultValue={v?.home_id ?? ''}><option value="">Shared (all houses)</option>{(homes ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label>Odometer (km)<input type="number" name="odometer" defaultValue={v?.odometer ?? ''} min="0" style={{ width: 120 }} /></label>
        <label>ICBC insurance runs out<input type="date" name="insurance_expiry" defaultValue={v?.insurance_expiry ?? ''} /></label>
      </div>
      <div className="row">
        <label>Last service<input type="date" name="last_service_date" defaultValue={v?.last_service_date ?? ''} /></label>
        <label>Next service by date<input type="date" name="service_due_date" defaultValue={v?.service_due_date ?? ''} /></label>
        <label>…or at km<input type="number" name="service_due_km" defaultValue={v?.service_due_km ?? ''} min="0" style={{ width: 120 }} /></label>
      </div>
      {v && (
        <div className="row">
          <label>Status<select name="status" defaultValue={v.status}>{VEHICLE_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label style={{ flex: 1 }}>Status note<input name="status_note" defaultValue={v.status_note ?? ''} maxLength={300} placeholder="e.g. brakes fixed at Kal Tire, Dec 14" /></label>
        </div>
      )}
      <label>Notes<input name="notes" defaultValue={v?.notes ?? ''} maxLength={500} placeholder="Where the keys are, car seat, roadside assistance number…" /></label>
      <button className={v ? 'secondary' : ''}>{v ? 'Save changes' : '🚐 Add the vehicle'}</button>
    </form>
  );

  return (
    <main>
      <h1>🚐 Vehicles</h1>
      <p className="muted">Do the pre-trip check before you drive. Log every trip on <Link href="/trips">Trips and mileage</Link>.</p>
      {sp.saved && <p className="message ok">Saved.</p>}
      {sp.checked === 'ok' && <p className="message ok">Check saved — safe trip.</p>}
      {sp.checked === 'problem' && <p className="message ok">Check saved. The problem was sent to the house leaders as a repair.</p>}
      {problem && <p className="message error">🪪 {problem} <Link href="/drivers">Driver records</Link></p>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Pre-trip check</h2>
        {usable.length === 0 ? <p className="muted">No vehicles in service.</p> : (
          <form action={recordCheck} className="stack">
            <div className="row">
              <label>Vehicle<select name="vehicle_id" required>{usable.map((v) => <option key={v.id} value={v.id}>{v.name}{v.plate ? ` (${v.plate})` : ''} · {hName(v.home_id)}</option>)}</select></label>
              <label>Odometer now (km)<input type="number" name="odometer" min="0" style={{ width: 130 }} /></label>
            </div>
            <table className="wide small">
              <thead><tr><th style={{ textAlign: 'left' }}>Check</th><th>OK</th><th>Problem</th></tr></thead>
              <tbody>{CHECK_ITEMS.map((c, i) => (
                <tr key={c}><td>{c}</td>
                  <td style={{ textAlign: 'center' }}><input type="radio" name={'item' + i} value="ok" defaultChecked aria-label={`${c} OK`} /></td>
                  <td style={{ textAlign: 'center' }}><input type="radio" name={'item' + i} value="problem" aria-label={`${c} problem`} /></td></tr>))}
              </tbody>
            </table>
            <label className="check"><input type="checkbox" name="unsafe" /> <strong>Unsafe to drive</strong> — take it out of service and alert the leaders now</label>
            <label>What’s wrong (needed if anything has a problem)<input name="note" maxLength={500} /></label>
            <button>✅ Save the check</button>
          </form>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Vehicles ({list.length})</h2>
        {list.length === 0 ? <p className="muted">No vehicles yet.{fleet ? ' Add one below.' : ''}</p> : (
          <ul className="list">{list.map((v) => {
            const last = (checks ?? []).find((c) => c.vehicle_id === v.id);
            return (
              <li key={v.id} style={{ display: 'block' }}>
                <p style={{ margin: 0 }}><strong>{v.name}</strong>{v.plate ? ` · ${v.plate}` : ''}{v.make_model ? ` · ${v.make_model}` : ''}{v.year ? ` ${v.year}` : ''} {flags(v).map(([c, t]) => <span key={t} className={`badge ${c}`} style={{ marginLeft: 4 }}>{t}</span>)}</p>
                <p className="small muted" style={{ margin: '2px 0' }}>{hName(v.home_id)} · {Number(v.odometer).toLocaleString('en-CA')} km
                  {v.insurance_expiry ? ` · insurance to ${fmtDate(v.insurance_expiry)}` : ' · insurance date not set'}
                  {v.service_due_date || v.service_due_km ? ` · next service ${[v.service_due_date && fmtDate(v.service_due_date), v.service_due_km && `${Number(v.service_due_km).toLocaleString('en-CA')} km`].filter(Boolean).join(' or ')}` : ''}
                  {last ? ` · last check ${fmtDateTime(last.checked_at)} by ${last.who?.full_name ?? '—'}${last.failed?.length || last.unsafe ? ' ⚠' : ' ✓'}` : ' · no check yet'}</p>
                {v.status_note && <p className="small" style={{ margin: '2px 0' }}>{v.status_note}</p>}
                {v.notes && <p className="small muted" style={{ margin: '2px 0' }}>{v.notes}</p>}
                {fleet && <details><summary className="small">Edit</summary><VehicleForm v={v} /></details>}
              </li>);
          })}</ul>
        )}
      </section>

      {fleet && <section className="card"><h2 style={{ marginTop: 0 }}>Add a vehicle</h2><VehicleForm /></section>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Recent checks</h2>
        {(checks ?? []).length === 0 ? <p className="muted">None yet.</p> : (
          <ul className="list small">{(checks ?? []).slice(0, 20).map((c) => (
            <li key={c.id} style={{ display: 'block' }}>{fmtDateTime(c.checked_at)} · {list.find((v) => v.id === c.vehicle_id)?.name ?? 'vehicle'} · {c.who?.full_name ?? '—'}{c.odometer ? ` · ${Number(c.odometer).toLocaleString('en-CA')} km` : ''}
              {' '}{c.unsafe ? <span className="badge bad">Unsafe</span> : c.failed?.length ? <span className="badge warn">{c.failed.join(', ')}</span> : <span className="badge">All OK</span>}
              {c.note ? ` — ${c.note}` : ''}{c.repair_id && <> · <Link href={`/action-items/${c.repair_id}`}>repair</Link></>}</li>))}</ul>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Company vehicle trips</h2>
        {(trips ?? []).length === 0 ? <p className="muted">None yet.</p> : (
          <table className="wide small">
            <thead><tr><th>Date</th><th>Vehicle</th><th>Driver</th><th>Start</th><th>End</th><th>km</th><th>For</th></tr></thead>
            <tbody>{(trips ?? []).map((t) => <tr key={t.id}><td>{fmtDate(t.trip_date)}</td><td>{list.find((v) => v.id === t.vehicle_id)?.name ?? '—'}</td><td>{t.who?.full_name ?? '—'}</td><td>{t.start_km}</td><td>{t.end_km}</td><td>{Number(t.km)}</td><td>{t.purpose}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </main>
  );
}
