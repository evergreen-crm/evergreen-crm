// "Medications" tab: medication list and MAR (medication administration record).
import Link from 'next/link';
import { MED_ROUTES, fmtDate, fmtTime, fmtDateTime, todayISO, nowTime, addDaysISO } from '@/lib/options';
import { addMedication, stopMedication, recordDose, countMedication, refillMedication, prnFollowUp, setMedSupply } from '@/app/residents/modules';

const STATUSES = ['Given', 'Refused', 'Missed', 'Held', 'Error'];

function minutes(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }

export default async function Mar({ supabase, resident, canEdit, date, userId }) {
  const today = todayISO();
  const day = date ?? today;
  const [{ data: meds }, { data: given }, { data: history }, { data: counts }, { data: staff }] = await Promise.all([
    supabase.from('medications').select('*').eq('resident_id', resident.id).order('name'),
    supabase.from('med_administrations').select('*, profiles:given_by(full_name)')
      .eq('resident_id', resident.id).eq('admin_date', day).order('given_at'),
    supabase.from('med_administrations').select('*, medications(name, dose), profiles:given_by(full_name)')
      .eq('resident_id', resident.id).gte('admin_date', addDaysISO(today, -14)).neq('status', 'Given')
      .order('given_at', { ascending: false }).limit(50),
    supabase.from('med_counts').select('*, by:counted_by(full_name), wit:witness_by(full_name)').eq('resident_id', resident.id).order('created_at', { ascending: false }).limit(60),
    supabase.from('profiles').select('id, full_name, home_id, level').eq('active', true).is('staff_group', null).in('role', ['staff', 'manager', 'admin']).order('full_name'),
  ]);
  const witnesses = (staff ?? []).filter((p) => p.id !== userId && (p.home_id === resident.home_id || (p.level ?? 0) >= 3));
  const lastCount = (mid) => (counts ?? []).find((c) => c.medication_id === mid && c.kind === 'Count');
  const hoursAgo = (ts) => (Date.now() - new Date(ts).getTime()) / 3600000;
  const active = (meds ?? []).filter((m) => m.active);
  const stopped = (meds ?? []).filter((m) => !m.active);
  // Only doses that are due on this day: not before the start date or admission, not after the end date.
  const notAdmitted = resident.admission_date && day < resident.admission_date;
  const inRange = (m) => !notAdmitted && (!m.start_date || m.start_date <= day) && (!m.end_date || m.end_date >= day);
  const later = active.filter((m) => m.start_date && m.start_date > day);
  const scheduled = active.filter((m) => !m.is_prn && inRange(m));
  const prn = active.filter((m) => m.is_prn && inRange(m));
  const now = day === today ? minutes(nowTime()) : day < today ? 24 * 60 : -1;
  const rec = (medId, time) => given?.find((g) => g.medication_id === medId && (g.scheduled_time ?? null) === (time ?? null));
  const base = `/residents/${resident.id}?tab=mar`;

  // Build the day's dose list, sorted by time.
  const doses = scheduled.flatMap((m) => m.times.map((t) => ({ med: m, time: t, rec: rec(m.id, t) })))
    .sort((a, b) => a.time.localeCompare(b.time));
  const done = doses.filter((d) => d.rec).length;
  const late = doses.filter((d) => !d.rec && now - minutes(d.time) > 60).length;

  return (
    <section>
      {resident.allergies && <p className="alert">Allergies: {resident.allergies}</p>}
      <div className="title-row">
        <h2>MAR — {fmtDate(day)}</h2>
        <span className="small no-print">
          <Link href={`${base}&mdate=${addDaysISO(day, -1)}`}>← Previous day</Link>{' · '}
          {day !== today && <><Link href={base}>Today</Link>{' · '}</>}
          <Link href={`${base}&mdate=${addDaysISO(day, 1)}`}>Next day →</Link>
        </span>
      </div>
      <div className="stats">
        <div className="stat"><strong>{done} / {doses.length}</strong><span>scheduled doses signed</span></div>
        <div className={`stat ${late ? 'bad' : ''}`}><strong>{late}</strong><span>late (over 1 hour)</span></div>
      </div>

      {active.some((m) => m.controlled) && (
        <section className="card no-print" style={{ borderLeft: '4px solid #7a3db8' }}>
          <h2 style={{ marginTop: 0 }}>🔒 Controlled medication count</h2>
          <p className="muted small">Count at every shift change with a second staff member. If the count doesn’t match, write what you found — an incident report starts automatically.</p>
          {active.filter((m) => m.controlled).map((m) => {
            const lc = lastCount(m.id); const due = !lc || hoursAgo(lc.created_at) > 9;
            return (
              <div key={m.id} className="req-row">
                <p style={{ margin: 0 }}><strong>{m.name}</strong>{m.dose ? ` · ${m.dose}` : ''} · on hand (expected): <strong>{m.supply_count ?? '— not set'}</strong>
                  {' '}{due ? <span className="badge bad">Count due</span> : <span className="badge">Counted</span>}</p>
                <p className="muted small" style={{ margin: '2px 0' }}>Last count: {lc ? `${fmtDateTime(lc.created_at)} · ${lc.counted} by ${lc.by?.full_name ?? '—'}, witness ${lc.wit?.full_name ?? '—'}${lc.incident_id ? ' · ⚠ did not match' : ''}` : 'never'}</p>
                <form action={countMedication} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                  <input type="hidden" name="medication_id" value={m.id} /><input type="hidden" name="resident_id" value={resident.id} />
                  <label>Counted<input type="number" name="counted" min="0" step="0.5" required style={{ width: 90 }} /></label>
                  <label>Witness<select name="witness" required defaultValue=""><option value="" disabled>Choose…</option>{witnesses.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
                  <label>Note<input name="note" maxLength={300} placeholder="Needed if it doesn’t match" /></label>
                  <button>Save count</button>
                </form>
              </div>
            );
          })}
        </section>
      )}

      {notAdmitted && <p className="message">Not admitted yet — doses can be signed from the admission date, {fmtDate(resident.admission_date)}.</p>}
      {!notAdmitted && later.length > 0 && <p className="muted small">Starting later: {later.map((m) => `${m.name} (from ${fmtDate(m.start_date)})`).join(', ')}.</p>}
      {doses.length === 0 && <p className="muted">No scheduled medications.</p>}
      {doses.length > 0 && (
        <table>
          <thead><tr><th>Time</th><th>Medication</th><th>Signed</th></tr></thead>
          <tbody>
            {doses.map(({ med, time, rec: r }) => {
              const isLate = !r && now - minutes(time) > 60;
              return (
                <tr key={med.id + time} className={isLate ? 'late' : ''}>
                  <td><strong>{fmtTime(time)}</strong>{isLate && <div><span className="badge bad">Late</span></div>}</td>
                  <td>{med.name} {med.dose && <span className="muted">· {med.dose}</span>} {med.route && <span className="muted small">· {med.route}</span>}
                    {med.instructions && <div className="muted small">{med.instructions}</div>}</td>
                  <td>
                    {r ? (
                      <span>
                        <span className={`badge ${r.status === 'Given' ? '' : 'bad'}`}>{r.status}</span>{' '}
                        <span className="small muted">{r.profiles?.full_name ?? 'Staff'} · {fmtDateTime(r.given_at)}</span>
                        {r.reason && <div className="small">{r.reason}</div>}
                        {r.incident_id && <div className="small">⚠ <Link href={`/incidents/${r.incident_id}`}>Incident report started — complete it</Link></div>}
                      </span>
                    ) : (
                      <form action={recordDose} className="mar-form no-print">
                        <input type="hidden" name="medication_id" value={med.id} />
                        <input type="hidden" name="resident_id" value={resident.id} />
                        <input type="hidden" name="admin_date" value={day} />
                        <input type="hidden" name="scheduled_time" value={time} />
                        <select name="status" defaultValue="Given">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                        <input name="reason" placeholder="Reason (if not given)" />
                        <button>Sign</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2>As needed (PRN)</h2>
      {prn.length === 0 && <p className="muted">No PRN medications.</p>}
      {prn.map((m) => {
        const todays = given?.filter((g) => g.medication_id === m.id) ?? [];
        return (
          <div key={m.id} className="card">
            <strong>{m.name}</strong> {m.dose && <span className="muted">· {m.dose}</span>}
            {m.instructions && <div className="muted small">{m.instructions}</div>}
            {todays.map((g) => (
              <div key={g.id} className="small" style={{ marginBottom: 6 }}>✓ {g.status} {fmtDateTime(g.given_at)} by {g.profiles?.full_name ?? 'staff'} — {g.reason}
                {g.incident_id && <> · ⚠ <Link href={`/incidents/${g.incident_id}`}>incident started</Link></>}
                {g.status === 'Given' && (g.prn_effect
                  ? <div>↳ Follow-up: {g.prn_effect} <span className="muted">({fmtDateTime(g.prn_effect_at)})</span></div>
                  : (
                    <form action={prnFollowUp} className="mar-form no-print" style={{ marginTop: 4 }}>
                      <input type="hidden" name="id" value={g.id} /><input type="hidden" name="resident_id" value={resident.id} />
                      <span className="badge warn">Follow-up due</span>
                      <select name="result" defaultValue="Worked"><option>Worked</option><option>Partly worked</option><option>Did not work</option></select>
                      <input name="effect" placeholder="What you saw (e.g. calmer after 30 min)" />
                      <button>Save follow-up</button>
                    </form>
                  ))}
              </div>
            ))}
            <form action={recordDose} className="mar-form no-print">
              <input type="hidden" name="medication_id" value={m.id} />
              <input type="hidden" name="resident_id" value={resident.id} />
              <input type="hidden" name="admin_date" value={day} />
              <select name="status" defaultValue="Given">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              <input name="reason" required placeholder="Why it was given (required)" />
              <button>Record PRN</button>
            </form>
          </div>
        );
      })}

      <h2>Exceptions — last 14 days</h2>
      <p className="muted small">Refused, missed, held and error doses. A dose signed as “Error” starts a Medication error incident report automatically.</p>
      {history?.length === 0 && <p className="muted">None.</p>}
      <ul className="timeline">
        {history?.map((h) => (
          <li key={h.id} className="important">
            <div className="meta"><span className="badge bad">{h.status}</span> {fmtDate(h.admin_date)} {h.scheduled_time && `· ${fmtTime(h.scheduled_time)}`} · {h.profiles?.full_name ?? 'Staff'}</div>
            <p>{h.medications?.name} {h.medications?.dose} — {h.reason}{h.incident_id && <> · <Link href={`/incidents/${h.incident_id}`}>incident report</Link></>}</p>
          </li>
        ))}
      </ul>

      <h2>Medication list</h2>
      <table>
        <thead><tr><th>Medication</th><th>Times</th><th>Supply</th><th>Prescriber</th>{canEdit && <th></th>}</tr></thead>
        <tbody>
          {active.length === 0 && <tr><td colSpan={5} className="muted">No medications yet.</td></tr>}
          {[...active, ...stopped].map((m) => (
            <tr key={m.id} className={m.active ? '' : 'inactive'}>
              <td>{m.name} {m.dose && `· ${m.dose}`} {m.route && <span className="muted small">· {m.route}</span>}
                {m.instructions && <div className="muted small">{m.instructions}</div>}</td>
              <td>{m.is_prn ? 'PRN (as needed)' : m.times.map(fmtTime).join(', ')}</td>
              <td>{m.controlled && <div><span className="badge">🔒 Controlled</span></div>}
                {m.supply_count != null ? <strong className={m.refill_at != null && Number(m.supply_count) <= Number(m.refill_at) ? 'bad-text' : ''}>{Number(m.supply_count)} doses</strong> : <span className="muted small">not tracked</span>}
                {m.refill_at != null && Number(m.supply_count) <= Number(m.refill_at) && <div><span className="badge bad">Refill needed</span></div>}
                {m.pharmacy && <div className="muted small">{m.pharmacy}</div>}
                {m.active && (
                  <details className="no-print"><summary className="small">+ Refill arrived</summary>
                    <form action={refillMedication} className="mar-form">
                      <input type="hidden" name="medication_id" value={m.id} /><input type="hidden" name="resident_id" value={resident.id} />
                      <input type="number" name="qty" min="1" step="0.5" required placeholder="Doses" style={{ width: 80 }} />
                      <input name="note" placeholder="Pharmacy / Rx no." />
                      <button>Add</button>
                    </form>
                  </details>
                )}
                {canEdit && m.active && (
                  <details className="no-print"><summary className="small">Supply settings</summary>
                    <form action={setMedSupply} className="mar-form">
                      <input type="hidden" name="id" value={m.id} /><input type="hidden" name="resident_id" value={resident.id} />
                      <label className="check small"><input type="checkbox" name="controlled" defaultChecked={m.controlled} /> Controlled (count each shift)</label>
                      <input type="number" name="refill_at" min="0" step="1" defaultValue={m.refill_at ?? ''} placeholder="Alert at" style={{ width: 80 }} />
                      <input name="pharmacy" defaultValue={m.pharmacy ?? ''} placeholder="Pharmacy" />
                      <button>Save</button>
                    </form>
                  </details>
                )}
              </td>
              <td>{m.prescriber ?? '—'}{m.start_date && <div className="muted small">from {fmtDate(m.start_date)}{m.end_date && ` to ${fmtDate(m.end_date)}`}</div>}</td>
              {canEdit && (
                <td>
                  <form action={stopMedication}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="resident_id" value={resident.id} />
                    <input type="hidden" name="active" value={m.active ? 'false' : 'true'} />
                    <button className="link small">{m.active ? 'Stop' : 'Restart'}</button>
                  </form>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {canEdit && (
        <details className="card no-print">
          <summary><strong>+ Add a medication</strong></summary>
          <form action={addMedication}>
            <input type="hidden" name="resident_id" value={resident.id} />
            <div className="row">
              <label>Medication name<input name="name" required /></label>
              <label>Dose<input name="dose" placeholder="e.g., 10 mg, 1 tablet" /></label>
              <label>Route
                <select name="route" defaultValue="Oral">{MED_ROUTES.map((r) => <option key={r}>{r}</option>)}</select>
              </label>
            </div>
            <div className="row">
              <label>Times to give<input name="times" placeholder="e.g., 08:00, 20:00" /></label>
              <label className="check"><input type="checkbox" name="is_prn" /> As needed (PRN)</label>
            </div>
            <div className="row">
              <label>Prescriber<input name="prescriber" /></label>
              <label>Start date<input type="date" name="start_date" defaultValue={today} /></label>
            </div>
            <label>Instructions<input name="instructions" placeholder="e.g., with food; PRN: max 2 doses in 24 hours" /></label>
            <div className="row">
              <label>Doses on hand<input type="number" name="supply_count" min="0" step="0.5" placeholder="e.g., 30" /></label>
              <label>Refill alert at<input type="number" name="refill_at" min="0" step="1" placeholder="e.g., 7" /></label>
              <label>Pharmacy<input name="pharmacy" placeholder="Name and phone" /></label>
            </div>
            <label className="check"><input type="checkbox" name="controlled" /> Controlled medication (e.g. stimulants, opioids, benzodiazepines) — count at every shift change with a witness</label>
            <button>Add medication</button>
          </form>
        </details>
      )}
    </section>
  );
}
