// 🔒 Locked files sent (Administrator and directors, read only): every PDF the CRM emailed, locked with a
// password, with the password in a separate email. The password itself is never stored. supabase/protected-attachments.sql
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { levelOf } from '@/lib/levels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Locked files sent · Evergreen' };

const KINDS = { signed_copy: 'Signed copy (outside signer)', orientation_certificate: 'Orientation certificate' };
const when = (ts) => new Date(ts).toLocaleString('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default async function SentFiles() {
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (profile.role !== 'admin' && levelOf(profile) < 4) redirect('/');
  const { data: rows, error } = await supabase.from('protected_sends').select('*').order('sent_at', { ascending: false }).limit(300);
  return (
    <main>
      <p className="small"><Link href="/admin">← Admin</Link></p>
      <h1>🔒 Locked files sent</h1>
      <p className="muted">Every PDF the CRM emails is stamped “Confidential – sent to [name]”, locked with a new automatic password,
        and the password goes in a second email about 3 minutes later. Files only go to an address already confirmed with a
        6-digit code or a portal sign-in. Passwords are never stored. If someone loses theirs, send the document again and they get a new one.</p>
      {error && <p className="error">{error.message}</p>}
      {!rows?.length ? <p className="muted">Nothing sent yet.</p> : (
        <div style={{ overflowX: 'auto' }}><table>
          <thead><tr><th>When</th><th>Ref.</th><th>To</th><th>What</th><th>File email</th><th>Password email</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{when(r.sent_at)}</td><td><code>{r.ref}</code></td>
              <td>{r.recipient_name ? <>{r.recipient_name}<br /></> : null}<span className="small muted">{r.to_email}</span></td>
              <td>{KINDS[r.kind] ?? r.kind}</td>
              <td>{r.file_email_ok ? '✅ Sent' : '❌ Failed'}</td>
              <td>{r.password_email_ok ? '✅ Sent' : '❌ Failed'}{r.error ? <div className="small error">{r.error}</div> : null}</td>
            </tr>))}</tbody>
        </table></div>)}
    </main>
  );
}
