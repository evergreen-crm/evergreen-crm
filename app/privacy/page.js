// 🔐 Privacy: requests to see or correct information (B.C. PIPA, 30-day deadline), privacy breaches and
// record keeping (how long files are kept, and which files are due for review). Officers: admin and directors.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fmtDate, fmtDateTime, todayISO, addDaysISO } from '@/lib/options';
import { canPrivacy, REQUEST_KINDS, REQUESTER_TYPES, REQUEST_STATUSES, OPEN_REQUEST, BREACH_STATUSES } from '@/lib/privacy';
import { addRequest, updateRequest, updateBreach, saveRetentionRule, recordRetention } from './actions';

export const metadata = { title: 'Privacy · Evergreen' };
export const dynamic = 'force-dynamic';

const addYears = (d, y) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCFullYear(x.getUTCFullYear() + y); return x.toISOString().slice(0, 10); };

export default async function PrivacyPage() {
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canPrivacy(profile)) redirect('/privacy/report');
  const today = todayISO();
  const [{ data: reqs, error: e1 }, { data: breaches }, { data: rules }, { data: reviews }, { data: residents }, { data: leavers }, { data: apps }] = await Promise.all([
    supabase.from('privacy_requests').select('*, resident:resident_id(first_name, last_name), handler:handled_by(full_name)').order('received_on', { ascending: false }).limit(200),
    supabase.from('privacy_breaches').select('*, reporter:reported_by(full_name), owner_p:owner(full_name), home:home_id(name)').order('created_at', { ascending: false }).limit(200),
    supabase.from('retention_rules').select('*').order('sort'),
    supabase.from('retention_reviews').select('*, by:decided_by(full_name)').order('decided_at', { ascending: false }).limit(300),
    supabase.from('residents').select('id, first_name, last_name, discharge_date').not('discharge_date', 'is', null),
    supabase.from('staff_details').select('profile_id, last_day, position, p:profile_id(full_name, active)').not('last_day', 'is', null),
    supabase.from('job_applications').select('id, first_name, last_name, status, decided_at, created_at').in('status', ['Not selected', 'Withdrawn']),
  ]);
  if (e1 && /relation|schema/i.test(e1.message)) return <main><h1>🔐 Privacy</h1><p className="message">The privacy tables are not set up yet (supabase/privacy.sql).</p></main>;
  const R = Object.fromEntries((rules ?? []).map((r) => [r.key, r]));
  const reviewed = new Set((reviews ?? []).filter((x) => x.decision !== 'Keep longer').map((x) => x.subject_id));
  const keepLonger = new Map((reviews ?? []).filter((x) => x.decision === 'Keep longer').map((x) => [x.subject_id, x]));
  const soon = addDaysISO(today, 90);
  const due = [
    ...(residents ?? []).map((r) => ({ type: 'resident', id: r.id, name: `${r.first_name} ${r.last_name}`, what: R.resident?.label, from: r.discharge_date, until: addYears(r.discharge_date, R.resident?.years ?? 7) })),
    ...(leavers ?? []).filter((s) => s.p && !s.p.active).map((s) => ({ type: 'staff', id: s.profile_id, name: s.p.full_name, what: R.staff?.label, from: s.last_day, until: addYears(s.last_day, R.staff?.years ?? 7) })),
    ...(apps ?? []).map((a) => { const from = (a.decided_at ?? a.created_at).slice(0, 10); return { type: 'applicant', id: a.id, name: `${a.first_name} ${a.last_name}`, what: R.applicant?.label, from, until: addYears(from, R.applicant?.years ?? 1) }; }),
  ].filter((x) => !reviewed.has(x.id) && x.until <= soon).sort((a, b) => a.until.localeCompare(b.until));
  const open = (reqs ?? []).filter((r) => OPEN_REQUEST.includes(r.status));
  const openBr = (breaches ?? []).filter((b) => b.status !== 'Closed');
  const dueOf = (r) => r.extended_to ?? r.due_on;

  return (
    <main>
      <div className="title-row"><h1>🔐 Privacy</h1><Link className="small" href="/privacy/report">Report a privacy breach →</Link></div>
      <p className="muted">Requests to see or correct information, privacy breaches and how long records are kept. Under B.C.’s Personal Information Protection Act (PIPA) a request is answered within 30 days (Saturdays and holidays don’t count). Records we keep for MCFD or CLBC may belong to the funder — check the contract and refer the request if so.</p>
      <div className="stats">
        <div className={`stat ${open.some((r) => dueOf(r) < today) ? 'bad' : open.length ? 'warn' : ''}`}><strong>{open.length}</strong><span>open requests{open.some((r) => dueOf(r) < today) ? ' (overdue!)' : ''}</span></div>
        <div className={`stat ${openBr.length ? 'bad' : ''}`}><strong>{openBr.length}</strong><span>open breaches</span></div>
        <div className={`stat ${due.length ? 'warn' : ''}`}><strong>{due.length}</strong><span>files due for review (90 days)</span></div>
      </div>

      <section className="card" id="requests">
        <h2 style={{ marginTop: 0 }}>📨 Requests to see or correct information</h2>
        {(reqs ?? []).length === 0 ? <p className="muted">No requests yet.</p> : (
          <ul className="list">{(reqs ?? []).map((r) => {
            const late = OPEN_REQUEST.includes(r.status) && dueOf(r) < today;
            return (
              <li key={r.id} style={{ display: 'block' }}>
                <p style={{ margin: 0 }}><strong>{r.kind}</strong> · {r.requester_name} ({r.requester_type}){r.resident ? ` · about ${r.resident.first_name} ${r.resident.last_name}` : ''}
                  {' '}<span className={`badge ${late ? 'bad' : OPEN_REQUEST.includes(r.status) ? 'warn' : ''}`}>{r.status}</span></p>
                <p className="small muted" style={{ margin: '2px 0' }}>Received {fmtDate(r.received_on)} · answer by <strong className={late ? 'bad-text' : ''}>{fmtDate(dueOf(r))}</strong>{r.extended_to ? ' (extended)' : ''}{r.responded_on ? ` · answered ${fmtDate(r.responded_on)}` : ''}{r.handler ? ` · ${r.handler.full_name}` : ''}</p>
                {r.details && <p className="small" style={{ margin: '2px 0' }}>{r.details}</p>}
                {r.outcome && <p className="small" style={{ margin: '2px 0' }}>↳ {r.outcome}</p>}
                <details><summary className="small">Update</summary>
                  <form action={updateRequest} className="stack">
                    <input type="hidden" name="id" value={r.id} />
                    <label>Status<select name="status" defaultValue={r.status}>{REQUEST_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
                    <label>What was done<textarea name="outcome" rows={2} defaultValue={r.outcome ?? ''} placeholder="Copies given (what, how), what was corrected, what was refused and the reason, or who it was referred to" /></label>
                    <p className="muted small">“Extended” moves the deadline 30 more days — you must tell the person in writing, with the reason. Check the ID of the person asking before giving anything.</p>
                    <button>Save</button>
                  </form>
                </details>
              </li>
            );
          })}</ul>
        )}
        <details style={{ marginTop: 10 }}><summary><strong>+ Log a new request</strong></summary>
          <form action={addRequest} className="stack">
            <div className="row">
              <label>Request<select name="kind" required>{REQUEST_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
              <label>Who is asking<select name="requester_type" required>{REQUESTER_TYPES.map((k) => <option key={k}>{k}</option>)}</select></label>
            </div>
            <div className="row">
              <label>Their name<input name="requester_name" required maxLength={120} /></label>
              <label>Received on<input type="date" name="received_on" defaultValue={today} max={today} /></label>
            </div>
            <label>What they asked for<textarea name="details" rows={2} placeholder="Which records, which dates, how they want them (copy, view in person)" /></label>
            <button>Save request</button>
            <p className="muted small">The deadline is worked out for you (30 days without Saturdays, Sundays and B.C. holidays). You and the directors get reminders 5 days before.</p>
          </form>
        </details>
      </section>

      <section className="card" id="breaches">
        <h2 style={{ marginTop: 0 }}>🚨 Privacy breaches</h2>
        <p className="muted small">Steps: 1. Contain it now (get the paper back, recall the email, change the password). 2. Assess the risk of significant harm (what information, how sensitive, who has it, can it be misused). 3. If there is a real risk of significant harm, tell the people affected and the Office of the Information and Privacy Commissioner (OIPC), and the funder if it is their client’s information. 4. Fix the cause.</p>
        {(breaches ?? []).length === 0 ? <p className="muted">No breaches reported.</p> : (
          <ul className="list">{(breaches ?? []).map((b) => (
            <li key={b.id} style={{ display: 'block' }}>
              <p style={{ margin: 0 }}><span className={`badge ${b.status === 'Closed' ? '' : 'bad'}`}>{b.status}</span>{b.risk && <> <span className={`badge ${b.risk === 'High' ? 'bad' : b.risk === 'Medium' ? 'warn' : ''}`}>{b.risk} risk</span></>} {b.what_happened}</p>
              <p className="small muted" style={{ margin: '2px 0' }}>Found {fmtDate(b.found_on)} · reported by {b.reporter?.full_name ?? '—'} {fmtDateTime(b.created_at)}{b.home ? ` · ${b.home.name}` : ''}{b.info_types?.length ? ` · ${b.info_types.join(', ')}` : ''}{b.people_count ? ` · ${b.people_count} people` : ''}</p>
              <p className="small" style={{ margin: '2px 0' }}>{b.contained ? `✓ Contained${b.contained_how ? `: ${b.contained_how}` : ''}` : '⚠ Not contained yet'}
                {b.people_told_on ? ` · people told ${fmtDate(b.people_told_on)}` : ''}{b.oipc_told_on ? ` · OIPC told ${fmtDate(b.oipc_told_on)}` : ''}{b.funder_told_on ? ` · funder told ${fmtDate(b.funder_told_on)}` : ''}</p>
              {b.prevention && <p className="small" style={{ margin: '2px 0' }}>Prevention: {b.prevention}</p>}
              <details><summary className="small">Update</summary>
                <form action={updateBreach} className="stack">
                  <input type="hidden" name="id" value={b.id} />
                  <div className="row">
                    <label>Status<select name="status" defaultValue={b.status}>{BREACH_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
                    <label>Risk of significant harm<select name="risk" defaultValue={b.risk ?? ''}><option value="">Not assessed</option><option>Low</option><option>Medium</option><option>High</option></select></label>
                  </div>
                  <label className="check"><input type="checkbox" name="contained" defaultChecked={b.contained} /> Contained</label>
                  <label>How it was contained<input name="contained_how" defaultValue={b.contained_how ?? ''} /></label>
                  <label>Why that risk level<textarea name="risk_reasons" rows={2} defaultValue={b.risk_reasons ?? ''} placeholder="How sensitive, who has it, was it encrypted, was it returned" /></label>
                  <div className="row">
                    <label>People affected told<input type="date" name="people_told_on" defaultValue={b.people_told_on ?? ''} /></label>
                    <label>OIPC told<input type="date" name="oipc_told_on" defaultValue={b.oipc_told_on ?? ''} /></label>
                    <label>Funder told<input type="date" name="funder_told_on" defaultValue={b.funder_told_on ?? ''} /></label>
                  </div>
                  <label>What will stop it happening again<textarea name="prevention" rows={2} defaultValue={b.prevention ?? ''} /></label>
                  <button>Save</button>
                </form>
              </details>
            </li>
          ))}</ul>
        )}
      </section>

      <section className="card" id="retention">
        <h2 style={{ marginTop: 0 }}>🗄 Record keeping</h2>
        <p className="muted small">How long each kind of record is kept. These are starting values — <strong>have the lawyer confirm them</strong> against the MCFD and CLBC contracts, then tick “Confirmed”. Nothing is deleted automatically: when a file reaches its date it is listed below for a decision.</p>
        <table className="matrix" style={{ display: 'table', width: '100%' }}>
          <thead><tr><th>Record</th><th>Keep</th><th>Then</th><th></th></tr></thead>
          <tbody>{(rules ?? []).map((r) => (
            <tr key={r.key}><td><strong>{r.label}</strong>{r.confirmed ? <div><span className="badge">✓ Confirmed</span></div> : <div><span className="badge warn">To confirm</span></div>}</td>
              <td>{r.years} years {r.starts}</td><td className="small">{r.action}</td>
              <td><details><summary className="small">Edit</summary>
                <form action={saveRetentionRule} className="stack">
                  <input type="hidden" name="key" value={r.key} />
                  <label>Years<input type="number" name="years" min="0" max="100" defaultValue={r.years} /></label>
                  <label>Then<textarea name="action" rows={2} defaultValue={r.action} /></label>
                  <label className="check"><input type="checkbox" name="confirmed" defaultChecked={r.confirmed} /> Confirmed by the lawyer</label>
                  <button>Save</button>
                </form></details></td></tr>
          ))}</tbody>
        </table>
        <h3>Files due for review (now or in the next 90 days)</h3>
        {due.length === 0 ? <p className="muted small">None.</p> : (
          <ul className="list">{due.map((x) => (
            <li key={x.type + x.id} style={{ display: 'block' }}>
              <p style={{ margin: 0 }}><strong>{x.name}</strong> · {x.what} · since {fmtDate(x.from)} · keep until <strong className={x.until <= today ? 'bad-text' : ''}>{fmtDate(x.until)}</strong>
                {keepLonger.has(x.id) && <span className="small muted"> · kept longer {fmtDate(keepLonger.get(x.id).decided_at.slice(0, 10))}: {keepLonger.get(x.id).note}</span>}</p>
              <form action={recordRetention} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                <input type="hidden" name="subject_type" value={x.type} /><input type="hidden" name="subject_id" value={x.id} /><input type="hidden" name="subject_name" value={x.name} />
                <select name="decision" defaultValue=""><option value="" disabled>Decision…</option><option>Keep longer</option><option>Archived</option><option>Returned to funder</option><option>Destroyed securely</option></select>
                <input name="note" placeholder="Why / how / who" maxLength={300} />
                <button className="secondary">Record</button>
              </form>
            </li>
          ))}</ul>
        )}
        {(reviews ?? []).length > 0 && (
          <details><summary className="small">Decisions made ({reviews.length})</summary>
            <ul className="list compact small">{reviews.map((x) => <li key={x.id}><span>{fmtDate(x.decided_at.slice(0, 10))} · {x.subject_name} ({x.subject_type}) · <strong>{x.decision}</strong>{x.note ? ` — ${x.note}` : ''} · {x.by?.full_name ?? '—'}</span></li>)}</ul>
          </details>
        )}
      </section>
    </main>
  );
}
