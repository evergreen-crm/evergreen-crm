// 📄 Monthly progress report for the funder (MCFD social worker / CLBC facilitator): one page per person per month.
// The numbers fill in from the month's records; the coordinator writes the summary, signs, prints / saves as PDF and
// records that it was sent. Due by the 10th of the next month.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { age, fmtDate, fmtDateTime, todayISO } from '@/lib/options';
import { levelOf, groupOf } from '@/lib/levels';
import { MOODS as VOICE_MOODS } from '@/lib/voice';
import { loadMonthly, readMonth, shiftMonth, monthLabel, dueOn, inCareIn } from '@/lib/monthlyReport';
import PrintButton from '@/app/PrintButton';
import { saveMonthly } from './actions';

export const metadata = { title: 'Monthly report · Evergreen' };
export const dynamic = 'force-dynamic';

const Words = ({ label, text }) => text ? <div style={{ marginBottom: 8 }}><h3 style={{ margin: '6px 0 2px', fontSize: '1rem' }}>{label}</h3><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{text}</p></div> : null;
const List = ({ obj, order }) => {
  const keys = (order ?? Object.keys(obj)).filter((k) => obj[k]);
  return keys.length ? <span>{keys.map((k, i) => <span key={k}>{i ? ' · ' : ''}{k} {obj[k]}</span>)}</span> : <span className="muted">none recorded</span>;
};

