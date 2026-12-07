// HR: Jobs & applications (plan B5). Postings with their applications; create a new posting.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { canSeeJobs, canEditJobs } from '@/lib/jobsAccess';
import { fmtDate } from '@/lib/options';
import { OPEN_STATUSES, wageText } from '@/lib/jobs';
import { POSITIONS } from '@/lib/prescreen';
import PostingForm from './PostingForm';
import { JOB_TEMPLATES, templateFor, gridRange } from '@/lib/jobTemplates';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Jobs & applications · Evergreen' };

export default async function HrJobs({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canSeeJobs(profile)) redirect('/');
  const edit = canEditJobs(profile);
  const [{ data: postings, error }, { data: apps }, { data: pos }] = await Promise.all([
    supabase.from('job_postings').select('*').order('created_at', { ascending: false }),
    supabase.from('job_applications').select('id, posting_id, status, first_name, last_name, submitted_at, flags').order('submitted_at', { ascending: false }),
    supabase.rpc('pay_positions'),
  ]);
  const tpl = templateFor(sp.template);
  const { data: grid } = tpl?.grid ? await supabase.from('wage_grid').select('effective_date, grid_level, hourly_rate') : { data: null };
  const range = tpl ? gridRange(grid, tpl.grid) : null;
  const start = tpl ? { ...tpl, key: undefined, label: undefined, grid: undefined, wage_min: range?.min ?? null, wage_max: range?.max ?? null, wage_unit: 'hour' } : {};
  const { data: ac } = await supabase.rpc('job_alert_count');
  const alertsOn = ac?.[0]?.confirmed ?? 0;
  const positions = (pos ?? []).length ? pos.map((x) => (typeof x === 'string' ? x : x.position ?? x.pay_positions)).filter(Boolean) : POSITIONS;
  const byPosting = {};
  for (const a of apps ?? []) (byPosting[a.posting_id] ??= []).push(a);
  const newOnes = (apps ?? []).filter((a) => a.status === 'New');

  return (
    <main>
      <h1>💼 Jobs &amp; applications</h1>
      <p className="muted">Job postings for the public <Link href="/jobs">Careers page</Link> and the applications that come in. HR creates, publishes and closes postings and reviews applications; the Administrator can do the same, and the CEO can read. Applications that don’t lead to a hire are deleted 1 year after the decision.</p>
      <p className="small">🔔 {Number(alertsOn)} {Number(alertsOn) === 1 ? 'person gets' : 'people get'} job alerts. Publishing a posting emails the ones whose region matches.</p>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{sp.error}</p>}
      {error && <p className="message">Could not load postings: {error.message}</p>}

      {newOnes.length > 0 && (
        <section className="card" style={{ borderLeft: '4px solid #0b5a34' }}>
          <h2 style={{ marginTop: 0 }}>📥 {newOnes.length} new application{newOnes.length === 1 ? '' : 's'}</h2>
          <ul>{newOnes.slice(0, 10).map((a) => (
            <li key={a.id}><Link href={`/hr/jobs/application/${a.id}`}>{a.first_name} {a.last_name}</Link> · {(postings ?? []).find((p) => p.id === a.posting_id)?.title} · {fmtDate(a.submitted_at)}{a.flags?.length ? <span className="badge warn"> {a.flags.length} to check</span> : null}</li>))}
          </ul>
        </section>
      )}

      <table>
        <thead><tr><th>Job</th><th>Status</th><th>Wage</th><th>Closes</th><th>Applications</th></tr></thead>
        <tbody>{(postings ?? []).map((p) => {
          const list = byPosting[p.id] ?? [];
          const sent = list.filter((a) => a.status !== 'Draft');
          return (
            <tr key={p.id}>
              <td><Link href={`/hr/jobs/${p.id}`}><strong>{p.title}</strong></Link><div className="muted small">{p.job_id} · {p.program} · {p.employment_type}{p.shift_team ? ` · ${p.shift_team}` : ''}</div></td>
              <td><span className={`badge${p.status === 'Open' ? '' : ' warn'}`}>{p.status}</span></td>
              <td className="small">{wageText(p) ?? <span className="bad-text">No wage yet</span>}</td>
              <td className="small">{p.closing_date ? fmtDate(p.closing_date) : 'Until filled'}</td>
              <td className="small">{sent.length} sent · {sent.filter((a) => OPEN_STATUSES.includes(a.status)).length} in progress{sent.some((a) => a.status === 'Hired') ? ' · hired ✓' : ''}</td>
            </tr>);
        })}
          {(postings ?? []).length === 0 && <tr><td colSpan={5} className="muted">No postings yet.</td></tr>}
        </tbody>
      </table>

      {edit && (
        <>
        <div className="card" id="templates">
          <h2 style={{ marginTop: 0 }}>📄 Standard job postings</h2>
          <p className="small">Pick a position. The form below fills in with the job summary, duties, requirements, hours, application questions and the wage from the wage grid. Check the city, region and wage, then press <strong>Create and publish</strong>.</p>
          <p className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}>
            {JOB_TEMPLATES.map((t) => <Link key={t.key} href={`/hr/jobs?template=${t.key}#new`} className={`button ${sp.template === t.key ? '' : 'secondary'}`}>{t.label}</Link>)}
          </p>
        </div>
        <details className="card" id="new" open={(postings ?? []).length === 0 || !!tpl || undefined}>
          <summary><strong>+ New job posting{tpl ? ` — from the standard posting: ${tpl.label}` : ''}</strong></summary>
          <p className="muted small">A Job ID is made automatically from today’s date (for example ECC-JOB-261202-01). <strong>Create (draft)</strong> keeps it private so you can check it; <strong>Create and publish</strong> puts it on the Careers page straight away and emails the job alerts for its region.</p>
          {tpl && !start.wage_min && <p className="message">This position is salaried or its pay isn’t set yet. Enter the wage range before publishing (B.C. pay transparency rules require it).</p>}
          <PostingForm key={sp.template ?? 'blank'} p={start} positions={positions} />
        </details>
        </>
      )}
    </main>
  );
}
