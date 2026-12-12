// Admin → Two-step sign-in: who has the authenticator app set up, who still must, and reset for a lost phone.
import { requireUser } from '@/lib/auth';
import { mfaRequired, MFA_DEADLINE } from '@/lib/mfa';
import { fmtDate } from '@/lib/options';
import { levelName } from '@/lib/levels';
import { resetMfa } from './actions';

export const metadata = { title: 'Two-step sign-in · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function AdminMfa({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase } = await requireUser(['admin']);
  const { data, error } = await supabase.rpc('admin_mfa_status');
  const rows = data ?? [];
  const must = rows.filter((r) => mfaRequired(r));
  const missing = must.filter((r) => !r.factors);
  const others = rows.filter((r) => !mfaRequired(r) && r.factors);
  const label = (r) => (r.role === 'admin' ? 'Administrator' : r.staff_group ? r.staff_group.toUpperCase() : levelName(r.level));
  return (
    <main>
      <h1>🔐 Two-step sign-in</h1>
      {sp.reset && <p className="message ok">Reset. They set it up again the next time they sign in.</p>}
      {error && <p className="message error">{/relation|function/i.test(error.message) ? 'Run supabase/mfa-status.sql first.' : error.message}</p>}
      <p className="muted">The administrator, Program Managers and above, HR and Payroll must enter a code from an authenticator app after the email code. From <strong>{fmtDate(MFA_DEADLINE)}</strong>, anyone in these jobs who hasn’t set it up is sent to set it up before they can use the CRM.</p>
      <div className="stats">
        <div className="stat"><strong>{must.length - missing.length} / {must.length}</strong><span>required people set up</span></div>
        <div className={`stat ${missing.length ? 'warn' : ''}`}><strong>{missing.length}</strong><span>still to set up</span></div>
        <div className="stat"><strong>{others.length}</strong><span>others who turned it on</span></div>
      </div>
      <section className="card">
        <table className="wide">
          <thead><tr><th>Person</th><th>Job</th><th>Two-step sign-in</th><th></th></tr></thead>
          <tbody>{[...must, ...others].map((r) => (
            <tr key={r.profile_id}><td>{r.full_name}</td><td className="small">{label(r)}{mfaRequired(r) ? '' : ' (optional)'}</td>
              <td>{r.factors ? <span className="badge">✓ On since {fmtDate(String(r.last_added).slice(0, 10))}</span> : <span className="badge warn">Not set up</span>}</td>
              <td>{r.factors > 0 && (
                <form action={resetMfa}><input type="hidden" name="profile_id" value={r.profile_id} /><button className="secondary small">Reset (lost phone)</button></form>
              )}</td></tr>
          ))}</tbody>
        </table>
        <p className="muted small">Reset only after you have confirmed it is really them (call them on the phone number in their file). Every reset is recorded in the audit log.</p>
      </section>
    </main>
  );
}
