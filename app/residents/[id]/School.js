// 🎒 "School" tab: school details, attendance (this school year and recent days), report cards / IEPs.
import { fmtDate, todayISO, addDaysISO } from '@/lib/options';
import { STATUSES, STATUS, SCHOOL_TYPES, ENROLLED, summarize, recentSchoolDays, schoolYearStart, isSchoolDay } from '@/lib/school';
import { saveSchool, recordDay } from '@/app/school/actions';
import DocUpload from '@/app/components/DocUpload';

const SCHOOL_DOC = 'School / day program';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default async function School({ supabase, resident, canManage, print = false }) {
  const today = todayISO();
  const yearStart = schoolYearStart(today);
  const [{ data: school }, { data: rows }, { data: reports }] = await Promise.all([
    supabase.from('resident_school').select('*').eq('resident_id', resident.id).maybeSingle(),
    supabase.from('school_days').select('day, status, note, recorded_by, profiles:recorded_by(full_name)').eq('resident_id', resident.id).gte('day', yearStart).order('day', { ascending: false }),
    supabase.from('documents').select('id, title, file_path, created_at').eq('resident_id', resident.id).eq('category', SCHOOL_DOC).order('created_at', { ascending: false }),
  ]);
  const urls = {};
  if ((reports ?? []).length) {
    const { data: signed } = await supabase.storage.from('documents').createSignedUrls(reports.map((r) => r.file_path), 3600);
    for (const x of signed ?? []) if (x.signedUrl) urls[x.path] = x.signedUrl;
  }
  const byDay = Object.fromEntries((rows ?? []).map((r) => [r.day, r]));
  const year = summarize(rows);
  const last30 = summarize((rows ?? []).filter((r) => r.day >= addDaysISO(today, -30)));
  const recent = school ? recentSchoolDays(school, 15, today) : [];
  const missing = recent.filter((d) => !byDay[d]).length;
  const enrolled = school && ENROLLED.includes(school.school_type);
  const tone = (p) => (p === null ? '' : p >= 90 ? '' : p >= 80 ? 'warn' : 'bad');
  const name = resident.preferred_name || resident.first_name;

  return (
    <section>
      {!print && <p className="muted small">School matters for every youth in care. Record each school day (or use 🎒 School today for the whole house). A suspension, or 3 unexcused absences in 10 school days, tells the PC to follow up and let the social worker know.</p>}

      {enrolled && (
        <div className="stats">
          <div className={`stat ${tone(year.pct)}`}><strong>{year.pct === null ? '—' : `${year.pct}%`}</strong><span>attendance this school year ({year.days} days)</span></div>
          <div className={`stat ${tone(last30.pct)}`}><strong>{last30.pct === null ? '—' : `${last30.pct}%`}</strong><span>last 30 days</span></div>
          <div className={`stat ${year.unexcused ? 'bad' : ''}`}><strong>{year.unexcused}</strong><span>unexcused absences</span></div>
          <div className={`stat ${year.suspended ? 'bad' : ''}`}><strong>{year.suspended}</strong><span>days suspended</span></div>
          <div className={`stat ${year.late ? 'warn' : ''}`}><strong>{year.late}</strong><span>late / left early</span></div>
          {!print && <div className={`stat ${missing ? 'warn' : ''}`}><strong>{missing}</strong><span>of the last 15 school days not recorded</span></div>}
        </div>
      )}

      {/* School details */}
      <details className="card" open={!school || print}>
        <summary><strong>🏫 {school ? `${school.school_type}${school.school_name ? `: ${school.school_name}` : ''}${school.grade ? ` · Grade ${school.grade}` : ''}` : 'School details (not filled in yet)'}</strong></summary>
        {school && (
          <dl className="facts">
            {school.enrolled_on && <><dt>Enrolled</dt><dd>{fmtDate(school.enrolled_on)}</dd></>}
            <dt>School days</dt><dd>{school.school_days.replaceAll(',', ', ')}{school.start_time ? ` · ${school.start_time.slice(0, 5)}–${school.end_time?.slice(0, 5) ?? ''}` : ''}</dd>
            {school.transport && <><dt>Getting there</dt><dd>{school.transport}</dd></>}
            <dt>IEP</dt><dd>{school.iep ? `Yes${school.iep_review_on ? ` · review ${fmtDate(school.iep_review_on)}` : ''}` : 'No'}</dd>
            {school.contact_name && <><dt>School contact</dt><dd>{school.contact_name}{school.contact_role ? ` (${school.contact_role})` : ''}{school.contact_phone ? ` · ${school.contact_phone}` : ''}{school.contact_email ? ` · ${school.contact_email}` : ''}</dd></>}
            {school.notes && <><dt>Notes</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{school.notes}</dd></>}
          </dl>
        )}
        {canManage && !print && (
          <form action={saveSchool} className="no-print">
            <input type="hidden" name="resident_id" value={resident.id} />
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>Type<select name="school_type" defaultValue={school?.school_type ?? 'School'}>{SCHOOL_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label>School or program<input name="school_name" defaultValue={school?.school_name ?? resident.school_or_day_program ?? ''} /></label>
              <label>Grade<input name="grade" defaultValue={school?.grade ?? ''} style={{ maxWidth: 80 }} /></label>
              <label>Enrolled on<input type="date" name="enrolled_on" defaultValue={school?.enrolled_on ?? ''} /></label>
            </div>
            <fieldset style={{ border: 0, padding: 0 }}><legend className="small">School days</legend>
              {DAYS.map((d) => <label key={d} style={{ display: 'inline-block', marginRight: 10, fontWeight: 400 }}><input type="checkbox" name={`day_${d}`} defaultChecked={String(school?.school_days ?? 'Mon,Tue,Wed,Thu,Fri').split(',').includes(d)} /> {d}</label>)}
            </fieldset>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>Starts<input type="time" name="start_time" defaultValue={school?.start_time?.slice(0, 5) ?? ''} /></label>
              <label>Ends<input type="time" name="end_time" defaultValue={school?.end_time?.slice(0, 5) ?? ''} /></label>
              <label>Getting there<input name="transport" placeholder="Bus 12, staff drive, walks…" defaultValue={school?.transport ?? ''} /></label>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="iep" defaultChecked={!!school?.iep} /> Has an IEP (Individual Education Plan)</label>
              <label>IEP review date<input type="date" name="iep_review_on" defaultValue={school?.iep_review_on ?? ''} /></label>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>School contact<input name="contact_name" defaultValue={school?.contact_name ?? ''} /></label>
              <label>Role<input name="contact_role" placeholder="Counsellor, teacher, principal…" defaultValue={school?.contact_role ?? ''} /></label>
              <label>Phone<input name="contact_phone" defaultValue={school?.contact_phone ?? ''} /></label>
              <label>Email<input type="email" name="contact_email" defaultValue={school?.contact_email ?? ''} /></label>
            </div>
            <label>Notes (supports, goals, what helps)<textarea name="notes" rows={2} defaultValue={school?.notes ?? ''} /></label>
            <button>Save school details</button>
          </form>
        )}
        {!canManage && !school && !print && <p className="small muted">The house’s Program Coordinator fills this in.</p>}
      </details>

      {/* Record a day */}
      {enrolled && !print && (
        <form action={recordDay} className="card no-print">
          <input type="hidden" name="resident_id" value={resident.id} />
          <h3 style={{ marginTop: 0 }}>Record a school day</h3>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label>Day<input type="date" name="day" defaultValue={today} max={today} /></label>
            <label>What happened<select name="status" defaultValue="Attended">{STATUSES.map((s) => <option key={s.key} value={s.key}>{s.icon} {s.key}</option>)}</select></label>
            <label style={{ flex: 1, minWidth: 200 }}>Note (needed for skipped, suspended or left early)<input name="note" maxLength={1000} /></label>
            <button>Save</button>
          </div>
        </form>
      )}

      {/* Recent school days */}
      {enrolled && (
        <>
          <h3>Recent school days</h3>
          <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>Day</th><th>What happened</th><th>Note</th><th>Recorded by</th></tr></thead>
            <tbody>{(print ? (rows ?? []).map((r) => r.day) : recent).map((d) => {
              const r = byDay[d];
              return (
                <tr key={d}>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtDate(d)}</td>
                  <td>{r ? <span className={`badge ${STATUS[r.status]?.tone === 'bad' ? 'bad' : STATUS[r.status]?.tone === 'warn' ? 'warn' : ''}`}>{STATUS[r.status]?.icon} {r.status}</span> : <span className="muted small">{isSchoolDay(school, d) ? 'Not recorded' : '—'}</span>}</td>
                  <td className="small">{r?.note ?? ''}</td>
                  <td className="small muted">{r?.profiles?.full_name ?? ''}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        </>
      )}

      {/* Report cards, IEPs, letters (kept in the resident's Documents, category "School / day program") */}
      <h3>📄 Report cards, IEPs and school letters</h3>
      {!(reports ?? []).length ? <p className="muted small">Nothing uploaded yet.</p> : (
        <ul>{reports.map((r) => (
          <li key={r.id}>{urls[r.file_path] ? <a href={urls[r.file_path]} target="_blank" rel="noreferrer">{r.title}</a> : r.title}
            <span className="small muted"> · {fmtDate(r.created_at.slice(0, 10))}</span></li>
        ))}</ul>
      )}
      {!print && <div className="no-print"><p className="small muted">Name the file clearly, e.g. “Report card – Term 1 2026–27” or “IEP – Oct 2026”.</p><DocUpload homeId={resident.home_id} residentId={resident.id} categories={[SCHOOL_DOC]} /></div>}
      {!print && enrolled && <p className="small muted">For a planning meeting: use <strong>Full file (print)</strong>, which includes this school summary for {name}.</p>}
    </section>
  );
}
