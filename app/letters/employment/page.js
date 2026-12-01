// 📄 Employment letters for my staff (Dec 1, 2026): a PC, Program Manager, director or HR makes a staff member's
// employment letter in one step. Signed "Human Resources Team" with the digital seal and a verification code.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { fmtDate } from '@/lib/options';
import { PURPOSES } from '@/lib/letters';
import { issueEmploymentLetter, cancelEmploymentLetter } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Employment letters · Evergreen' };

export default async function EmploymentLetters({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const [{ data: people }, { data: hrOk }] = await Promise.all([supabase.rpc('letter_targets'), supabase.rpc('is_hr_sender')]);
  const staff = people ?? [];
  // Letters I made (HR sees all the ones made this way).
  let mine = [];
  if (adminKey()) {
    let q = createAdminClient().from('staff_letters').select('id, profile_id, title, status, verify_code, sent_at, details, created_by, person:profile_id(full_name)')
      .eq('kind', 'verification').not('verify_code', 'is', null).order('sent_at', { ascending: false }).limit(50);
    if (!hrOk) q = q.eq('created_by', user.id);
    ({ data: mine } = await q);
  }
  const eligible = (hd) => { if (!hd) return true; const d = new Date(`${hd}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 3); return d <= new Date(); };

  return (
    <main>
      <p className="small no-print"><Link href="/letters">← Letters</Link></p>
      <h1>📄 Employment letters for my staff</h1>
      <p className="muted small">Make an employment (verification) letter for someone you manage, for a bank, landlord, immigration or general use. It is issued straight away on Evergreen letterhead, signed <strong>Human Resources Team</strong> with the digital seal and a verification code that anyone can check online. No personal names appear on the letter. HR is told each time. Letters are available after 3 months of work.</p>
      {sp.ok && <p className="ok">{sp.ok}{sp.l && <> · <a href={`/letters/${sp.l}/pdf`} target="_blank" rel="noreferrer">Open the PDF</a></>}</p>}
      {sp.error && <p className="error">{sp.error}</p>}

      {!staff.length ? <p className="card muted">There is nobody you can make an employment letter for. PCs make letters for frontline staff in their house, Program Managers for staff in their houses, and directors and HR for anyone.</p> : (
        <form action={issueEmploymentLetter} className="card">
          <h2 style={{ marginTop: 0 }}>Make a letter</h2>
          <label>Staff member
            <select name="profile_id" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {staff.map((p) => <option key={p.id} value={p.id} disabled={!eligible(p.hire_date)}>{p.full_name}{p.job ? ` – ${p.job}` : ''}{p.home ? ` (${p.home})` : ''}{!eligible(p.hire_date) ? ' – not yet 3 months' : ''}</option>)}
            </select>
          </label>
          <label>What it is for
            <select name="purpose" defaultValue="general">{Object.entries(PURPOSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="include_hours" defaultChecked /> Show regular hours and hours actually worked</label>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="include_pay" /> Show pay (only if the staff member asked for it)</label>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="consent" required /> The staff member asked for this letter and agreed to what it shows.</label>
          <p className="small muted">Immigration letters include the occupation code and the role charter as Schedule A.</p>
          <button>Issue the letter</button>
        </form>
      )}

      <h2>{hrOk ? 'Letters made by managers' : 'Letters I made'}</h2>
      {!mine?.length ? <p className="muted small">None yet.</p> : (
        <div style={{ overflowX: 'auto' }}><table>
          <thead><tr><th>Issued</th><th>Staff member</th><th>For</th><th>Code</th><th>Status</th><th /></tr></thead>
          <tbody>{mine.map((l) => (
            <tr key={l.id}>
              <td className="small">{l.sent_at ? fmtDate(l.sent_at.slice(0, 10)) : '—'}</td>
              <td>{l.person?.full_name}{hrOk && l.details?.issuedByRole ? <div className="small muted">by their {l.details.issuedByRole}</div> : null}</td>
              <td className="small">{PURPOSES[l.details?.purpose] ?? 'General'}{l.details?.includePay ? ' · pay shown' : ''}</td>
              <td><code>{l.verify_code}</code></td>
              <td><span className={`badge${l.status === 'Cancelled' ? ' bad' : ''}`}>{l.status === 'Issued' ? 'Valid' : l.status}</span></td>
              <td className="small" style={{ whiteSpace: 'nowrap' }}>
                <a href={`/letters/${l.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                {' · '}<a href={`/verify/letter/${l.verify_code}`} target="_blank" rel="noreferrer">Check</a>
                {l.status === 'Issued' && (l.created_by === user.id || hrOk) && (
                  <form action={cancelEmploymentLetter} style={{ display: 'inline' }}><input type="hidden" name="id" value={l.id} /> · <button className="link">Cancel</button></form>
                )}
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
    </main>
  );
}