export default async function MonthlyReport({ params, searchParams }) {
  const { id } = await params;
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const m = readMonth(sp.m, today);
  const { data: r } = await supabase.from('residents').select('*, homes(name, program)').eq('id', id).maybeSingle();
  if (!r) notFound();
  const { data: canWrite } = await supabase.rpc('monthly_report_can_write', { p_resident: id });
  const d = await loadMonthly(supabase, r, m);
  const rep = d.report;
  const status = rep?.status ?? 'Not started';
  const locked = rep && rep.status !== 'Draft';
  const boss = profile.role === 'admin' || (levelOf(profile) >= 3 && !groupOf(profile));
  const name = `${r.preferred_name || r.first_name} ${r.last_name}`;
  const program = r.program || r.homes?.program || r.funder || '';
  const late = !['Signed', 'Sent'].includes(status) && today > dueOn(m);
  const due = (k, label) => d.plan?.[k] ? <li>{label}: {fmtDate(d.plan[k])}{d.plan[k] < today ? ' — overdue' : ''}</li> : null;

  return (
    <main className="report-page">
      <p className="no-print small"><Link href={`/residents/${id}`}>← {name}</Link> · <Link href={`/reports/monthly?m=${m}`}>All monthly reports</Link></p>
      <div className="no-print row" style={{ alignItems: 'center', gap: 8 }}>
        <Link className="button secondary small" href={`?m=${shiftMonth(m, -1)}`}>← {monthLabel(shiftMonth(m, -1))}</Link>
        {shiftMonth(m, 1) <= today.slice(0, 7) && <Link className="button secondary small" href={`?m=${shiftMonth(m, 1)}`}>{monthLabel(shiftMonth(m, 1))} →</Link>}
        <PrintButton label="🖨 Print / save as PDF" />
      </div>
      {sp.done === 'save' && <p className="message ok no-print">Draft saved.</p>}
      {sp.done === 'sign' && <p className="message ok no-print">Signed. Print or save it as a PDF and send it to the worker, then record that it was sent.</p>}
      {sp.done === 'sent' && <p className="message ok no-print">Recorded as sent.</p>}
      {sp.done === 'reopen' && <p className="message ok no-print">Reopened as a draft.</p>}
      {!inCareIn(r, m) && <p className="message no-print">{name} was not in care in {monthLabel(m)}.</p>}

      <header style={{ borderBottom: '2px solid #2e5e3e', marginBottom: 10 }}>
        <p className="small muted" style={{ margin: 0 }}>Evergreen Community Care · Monthly progress report{program ? ` · ${program}` : ''}</p>
        <h1 style={{ margin: '2px 0' }}>{name} — {monthLabel(m)}</h1>
        <p className="small" style={{ margin: '0 0 6px' }}>
          {r.date_of_birth ? `Age ${age(r.date_of_birth)} · ` : ''}{r.homes?.name ?? '—'}{r.file_number ? ` · File ${r.file_number}` : ''}
          {r.case_worker_name ? ` · Worker: ${r.case_worker_name}` : ''}{r.funder_contact_name ? ` · Funder contact: ${r.funder_contact_name}` : ''}
          {r.admission_date ? ` · In care since ${fmtDate(r.admission_date)}` : ''}
        </p>
        <p className="small" style={{ margin: '0 0 6px' }}>
          <span className={`badge ${status === 'Sent' ? '' : status === 'Signed' ? '' : late ? 'bad' : 'warn'}`}>{status}</span>
          {rep?.signed_at ? ` Signed by ${rep.signer?.full_name ?? '—'} ${fmtDateTime(rep.signed_at)}.` : ` Due ${fmtDate(dueOn(m))}.`}
          {rep?.sent_on ? ` Sent to ${rep.sent_to} on ${fmtDate(rep.sent_on)}.` : ''}
        </p>
      </header>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>The month at a glance</h2>
        <div className="stats">
          <div className="stat"><strong>{d.inCare}</strong><span>days in care{d.awayDays ? ` (${d.awayDays} away)` : ''}</span></div>
          <div className="stat"><strong>{d.notes.daysWithNote}</strong><span>days with a shift note ({d.notes.count} notes)</span></div>
          <div className={`stat ${d.incidents.critical ? 'warn' : ''}`}><strong>{d.incidents.total}</strong><span>incidents{d.incidents.critical ? ` (${d.incidents.critical} critical)` : ''}</span></div>
          <div className="stat"><strong>{d.school.pct != null ? `${d.school.pct}%` : '—'}</strong><span>school / program attendance</span></div>
          <div className="stat"><strong>{d.meds.pct != null ? `${d.meds.pct}%` : '—'}</strong><span>medication doses given</span></div>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Coordinator’s report</h2>
        {canWrite && !locked ? (
          <form action={saveMonthly} className="stack no-print">
            <input type="hidden" name="resident_id" value={id} /><input type="hidden" name="month" value={m} />
            <label>Summary of the month (required to sign)<textarea name="summary" rows={5} maxLength={4000} defaultValue={rep?.summary ?? ''} placeholder="How the month went overall: settling in, relationships, routines, health, school, family time…" /></label>
            <label>Highlights and progress<textarea name="highlights" rows={3} maxLength={2000} defaultValue={rep?.highlights ?? ''} placeholder="Achievements, steps toward goals, good moments" /></label>
            <label>Concerns<textarea name="concerns" rows={3} maxLength={2000} defaultValue={rep?.concerns ?? ''} placeholder="Behaviour, health, safety, school — and what was done" /></label>
            <label>In their own words (their view of the month)<textarea name="person_view" rows={2} maxLength={2000} defaultValue={rep?.person_view ?? ''} placeholder="Ask them how the month went and what they'd like next month" /></label>
            <label>Plan for next month<textarea name="next_steps" rows={3} maxLength={2000} defaultValue={rep?.next_steps ?? ''} placeholder="Goals to focus on, appointments, meetings, supports needed from the worker" /></label>
            <div className="row" style={{ gap: 8 }}>
              <button name="step" value="save" className="secondary">💾 Save draft</button>
              <button name="step" value="sign">✍️ Sign the report</button>
            </div>
            <p className="muted small">Once signed, the words are locked. A Program Manager or director can reopen it.</p>
          </form>
        ) : null}
        <div className={canWrite && !locked ? 'print-only' : ''}>
          {rep && (rep.summary || rep.highlights || rep.concerns || rep.next_steps || rep.person_view) ? (
            <>
              <Words label="Summary" text={rep.summary} />
              <Words label="Highlights and progress" text={rep.highlights} />
              <Words label="Concerns" text={rep.concerns} />
              <Words label="In their own words" text={rep.person_view} />
              <Words label="Plan for next month" text={rep.next_steps} />
            </>
          ) : <p className="muted">Not written yet.</p>}
        </div>
        {canWrite && rep?.status === 'Signed' && (
          <form action={saveMonthly} className="row small no-print" style={{ gap: 6, marginTop: 8 }}>
            <input type="hidden" name="resident_id" value={id} /><input type="hidden" name="month" value={m} />
            <label style={{ flex: 1 }}>Sent to<input name="sent_to" required maxLength={200} defaultValue={r.case_worker_name || r.funder_contact_name || ''} placeholder="Name, role (e.g. social worker, CLBC facilitator)" /></label>
            <label>On<input type="date" name="sent_on" required defaultValue={today} max={today} /></label>
            <button name="step" value="sent" className="small">📨 Record as sent</button>
          </form>
        )}
        {boss && locked && (
          <form action={saveMonthly} className="no-print" style={{ marginTop: 8 }}>
            <input type="hidden" name="resident_id" value={id} /><input type="hidden" name="month" value={m} />
            <button name="step" value="reopen" className="secondary small">Reopen to change the words</button>
          </form>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Goals</h2>
        {d.goals.length === 0 ? <p className="muted">No active goals. Add goals on the person’s Goals tab.</p> : (
          <table className="wide small">
            <thead><tr><th style={{ textAlign: 'left' }}>Goal</th><th>Area</th><th>Notes this month</th><th style={{ textAlign: 'left' }}>Steps done this month</th></tr></thead>
            <tbody>{d.goals.map((g) => (
              <tr key={g.id}><td>{g.title}{g.status !== 'Active' ? ` (${g.status})` : ''}{g.review_note && g.reviewed_on >= d.start ? <div className="muted">Review: {g.review_note}</div> : null}</td>
                <td>{g.domain ?? '—'}</td><td style={{ textAlign: 'center' }}>{g.notes}</td><td>{g.steps.length ? g.steps.join('; ') : <span className="muted">—</span>}</td></tr>))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Health</h2>
        <p className="small" style={{ margin: '2px 0' }}><strong>Medication:</strong> {d.meds.due ? <>{d.meds.given} of {d.meds.due} doses given · <List obj={d.meds.tally} order={['Given', 'Refused', 'Missed', 'Held', 'Error']} /></> : 'no scheduled medication recorded'}</p>
        <p className="small" style={{ margin: '2px 0' }}><strong>Appointments:</strong> {d.appts.length ? d.appts.map((a, i) => <span key={i}>{i ? '; ' : ''}{fmtDate(a.appt_date)} {a.title}{a.status && a.status !== 'Scheduled' ? ` (${a.status})` : ''}</span>) : <span className="muted">none</span>}</p>
        <p className="small" style={{ margin: '2px 0' }}><strong>Meals:</strong> <List obj={d.notes.meals} order={['Ate all', 'Ate some', 'Refused']} /></p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>School / day program</h2>
        <p className="small" style={{ margin: 0 }}>{d.school.days ? <>{d.school.attended} of {d.school.days} school days attended · <List obj={d.school.tally} order={d.school.order} /></> : <span className="muted">No school days recorded{r.school_or_day_program ? ` (${r.school_or_day_program})` : ''}.</span>}</p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Safety</h2>
        <p className="small" style={{ margin: '2px 0' }}><strong>Incidents:</strong> {d.incidents.total ? <><List obj={d.incidents.byType} />{d.incidents.critical ? ` · ${d.incidents.critical} critical` : ''}{d.incidents.physical ? ` · ${d.incidents.physical} with a physical intervention` : ''}{d.incidents.police ? ` · police involved ${d.incidents.police}` : ''}</> : 'none'}</p>
        {d.incidents.rows.length > 0 && <ul className="small" style={{ margin: '2px 0 4px' }}>{d.incidents.rows.map((i, k) => <li key={k}>{fmtDate(i.occurred_on)} — {i.incident_type}{i.is_critical ? ' (critical)' : ''}</li>)}</ul>}
        <p className="small" style={{ margin: '2px 0' }}><strong>Missing / away without permission:</strong> {d.missing.count ? `${d.missing.count} time(s), about ${d.missing.hours} hours in total` : 'none'}</p>
        <p className="small" style={{ margin: '2px 0' }}><strong>Planned time away:</strong> {d.away.length ? d.away.map((a, i) => <span key={i}>{i ? '; ' : ''}{fmtDate(a.away_from)}–{a.back_on ? fmtDate(a.back_on) : 'not back yet'}{a.reason ? ` (${a.reason})` : ''}</span>) : 'none'}</p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Daily life and wellbeing</h2>
        <p className="small" style={{ margin: '2px 0' }}><strong>Mood in shift notes:</strong> <List obj={d.notes.moods} order={['Happy', 'Calm', 'Anxious', 'Upset', 'Withdrawn']} /></p>
        <p className="small" style={{ margin: '2px 0' }}><strong>How they said they felt (My Voice):</strong> {Object.keys(d.voiceMoods).length ? Object.entries(d.voiceMoods).map(([k, v], i) => <span key={k}>{i ? ' · ' : ''}{VOICE_MOODS[k]?.icon ?? ''} {VOICE_MOODS[k]?.label ?? k} {v}</span>) : <span className="muted">none</span>}</p>
        <p className="small" style={{ margin: '2px 0' }}><strong>Activities:</strong> <List obj={d.notes.activities} /></p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Coming up</h2>
        {d.plan ? <ul className="small" style={{ margin: 0 }}>{due('next_review_on', 'Care plan review')}{due('iep_due_on', 'IEP')}{due('medical_due_on', 'Medical check')}{due('dental_due_on', 'Dental')}{due('eye_due_on', 'Eye exam')}{due('rights_review_due_on', 'Rights review')}</ul> : <p className="muted small">No care plan dates.</p>}
      </section>

      <p className="small muted">Prepared from Evergreen’s daily records. Names of other youth are never included. Confidential — for the person’s worker and funder only.</p>
      <p className="print-only small">Signature: ______________________ &nbsp; Date: ______________</p>
    </main>
  );
}
