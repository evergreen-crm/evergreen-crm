// 🪪 Driver records: HR checks each driver's licence, driving abstract (every 12 months) and, for own-car use,
// business-use insurance. Nobody can log a work trip or a vehicle check without a current record.
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO, addDaysISO, bcDate } from '@/lib/options';
import { canDrivers, canFleet } from '@/lib/fleet';
import { saveDriver } from './actions';

export const metadata = { title: 'Driver records · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function Drivers({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const edit = canDrivers(profile);
  const see = edit || canFleet(profile);
  const today = todayISO();
  const [{ data: recs, error }, { data: staff }] = await Promise.all([
    supabase.from('driver_clearances').select('*, who:profile_id(full_name, active), by:verified_by(full_name)'),
    see ? supabase.from('profiles').select('id, full_name').eq('active', true).neq('role', 'family').order('full_name') : { data: [] },
  ]);
  if (error && /relation|column/i.test(error.message)) return <main><h1>🪪 Driver records</h1><p className="message">Not set up yet (supabase/vehicles.sql).</p></main>;
  const list = (recs ?? []).filter((r) => r.who?.active !== false).sort((a, b) => (a.who?.full_name ?? '').localeCompare(b.who?.full_name ?? ''));
  const issues = (r) => [
    (!r.licence_expiry || r.licence_expiry < today) && ['bad', 'Licence expired'],
    r.licence_expiry >= today && r.licence_expiry <= addDaysISO(today, 30) && ['warn', `Licence ends ${fmtDate(r.licence_expiry)}`],
    (!r.abstract_date || r.abstract_date < addDaysISO(today, -365)) && ['bad', 'Abstract over 12 months'],
    r.abstract_date >= addDaysISO(today, -365) && r.abstract_date <= addDaysISO(today, -335) && ['warn', 'New abstract due soon'],
    r.may_use_own_car && (!r.own_insurance_expiry || r.own_insurance_expiry < today) && ['bad', 'Own-car insurance expired'],
    r.may_use_own_car && r.own_insurance_expiry >= today && r.own_insurance_expiry <= addDaysISO(today, 30) && ['warn', `Own-car insurance ends ${fmtDate(r.own_insurance_expiry)}`],
  ].filter(Boolean);
  if (!see) {
    const mine = list.find((r) => r.profile_id === user.id);
    return (
      <main>
        <h1>🪪 My driver record</h1>
        {!mine ? <p className="card">You don’t have a driver record. If you drive for work, give HR your driver’s licence and a driving abstract (ICBC, less than 12 months old){' '}— and proof of business-use insurance if you’ll use your own car.</p> : (
          <section className="card">
            <p>Licence {mine.licence_class ? `class ${mine.licence_class} ` : ''}to {fmtDate(mine.licence_expiry)} · abstract {fmtDate(mine.abstract_date)}{mine.may_use_own_car ? ` · own car insured to ${fmtDate(mine.own_insurance_expiry)}` : ''}</p>
            <p>{issues(mine).length ? issues(mine).map(([c, t]) => <span key={t} className={`badge ${c}`} style={{ marginRight: 4 }}>{t}</span>) : <span className="badge">✓ Cleared to drive{mine.may_use_own_car ? ' (company and own car)' : mine.may_drive_company ? ' company vehicles' : ''}</span>}</p>
          </section>
        )}
      </main>
    );
  }
  const Form = ({ r }) => (
    <form action={saveDriver} className="stack">
      {r ? <input type="hidden" name="profile_id" value={r.profile_id} /> : (
        <label>Staff member<select name="profile_id" required defaultValue=""><option value="" disabled>Choose…</option>{(staff ?? []).filter((s) => !list.some((x) => x.profile_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>
      )}
      <div className="row">
        <label>Licence class<input name="licence_class" defaultValue={r?.licence_class ?? '5'} maxLength={20} style={{ width: 80 }} /></label>
        <label>Licence expires<input type="date" name="licence_expiry" defaultValue={r?.licence_expiry ?? ''} required /></label>
        <label>Date on the driving abstract<input type="date" name="abstract_date" defaultValue={r?.abstract_date ?? ''} max={today} required /></label>
      </div>
      <div className="row">
        <label className="check"><input type="checkbox" name="may_drive_company" defaultChecked={r ? r.may_drive_company : true} /> May drive company vehicles</label>
        <label className="check"><input type="checkbox" name="may_use_own_car" defaultChecked={r?.may_use_own_car ?? false} /> May use own car</label>
        <label>Own-car business insurance to<input type="date" name="own_insurance_expiry" defaultValue={r?.own_insurance_expiry ?? ''} /></label>
      </div>
      <label>Notes<input name="notes" defaultValue={r?.notes ?? ''} maxLength={300} placeholder="e.g. N class: no passengers under 19 without a supervisor — check before rostering" /></label>
      {edit && <button className={r ? 'secondary' : ''}>{r ? 'Save' : '🪪 Add the driver record'}</button>}
    </form>
  );
  return (
    <main>
      <h1>🪪 Driver records</h1>
      <p className="muted">Anyone who drives for work needs a current licence and a driving abstract (ICBC, every 12 months). Own-car use also needs $2 million business-use insurance. Without a current record, the CRM won’t let them log a trip or a vehicle check. HR gets a reminder 30 days before anything runs out.</p>
      {sp.saved && <p className="message ok">Saved.</p>}
      {edit && <section className="card"><h2 style={{ marginTop: 0 }}>Add a driver</h2><Form /></section>}
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Drivers ({list.length})</h2>
        {list.length === 0 ? <p className="muted">No driver records yet.</p> : (
          <ul className="list">{list.map((r) => (
            <li key={r.profile_id} style={{ display: 'block' }}>
              <p style={{ margin: 0 }}><strong>{r.who?.full_name ?? '—'}</strong> {issues(r).length ? issues(r).map(([c, t]) => <span key={t} className={`badge ${c}`} style={{ marginLeft: 4 }}>{t}</span>) : <span className="badge">✓ Cleared</span>}</p>
              <p className="small muted" style={{ margin: '2px 0' }}>Class {r.licence_class ?? '—'} to {fmtDate(r.licence_expiry)} · abstract {fmtDate(r.abstract_date)} · {[r.may_drive_company && 'company vehicles', r.may_use_own_car && `own car (insured to ${fmtDate(r.own_insurance_expiry)})`].filter(Boolean).join(' + ') || 'not approved to drive'} · checked by {r.by?.full_name ?? '—'} {fmtDate(bcDate(r.verified_at))}</p>
              {r.notes && <p className="small" style={{ margin: '2px 0' }}>{r.notes}</p>}
              {edit && <details><summary className="small">Update</summary><Form r={r} /></details>}
            </li>))}</ul>
        )}
      </section>
    </main>
  );
}
