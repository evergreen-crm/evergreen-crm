// Intake portal — managers start an intake and send MCFD / CLBC forms to be filled in and signed.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import ProgramBadge from '@/app/components/ProgramBadge';
import { createCase } from './actions';
import { plainError } from '@/lib/plain';

export const metadata = { title: 'Intake · Evergreen' };

export default async function IntakeHome({ searchParams }) {
  const sp = await searchParams;
  const { supabase } = await requireUser(['admin', 'manager']);
  const [{ data: cases }, { data: homes }, { data: reqs }, { data: inCare }] = await Promise.all([
    supabase.from('intake_cases').select('id, person_name, stream, status, priority, referral_date, requested_start, planned_admission, home_id, resident_id, age, homes(name)').order('created_at', { ascending: false }),
    supabase.from('homes').select('id, name, capacity, program, house_type').order('name'),
    supabase.from('intake_requests').select('case_id, status'),
    supabase.from('residents').select('id, home_id').eq('status', 'active').is('discharge_date', null),
  ]);
  const today = todayISO();
  const held = (cases ?? []).filter((c) => c.status === 'Accepted' && !c.resident_id);
  const board = (homes ?? []).map((h) => {
    const n = (inCare ?? []).filter((r) => r.home_id === h.id).length;
    const hold = held.filter((c) => c.home_id === h.id).length;
    return { ...h, inCare: n, held: hold, open: h.capacity != null ? h.capacity - n - hold : null };
  });
  const PR = { Urgent: 0, High: 1, Normal: 2 };
  const waitlist = (cases ?? []).filter((c) => c.status === 'Waitlist').sort((a, b) => (PR[a.priority] - PR[b.priority]) || String(a.referral_date).localeCompare(String(b.referral_date)));
  const daysSince = (d) => (d ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : null);
  const STAGES = [['Open', 'New'], ['Reviewing', 'Reviewing'], ['Waitlist', 'Waitlist'], ['Accepted', 'Accepted — bed held']];
  const count = (id, s) => (reqs ?? []).filter((r) => r.case_id === id && (!s || r.status === s)).length;
  const open = (cases ?? []).filter((c) => ['Open', 'Reviewing', 'Waitlist', 'Accepted'].includes(c.status));
  const closed = (cases ?? []).filter((c) => !['Open', 'Reviewing', 'Waitlist', 'Accepted'].includes(c.status));

  const Row = ({ c }) => {
    const total = count(c.id) - count(c.id, 'Cancelled');
    const done = count(c.id, 'Completed');
    const pct = total ? Math.round((100 * done) / total) : 0;
    return (
      <li>
        <Link href={`/intake/${c.id}`}>
          <span><ProgramBadge program={c.stream} /> <strong>{c.person_name}</strong>
            <span className="muted small"> · referred {fmtDate(c.referral_date)}{c.homes?.name && ` · ${c.homes.name}`}</span></span>
          <span className="small intake-prog">
            <span className="pbar-track"><span style={{ width: `${pct}%` }} /></span>
            {done} of {total} signed {c.status !== 'Open' && <span className="badge">{c.status === 'Accepted' ? 'Bed held' : c.status}</span>}
            {c.priority && c.priority !== 'Normal' && <span className={`badge ${c.priority === 'Urgent' ? 'bad' : 'warn'}`}>{c.priority}</span>}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <main>
      <div className="div-banner" style={{ '--div': '#1f6fb2' }}>
        <span className="div-icon">📨</span>
        <div><h1>New referrals</h1><p>Send MCFD and CLBC intake forms by email. People fill them in and sign online — no account needed.</p></div>
      </div>
      {sp.error && <p className="message">{plainError(sp.error)}</p>}

      <section className="card" id="beds">
        <h2 style={{ marginTop: 0 }}>🛏 Bed board</h2>
        <table className="matrix" style={{ display: 'table', width: '100%' }}>
          <thead><tr><th>House</th><th>Program</th><th>Beds</th><th>In care</th><th>Held</th><th>Open</th></tr></thead>
          <tbody>{board.map((h) => (
            <tr key={h.id}><td><Link href={`/homes/${h.id}`}>{h.name}</Link></td><td className="small">{h.program ?? h.house_type ?? ''}</td>
              <td>{h.capacity ?? <span className="muted small">set beds on the house page</span>}</td><td>{h.inCare}</td><td>{h.held || '—'}</td>
              <td>{h.open == null ? '—' : h.open > 0 ? <strong style={{ color: "var(--green-dark)" }}>{h.open} open</strong> : h.open < 0 ? <span className="bad-text">{h.open} (over)</span> : 'Full'}</td></tr>
          ))}</tbody>
        </table>
        <p className="small" style={{ marginBottom: 0 }}>{STAGES.map(([k, l], i) => <span key={k}>{i ? ' → ' : ''}{l}: <strong>{(cases ?? []).filter((c) => c.status === k).length}</strong></span>)}</p>
        <p className="muted small">“Held” = accepted referrals not admitted yet. When a held youth or adult is admitted, open their file from the referral (or link it) and close the referral.</p>
      </section>

      {waitlist.length > 0 && (
        <section className="card" id="waitlist">
          <h2 style={{ marginTop: 0 }}>⏳ Waitlist ({waitlist.length})</h2>
          <ol className="small">{waitlist.map((c) => (
            <li key={c.id}><Link href={`/intake/${c.id}`}><strong>{c.person_name}</strong></Link> · {c.stream}{c.age ? ` · ${c.age}` : ''} · {c.priority} · waiting {daysSince(c.referral_date)} days{c.requested_start ? ` · wanted from ${fmtDate(c.requested_start)}` : ''}{c.homes?.name ? ` · ${c.homes.name}` : ''}</li>
          ))}</ol>
        </section>
      )}

      <details className="card" open={(cases ?? []).length === 0}>
        <summary><strong>+ Start a new intake</strong></summary>
        <form action={createCase}>
          <div className="row">
            <label>Name of child / youth / adult<input name="person_name" required /></label>
            <label>Program
              <select name="stream" required defaultValue=""><option value="" disabled>Choose…</option>
                <option value="MCFD">MCFD — child / youth</option><option value="CLBC">CLBC — adult</option></select>
            </label>
            <label>Referral date<input type="date" name="referral_date" defaultValue={todayISO()} /></label>
            <label>House (if known)
              <select name="home_id" defaultValue=""><option value="">—</option>{homes?.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
            </label>
          </div>
          <div className="row">
            <label>Referred by (worker)<input name="referred_by" maxLength={120} /></label>
            <label>Their phone / email<input name="referrer_contact" maxLength={200} /></label>
            <label>Age<input type="number" name="age" min="0" max="110" style={{ width: 80 }} /></label>
            <label>Priority<select name="priority" defaultValue="Normal"><option>Urgent</option><option>High</option><option>Normal</option></select></label>
            <label>Wanted from<input type="date" name="requested_start" /></label>
          </div>
          <label>Needs (support, health, school, culture)<textarea name="needs" rows={2} /></label>
          <label>Notes<textarea name="notes" rows={2} /></label>
          <button>Create intake</button>
        </form>
      </details>

      <h2>Open referrals</h2>
      {open.length === 0 ? <p className="muted">No open intakes.</p> : <ul className="list">{open.map((c) => <Row key={c.id} c={c} />)}</ul>}
      {closed.length > 0 && (<><h2>Closed</h2><ul className="list">{closed.map((c) => <Row key={c.id} c={c} />)}</ul></>)}
    </main>
  );
}
