// Public Careers page (plan B5): open job postings. No sign-in needed.
import Link from 'next/link';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { fmtDate, todayISO } from '@/lib/options';
import { wageText, regionFor, REGIONS } from '@/lib/jobs';
import JobGrid from './JobGrid';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Careers · Evergreen Community Care', description: 'Jobs at Evergreen Community Care: residential care for children, youth and adults in B.C.' };

const PROGRAM = { MCFD: 'Children and youth (MCFD)', CLBC: 'Adults (CLBC)', Both: 'Children, youth and adults' };

export default async function Jobs() {
  const today = todayISO();
  const { data } = adminKey()
    ? await createAdminClient().from('job_postings').select('job_id, title, program, location, region, employment_type, shift_team, hours_per_week, wage_min, wage_max, wage_unit, summary, closing_date, published_at')
        .eq('status', 'Open').or(`closing_date.is.null,closing_date.gte.${today}`).order('published_at', { ascending: false })
    : { data: [] };
  const jobs = (data ?? []).map((p) => ({ ...p, region: regionFor(p), wage: wageText(p), closing_label: p.closing_date ? fmtDate(p.closing_date) : null }));
  const regions = REGIONS.filter((r) => jobs.some((j) => j.region === r));
  return (
    <main style={{ maxWidth: 1100, margin: '0 auto' }}>
      <p><img src="/logo.png" alt="Evergreen Community Care" style={{ width: 180 }} /></p>
      <h1>Careers at Evergreen Community Care</h1>
      <p>We provide residential care for children and youth (MCFD) and adults (CLBC) in British Columbia. We hire full-time and part-time staff on fixed day, evening and awake-night teams, with every other weekend off.</p>
      <div className="row small" style={{ gap: 16, flexWrap: 'wrap' }}>
        <span>✅ Fixed teams, 8-hour shifts</span><span>🗓️ Every other weekend off</span><span>🎓 Training through Evergreen Training Academy</span>
      </div>
      <p className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>🔔 <span style={{ flex: 1 }}>Don’t see the right job? Get an email when one opens in your region.</span> <Link href="/jobs/alerts" className="button">Get job alerts</Link></p>
      {jobs.length === 0 ? <p className="card muted">There are no open jobs right now. Please check back soon.</p> : <JobGrid jobs={jobs} regions={regions} today={today} />}
      <p className="muted small">Evergreen Community Care is an equal opportunity employer. If you need an accommodation during hiring, tell us in your application or email HR. Staff sign in to the portal <Link href="/login">here</Link>.</p>
    </main>
  );
}
