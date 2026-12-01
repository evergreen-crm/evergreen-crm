// ✉️ LETTERS: letters to staff made from the staff record (Roles plan Phase C). HR, Program Managers and above
// make, edit and send them for e-signature; staff see their own letters and can ask for an employment letter.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { LETTER_KINDS, PURPOSES } from '@/lib/letters';
import { createLetter, requestVerification } from './actions';
import { plainError } from '@/lib/plain';
import NotReady from '@/app/components/NotReady';
import { levelOf, groupOf } from '@/lib/levels';

export const dynamic = 'force-dynamic';
const STATUS = { Requested: '🙋 Requested', Draft: '📝 Draft', Sent: '✍️ Sent for signature', Issued: '📄 Issued', Cancelled: '✖️ Cancelled' };

export default async function Letters({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const { data: canIssue } = await supabase.rpc('can_issue_letters');
  const [{ data: letters, error }, { data: people }, { data: positions }] = await Promise.all([
    supabase.from('staff_letters').select('id, profile_id, kind, title, status, created_at, sent_at, sign_request_id, person:profile_id(full_name), sign:sign_request_id(status)').order('created_at', { ascending: false }).limit(200),
    canIssue ? supabase.from('profiles').select('id, full_name').in('role', ['staff', 'manager', 'admin']).eq('active', true).neq('id', user.id).order('full_name') : Promise.resolve({ data: [] }),
    canIssue ? supabase.from('pay_rates').select('position').eq('active', true).order('sort') : Promise.resolve({ data: [] }),
  ]);
  const list = (letters ?? []).filter((l) => canIssue || l.profile_id === user.id);
  // Staff can ask for an employment letter after 3 months of work (Melvin, Nov 29 2026).
  let eligibleFrom = null;
  if (!canIssue) {
    const { data: me } = await supabase.from('staff_details').select('hire_date').eq('profile_id', user.id).maybeSingle();
    if (me?.hire_date) { const d = new Date(`${me.hire_date}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 3); const iso = d.toISOString().slice(0, 10); if (iso > todayISO()) eligibleFrom = iso; }
  }
  const order = { Requested: 0, Draft: 1, Sent: 2, Issued: 3, Cancelled: 4 };
  list.sort((a, b) => order[a.status] - order[b.status] || b.created_at.localeCompare(a.created_at));
  return (
    <main>
      <div className="div-banner"><span className="div-icon">✉️</span>
        <div><h1>Letters</h1><p>{canIssue ? 'Letters to staff, filled in from the staff record. Check and edit, then send for e-signature.' : 'Your letters from Evergreen. You can also ask HR for an employment verification letter.'}</p></div></div>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{plainError(sp.error)}</p>}
      {(canIssue || (levelOf(profile) >= 2 && groupOf(profile) !== 'payroll')) && <p className="card small">📄 <Link href="/letters/employment"><strong>Employment letters for my staff</strong></Link> – make one in a step, signed by the HR Team with the digital seal and a verification code.</p>}
      {error && <NotReady what="Letters" file="letters.sql" card={false} />}

      {canIssue && (
        <section className="card">
          <h2>New letter</h2>
          <form action={createLetter}>
            <div className="row">
              <label>Staff member<select name="profile_id" required defaultValue=""><option value="" disabled>Choose…</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
              <label>Letter<select name="kind" required defaultValue="">{<option value="" disabled>Choose…</option>}{Object.entries(LETTER_KINDS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</select></label>
              <label>Effective date<input type="date" name="effective" /></label>
            </div>
            <details className="small"><summary>More details (optional – you can also edit the text after)</summary>
              <div className="row">
                <label>New position (promotion)<select name="newPosition" defaultValue=""><option value="">—</option>{(positions ?? []).map((p) => <option key={p.position}>{p.position}</option>)}</select></label>
                <label>Reports to<input name="reportsTo" maxLength={160} placeholder="e.g. Jane Doe, Program Manager" /></label>
                <label>Pay (if different from the pay table)<input name="payText" maxLength={200} placeholder="e.g. $27.40 per hour" /></label>
              </div>
              <div className="row">
                <label>Reason (pay change / end of employment)<input name="reason" maxLength={300} /></label>
                <label>Board term (years)<input name="termYears" type="number" min="1" max="10" /></label>
              </div>
              <div className="row">
                <label>Verification letter is for<select name="purpose" defaultValue="general">{Object.entries(PURPOSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="check"><input type="checkbox" name="includeHours" defaultChecked /> Show hours (regular and actual from timesheets)</label>
                <label className="check"><input type="checkbox" name="includePay" /> Show pay (only with the person’s consent)</label>
              </div>
            </details>
            <button>Make draft</button>
          </form>
          <p className="small muted">Promotion and board letters attach the role charter as Schedule A. Drafts are also made automatically when probation is confirmed, a promotion is approved or a last day is entered.</p>
        </section>
      )}

      {!canIssue && (
        <section className="card">
          <h2>📄 Ask for an employment verification letter</h2>
          <p className="small muted">Available after 3 months of work. It shows your position, start date and status, and – if you agree – your hours (from your timesheets) and pay.</p>
          {eligibleFrom ? <p>⏳ You can ask for an employment letter from <strong>{fmtDate(eligibleFrom)}</strong> (3 months after your start date).</p> : (
          <form action={requestVerification}>
            <div className="row">
              <label>What is it for?<select name="purpose" defaultValue="general">{Object.entries(PURPOSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>Details (optional)<input name="note" maxLength={500} placeholder="e.g. apartment rental at 123 Main St" /></label>
            </div>
            <label className="check"><input type="checkbox" name="includeHours" defaultChecked /> I agree to show my hours</label>
            <label className="check"><input type="checkbox" name="includePay" /> I agree to show my pay</label>
            <button>Send request to HR</button>
          </form>)}
        </section>
      )}

      <section className="card">
        <h2>{canIssue ? 'All letters' : 'My letters'}</h2>
        {list.length === 0 ? <p className="muted">No letters yet.</p> : (
          <table><thead><tr><th>Letter</th>{canIssue && <th>Staff member</th>}<th>Status</th><th>Date</th><th></th></tr></thead><tbody>
            {list.map((l) => (
              <tr key={l.id}>
                <td>{LETTER_KINDS[l.kind]?.icon} {l.title}</td>
                {canIssue && <td>{l.person?.full_name}</td>}
                <td className="small">{l.sign?.status === 'Completed' ? '✅ Signed' : STATUS[l.status]}</td>
                <td className="small">{fmtDate(String(l.sent_at ?? l.created_at).slice(0, 10))}</td>
                <td><Link href={`/letters/${l.id}`}>Open →</Link></td>
              </tr>
            ))}
          </tbody></table>
        )}
      </section>
    </main>
  );
}
