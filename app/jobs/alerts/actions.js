'use server';
// Careers page: sign up for job alerts (no account needed).
import { redirect } from 'next/navigation';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { REGIONS } from '@/lib/jobs';
import { ALERT_CONSENT, sendConfirm } from '@/lib/jobAlerts';

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export async function subscribeAlerts(fd) {
  const back = (q) => redirect(`/jobs/alerts?${q}`);
  if (fd.get('website')) back('error=' + encodeURIComponent('Please try again.')); // hidden field: bots fill it in
  if (!adminKey()) back('error=' + encodeURIComponent('Job alerts are not switched on yet.'));
  const email = String(fd.get('email') ?? '').trim().toLowerCase().slice(0, 200);
  if (!emailOk(email)) back('error=' + encodeURIComponent('That email address doesn’t look right.'));
  if (fd.get('consent') !== 'on') back('error=' + encodeURIComponent('Tick the box to agree to the emails.'));
  const regions = fd.getAll('region').map(String).filter((r) => REGIONS.includes(r));
  const programs = fd.getAll('program').map(String).filter((p) => ['MCFD', 'CLBC'].includes(p));
  const admin = createAdminClient();
  const { data: old } = await admin.from('job_alerts').select('*').eq('email', email).maybeSingle();
  let row;
  if (old) {
    const { data } = await admin.from('job_alerts').update({ regions, programs, consent_text: ALERT_CONSENT, stopped_at: null }).eq('id', old.id).select('*').single();
    row = data;
  } else {
    const { data, error } = await admin.from('job_alerts').insert({ email, regions, programs, consent_text: ALERT_CONSENT }).select('*').single();
    if (error) back('error=' + encodeURIComponent('Could not sign you up. Please try again.'));
    row = data;
  }
  if (row.confirmed_at) back('ok=' + encodeURIComponent('Your job alerts are updated.'));
  const r = await sendConfirm(row);
  if (r.error) back('error=' + encodeURIComponent(r.error));
  back(`sent=1${r.testLink ? `&testlink=${encodeURIComponent(r.testLink)}` : ''}`);
}
