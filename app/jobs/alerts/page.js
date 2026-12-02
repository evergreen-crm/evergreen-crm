// Careers: sign up for job alerts, confirm (link from the email), or stop them.
import Link from 'next/link';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { REGIONS } from '@/lib/jobs';
import { ALERT_CONSENT } from '@/lib/jobAlerts';
import { subscribeAlerts } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Job alerts · Careers · Evergreen Community Care' };
const tokenOk = (t) => typeof t === 'string' && /^[0-9a-f]{48}$/.test(t);

export default async function Alerts({ searchParams }) {
  const sp = (await searchParams) ?? {};
  let done = null;
  if (adminKey() && (tokenOk(sp.confirm) || tokenOk(sp.stop))) {
    const admin = createAdminClient();
    if (sp.confirm) {
      const { data } = await admin.from('job_alerts').update({ confirmed_at: new Date().toISOString(), stopped_at: null }).eq('token', sp.confirm).select('regions').maybeSingle();
      done = data ? `✅ Job alerts are on. We’ll email you when a job opens in ${data.regions?.length ? data.regions.join(', ') : 'any region'}.` : 'This link is not valid.';
    } else {
      const { data } = await admin.from('job_alerts').update({ stopped_at: new Date().toISOString() }).eq('token', sp.stop).select('id').maybeSingle();
      done = data ? 'Job alerts are stopped. You won’t get any more of these emails.' : 'This link is not valid.';
    }
  }
  return (
    <main style={{ maxWidth: 640, margin: '0 auto' }}>
      <p><Link href="/jobs">← All jobs</Link></p>
      <h1>Job alerts</h1>
      {done && <p className="message ok">{done}</p>}
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{sp.error}</p>}
      {sp.sent && <p className="message ok">Check your email and press <strong>Confirm job alerts</strong>. Nothing is sent until you confirm.
        {sp.testlink && <> TEST PORTAL: no real emails are sent here, so <Link href={sp.testlink}>confirm here</Link>.</>}</p>}
      {!done && !sp.sent && (
        <form action={subscribeAlerts} className="card">
          <p>Get one email when a new job opens in the regions you choose. No account needed.</p>
          <label>Email *<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
          <input name="website" tabIndex={-1} autoComplete="off" style={{ position: 'absolute', left: '-9999px' }} aria-hidden="true" />
          <p style={{ margin: '10px 0 4px' }}>Regions (leave all empty for every region)</p>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>{REGIONS.filter((r) => r !== 'Several regions').map((r) => <label key={r} className="check"><input type="checkbox" name="region" value={r} /> {r}</label>)}</div>
          <p style={{ margin: '10px 0 4px' }}>Program (leave empty for both)</p>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <label className="check"><input type="checkbox" name="program" value="MCFD" /> Children and youth (MCFD)</label>
            <label className="check"><input type="checkbox" name="program" value="CLBC" /> Adults (CLBC)</label>
          </div>
          <label className="check" style={{ marginTop: 12 }}><input type="checkbox" name="consent" required /> {ALERT_CONSENT}</label>
          <p><button>🔔 Get job alerts</button></p>
          <p className="small muted">We use your email only for job alerts, under BC’s Personal Information Protection Act. Every email has a link to stop them.</p>
        </form>)}
    </main>
  );
}
