// 🎒 School today: every enrolled youth in my house(s), one tap per youth for today (or another day).
// Staff of the house record; the PC follows up. supabase/school-tracker.sql
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { groupOf } from '@/lib/levels';
import { fmtDate, todayISO, addDaysISO } from '@/lib/options';
import { STATUSES, STATUS, ENROLLED, isSchoolDay, summarize, schoolYearStart } from '@/lib/school';
import { recordDay } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'School today · Evergreen' };

const QUICK = ['Attended', 'Late', 'Absent – sick', 'Absent – excused', 'Absent – unexcused', 'Suspended', 'No school'];

export default async function SchoolToday({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (groupOf(profile)) redirect('/?error=' + encodeURIComponent('School records are for house staff and managers.'));
  const today = todayISO();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? '') && sp.d <= today ? sp.d : today;
  const yearStart = schoolYearStart(today);

  const [{ data: schools }, { data: rows }] = await Promise.all([
    supabase.from('resident_school').select('*, residents!inner(id, first_name, last_name, preferred_name, status, homes(name))').neq('residents.status', 'discharged'),
    supabase.from('school_days').select('resident_id, day, status, note').gte('day', yearStart),
  ]);
  const enrolled = (schools ?? []).filter((s) => ENROLLED.includes(s.school_type)).sort((a, b) => (a.residents.homes?.name ?? '').localeCompare(b.residents.homes?.name ?? '') || a.residents.first_name.localeCompare(b.residents.first_name));
  const byRes = {};
  for (const r of rows ?? []) (byRes[r.resident_id] ??= {})[r.day] = r;
  const due = enrolled.filter((s) => isSchoolDay(s, day));
  const notDone = due.filter((s) => !byRes[s.resident_id]?.[day]).length;
  const back = `/school?d=${day}`;

  return (
    <main>
      <p className="small no-print"><Link href="/">← Home</Link></p>
      <h1>🎒 School today</h1>
      <p className="small no-print" style={{ marginTop: 0 }}><a href="/downloads">⬇ Excel download of attendance</a></p>
      {sp.ok && <p className="ok">{sp.ok}</p>}
      {sp.error && <p className="error">{sp.error}</p>}
      <form className="row no-print" style={{ gap: 8, alignItems: 'flex-end' }}>
        <label>Day<input type="date" name="d" defaultValue={day} max={today} /></label>
        <button className="secondary">Show</button>
        <Link href={`/school?d=${addDaysISO(day, -1)}`} className="small">← Previous day</Link>
        {day < today && <Link href={`/school?d=${addDaysISO(day, 1)}`} className="small">Next day →</Link>}
      </form>
      <p className="muted">{fmtDate(day)} · {due.length ? (notDone ? <strong>{notDone} of {due.length} not recorded yet</strong> : '✅ All recorded') : 'No school day for anyone on this day.'}</p>

      {!enrolled.length && <p className="card muted">No youth have school details yet. Open a youth’s file → 🎒 School to add their school (the Program Coordinator does this).</p>}

      {due.map((s) => {
        const r = s.residents;
        const rec = byRes[r.id]?.[day];
        const year = summarize(Object.values(byRes[r.id] ?? {}));
        return (
          <article key={r.id} className="card">
            <p style={{ marginTop: 0 }}>
              <strong><Link href={`/residents/${r.id}?tab=school`}>{r.preferred_name || r.first_name} {r.last_name?.[0]}.</Link></strong>
              <span className="small muted"> · {r.homes?.name} · {s.school_name ?? s.school_type}{s.start_time ? ` · ${s.start_time.slice(0, 5)}` : ''}{year.pct !== null ? ` · ${year.pct}% this year` : ''}</span>
              {rec && <> · <span className={`badge ${STATUS[rec.status]?.tone === 'bad' ? 'bad' : STATUS[rec.status]?.tone === 'warn' ? 'warn' : ''}`}>{STATUS[rec.status]?.icon} {rec.status}</span></>}
            </p>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {QUICK.map((k) => (
                <form key={k} action={recordDay}>
                  <input type="hidden" name="resident_id" value={r.id} />
                  <input type="hidden" name="day" value={day} />
                  <input type="hidden" name="status" value={k} />
                  <input type="hidden" name="quick" value="1" />
                  <input type="hidden" name="back" value={back} />
                  <button className={rec?.status === k ? '' : 'secondary'} title={k}>{STATUS[k].icon} {STATUS[k].short}</button>
                </form>
              ))}
            </div>
            {rec && ['Suspended', 'Absent – unexcused'].includes(rec.status) && !rec.note && (
              <p className="small" style={{ marginBottom: 0 }}>⚠️ Add a note about what happened in <Link href={`/residents/${r.id}?tab=school`}>their School tab</Link>.</p>
            )}
          </article>
        );
      })}
      <p className="small muted">Tap what happened. Tapping a different button changes it. A suspension, or 3 unexcused absences in 10 school days, tells the Program Coordinator.</p>
      <details className="small muted"><summary>What the buttons mean</summary><ul>{STATUSES.map((s) => <li key={s.key}>{s.icon} {s.short} = {s.key}</li>)}</ul></details>
    </main>
  );
}
