// One resident: their details, a form for a new shift note,
// and the timeline of notes (newest first).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { addShiftNote, signShiftNote } from '@/app/actions';
import { age, fmtDate, fmtTime, todayISO, TZ } from '@/lib/options';
import { programsFor } from '@/lib/requirements';
import { levelOf } from '@/lib/levels';
import NoteCard from '@/app/notes/NoteCard';
import { saveNote } from '@/app/notes/actions';
import { shiftNow } from '@/lib/checklist';
import Requirements from './Requirements';
import Consents from './Consents';
import Incidents from './Incidents';
import PrintButton from '@/app/PrintButton';
import Mar from './Mar';
import Goals from './Goals';
import Plan from './Plan';
import FormsTab from './Forms';
import Logs from './Logs';
import Money from './Money';
import Documents from './Documents';
import Messages from './Messages';
import EntryList from '@/app/components/EntryList';
import Abbr from '@/app/components/Abbr';
import WorkerTab from './WorkerTab';
import School from './School';
import Away from './Away';

const TABS = [
  { key: 'overview', label: 'Overview', family: true },
  { key: 'notes', label: 'Daily notes', family: true },
  { key: 'mar', label: 'Medications' },
  { key: 'plan', label: 'Plan' },
  { key: 'forms', label: 'Forms' },
  { key: 'goals', label: 'Goals', family: true },
  { key: 'logs', label: 'Logs' },
  { key: 'school', label: '🎒 School' },
  { key: 'away', label: '🏖 Away' },
  { key: 'money', label: 'Money' },
  { key: 'incidents', label: 'Incidents' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'consents', label: 'Consents' },
  { key: 'documents', label: 'Documents' },
  { key: 'messages', label: 'Messages', family: true },
  { key: 'worker', label: 'Social worker', workers: true },
  { key: 'all', label: 'Full file (print)' },
  { key: 'access', label: 'Who opened', leaders: true },
];
const TAB_NAMES = Object.fromEntries(TABS.map((t) => [t.key, t.label]));

function Fact({ label, value }) {
  if (!value) return null;
  return (<><dt>{label}</dt><dd>{value}</dd></>);
}

export default async function ResidentPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab ?? 'overview';
  const { supabase, user, profile } = await requireUser();
  const isStaff = ['admin', 'manager', 'staff'].includes(profile.role);
  const isAdmin = profile.role === 'admin';

  const canEdit = ['admin', 'manager'].includes(profile.role);
  const canEditResident = profile.role === 'admin' || levelOf(profile) >= 2;
  // Staff read the full record (by their access level). Families get only a safe card of their own
  // family member: name, status and house (supabase/family-safe-resident.sql).
  let resident;
  if (isStaff) {
    ({ data: resident } = await supabase.from('residents').select('*, homes(id, name, program)').eq('id', id).maybeSingle());
  } else {
    const { data: cards } = await supabase.rpc('family_residents');
    const c = (cards ?? []).find((r) => r.id === id);
    resident = c ? { id: c.id, first_name: c.first_name, last_name: c.last_name, preferred_name: c.preferred_name,
      status: c.status, home_id: c.home_id, homes: { id: c.home_id, name: c.home_name } } : null;
  }

  // Not allowed to see them = looks the same as not existing.
  if (!resident) notFound();

  // Who opened this file (supabase/resident-file-views.sql): recorded for every view, read by the PM and above.
  const canSeeLog = isAdmin || (levelOf(profile) >= 3 && !profile.staff_group);
  const canWorkers = isAdmin || (levelOf(profile) >= 2 && !profile.staff_group && isStaff); // Social worker tab (Nov 21)
  if (tab !== 'access') await supabase.rpc('log_resident_view', { rid: id, t: TAB_NAMES[tab] ? tab : 'overview' });
  const { data: fileLog } = canSeeLog && tab === 'access' ? await supabase.rpc('resident_file_log', { rid: id, lim: 500 }) : { data: null };

  const { count: unreadMsgs } = await supabase.from('messages').select('id', { count: 'exact', head: true })
    .eq('resident_id', id).is('read_at', null)
    [isStaff ? 'eq' : 'neq']('sender_role', 'family');

  const { data: shared } = isStaff ? { data: null } : await supabase.from('entries')
    .select('*').eq('resident_id', id).eq('share_with_family', true)
    .order('entry_date', { ascending: false }).limit(30);

  const { data: appts } = await supabase
    .from('appointments')
    .select('id, title, category, appt_date, start_time, location')
    .eq('resident_id', id).gte('appt_date', todayISO()).neq('status', 'Cancelled')
    .order('appt_date').order('start_time').limit(5);

  // 🔎 Missing: an open missing log shows as a red banner; otherwise staff get the Report missing button.
  const { data: missingNow } = isStaff ? await supabase.from('missing_episodes').select('id, status, started_at')
    .eq('resident_id', id).neq('status', 'Closed').order('started_at', { ascending: false }).limit(1).maybeSingle() : { data: null };

  const { data: activeGoals } = isStaff && tab === 'notes'
    ? await supabase.from('goals').select('id, title').eq('resident_id', id).eq('status', 'Active').order('created_at')
    : { data: [] };
  const { data: notes } = await supabase
    .from('shift_notes')
    .select('id, note_date, shift, mood, meals, activities, note, share_with_family, goal_ids, signed_at, author_id, written_offline_at, profiles(full_name)')
    .eq('resident_id', id)
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <main>
      {isStaff && resident.homes && (
        <p className="small"><Link href={`/homes/${resident.homes.id}`}>← {resident.homes.name}</Link></p>
      )}
      <div className="title-row">
        <h1>
          {resident.first_name} {resident.last_name}
          {resident.preferred_name && <span className="muted"> ("{resident.preferred_name}")</span>}
        </h1>
        {canEdit && <Link className="button secondary" href={`/residents/${id}/edit`}>Edit profile</Link>}
      </div>
      <p className="muted">
        {resident.homes?.name} · {resident.status}
        {resident.care_type && ` · ${resident.care_type}`}
        {resident.date_of_birth && ` · age ${age(resident.date_of_birth)}`}
        {resident.admission_date && ` · admitted ${fmtDate(resident.admission_date)}`}
      </p>
      {missingNow && (
        <p className="miss-banner no-print"><Link href={`/missing/${missingNow.id}`}>
          {missingNow.status === 'Missing' ? `🔎 MISSING since ${fmtTime(new Date(missingNow.started_at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }))} — open the missing log →` : '✅ Back — finish the missing log and debrief →'}
        </Link></p>
      )}
      {isStaff && !missingNow && resident.status === 'active' && (
        <p className="no-print" style={{ margin: '0 0 8px' }}><Link className="button miss-go small-btn" href={`/missing/new?resident=${id}`}>🔎 Report missing</Link></p>
      )}
      {isStaff && resident.allergies && (
        <p className="alert">Allergies: {resident.allergies}</p>
      )}

      <nav className="tabs-bar no-print">
        {TABS.filter((t) => (isStaff || t.family) && (!t.leaders || canSeeLog) && (!t.workers || canWorkers)).map((t) => (
          <Link key={t.key} href={`/residents/${id}?tab=${t.key}`} className={tab === t.key ? 'on' : ''}>
            {t.label}{t.key === 'messages' && unreadMsgs > 0 && <span className="badge bad"> {unreadMsgs}</span>}
          </Link>
        ))}
      </nav>
      {tab === 'all' && <p className="muted small print-only">Full resident file printed {new Date().toLocaleString('en-CA', { timeZone: TZ })}</p>}

      {(tab === 'overview' || tab === 'all') && (
        <section>
          {tab === 'all' && <h2>Overview</h2>}
      {isStaff && (
            <details className="card" open={tab === 'all'}>
              <summary><strong>Profile</strong> <span className="muted small">— contacts, health, funding</span></summary>
              <dl className="facts">
                <Fact label="Funder" value={[resident.funder, resident.file_number && `File ${resident.file_number}`].filter(Boolean).join(' · ')} />
                <Fact label="Social worker / facilitator" value={[resident.case_worker_name, resident.case_worker_phone, resident.case_worker_email].filter(Boolean).join(' · ')} />
                <Fact label="Guardian" value={[resident.guardian_name, resident.guardian_relationship, resident.guardian_phone, resident.guardian_email].filter(Boolean).join(' · ')} />
                <Fact label="Funder contact" value={[resident.funder_contact_name, resident.funder_contact_email].filter(Boolean).join(' · ')} />
                <Fact label="Emergency contact" value={[resident.emergency_contact_name, resident.emergency_contact_phone].filter(Boolean).join(' · ')} />
                <Fact label="PHN" value={resident.phn} />
                <Fact label="Family doctor" value={[resident.doctor_name, resident.doctor_phone].filter(Boolean).join(' · ')} />
                <Fact label="Diagnoses" value={resident.diagnoses} />
                <Fact label="Medications" value={resident.medications_summary} />
                <Fact label="Dietary needs" value={resident.dietary_needs} />
                <Fact label="School / day program" value={resident.school_or_day_program} />
                <Fact label="Behaviour support" value={resident.behaviour_support_notes} />
                <Fact label="Care plan review" value={resident.care_plan_review_date && fmtDate(resident.care_plan_review_date)} />
                <Fact label="Notes" value={resident.profile_notes} />
              </dl>
            </details>
          )}

          {appts?.length > 0 && (
            <>
              <h2>Upcoming</h2>
              <ul className="agenda">
                {appts.map((a) => (
                  <li key={a.id}>
                    <span className="when">{fmtDate(a.appt_date)}{a.start_time && ` · ${fmtTime(a.start_time)}`}</span>
                    <span><strong>{a.title}</strong><span className="muted small"> · {a.category}{a.location && ` · ${a.location}`}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!isStaff && (
            <>
              <h2>Updates from the team</h2>
              <EntryList entries={shared} empty="No shared updates yet." />
            </>
          )}
          {isStaff && resident.homes && (
            <p className="small">
              <Link href={`/calendar?home=${resident.homes.id}&resident=${id}`}>+ Add an appointment for {resident.preferred_name || resident.first_name}</Link>
            </p>
          )}

        </section>
      )}

      {(tab === 'notes' || tab === 'all') && (
        <section>
          {tab === 'all' && <h2>Daily notes</h2>}
      {isStaff && (() => {
        const myDraft = (notes ?? []).find((n) => !n.signed_at && n.author_id === user.id);
        return (
          <section className="card">
            <h2 style={{ marginTop: 0 }}>{myDraft ? 'Finish your draft note' : 'New daily note'}</h2>
            <NoteCard resident={resident} draft={myDraft} shift={shiftNow(null).shift} day={todayISO()} homeId={resident.home_id}
              action={saveNote} returnTo="resident" justSaved={sp.saved === resident.id} goals={activeGoals} />
            <p className="muted small">Signed notes are locked and can’t be edited. Drafts can be changed until you sign. <Link href={`/notes?home=${resident.home_id}`}>Everyone at the house on one screen →</Link></p>
          </section>
        );
      })()}

      <h2>Notes</h2>
      {notes?.length === 0 && <p className="muted">No notes yet.</p>}
      <ul className="timeline">
        {notes?.map((n) => (
          <li key={n.id} className={n.signed_at ? '' : 'draft'}>
            <div className="meta">
              {n.note_date} · {n.shift} shift · {n.profiles?.full_name ?? 'Staff'}
              {n.signed_at
                ? <span className="badge">Signed {new Date(n.signed_at).toLocaleString('en-CA', { timeZone: TZ })}</span>
                : <span className="badge warn">Draft</span>}
              {isStaff && n.share_with_family && <span className="badge">Shared with family</span>}
              {isStaff && n.written_offline_at && <span className="badge" title="Written while the house internet was down; uploaded later">📴 Written offline</span>}
            </div>
            {(n.mood || n.meals || n.activities) && (
              <div className="muted small">
                {[n.mood && `Mood: ${n.mood}`, n.meals && `Meals: ${n.meals}`, n.activities && `Activities: ${n.activities}`]
                  .filter(Boolean).join(' · ')}
              </div>
            )}
            <p>{n.note}</p>
            {!n.signed_at && n.author_id === user.id && (
              <form action={signShiftNote}>
                <input type="hidden" name="note_id" value={n.id} />
                <input type="hidden" name="resident_id" value={resident.id} />
                <button className="secondary">Sign now</button>
              </form>
            )}
          </li>
        ))}
      </ul>
        </section>
      )}

      {isStaff && (tab === 'mar' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">Medications (<Abbr t="MAR" />)</h2>}
          <Mar supabase={supabase} resident={resident} canEdit={canEdit} date={sp.mdate} userId={user.id} />
        </>
      )}

      {isStaff && (tab === 'plan' || tab === 'all') && (
        <section>
          {tab === 'all' && <h2 className="page-break">Plan</h2>}
          {tab === 'plan' && sp.ok && <p className="message ok">{sp.ok}</p>}
          {tab === 'plan' && sp.error && <p className="message error">{sp.error}</p>}
          <Plan supabase={supabase} resident={resident} canEdit={canEditResident} isStaff={isStaff} month={sp.month} />
        </section>
      )}

      {isStaff && tab === 'forms' && <FormsTab supabase={supabase} resident={resident} />}

      {(tab === 'goals' || (isStaff && tab === 'all')) && (
        <>
          {tab === 'all' && <h2 className="page-break">Goals</h2>}
          <Goals supabase={supabase} resident={resident} canEdit={canEdit} isStaff={isStaff} isAdmin={isAdmin} />
        </>
      )}

      {isStaff && (tab === 'logs' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">Logs</h2>}
          <Logs supabase={supabase} resident={resident} type={sp.type} isAdmin={isAdmin} />
        </>
      )}

      {isStaff && tab === 'away' && <Away supabase={supabase} resident={resident} msg={sp} />}
      {isStaff && (tab === 'school' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">School</h2>}
          <School supabase={supabase} resident={resident} canManage={canEditResident} print={tab === 'all'} />
        </>
      )}

      {isStaff && (tab === 'money' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">Money</h2>}
          <Money supabase={supabase} resident={resident} isAdmin={isAdmin} />
        </>
      )}

      {isStaff && tab === 'documents' && <Documents supabase={supabase} resident={resident} canEdit={canEdit} />}

      {canSeeLog && tab === 'access' && (
        <section>
          <h2>Who opened this file</h2>
          <p className="muted small">Every time someone opens this file it is recorded: who, when and which part (once per 10 minutes for the same part). Seen by the Program Manager for the house, directors, the CEO and the Administrator. It can't be changed or deleted.</p>
          {(fileLog ?? []).length === 0 ? <p className="card muted">No views recorded yet.</p> : (
            <table>
              <thead><tr><th>When</th><th>Who</th><th>Access</th><th>Part of the file</th></tr></thead>
              <tbody>{fileLog.map((v, i) => (
                <tr key={i}><td className="small">{new Date(v.viewed_at).toLocaleString('en-CA', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td>{v.full_name}</td><td className="small">{v.access}</td><td className="small">{TAB_NAMES[v.tab] ?? v.tab}{v.tab === 'all' ? ' 🖨' : ''}</td></tr>))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {tab === 'messages' && <Messages supabase={supabase} resident={resident} user={user} isFamily={!isStaff} />}
      {tab === 'worker' && canWorkers && <WorkerTab supabase={supabase} resident={resident} user={user} msg={{ ok: sp.ok }} />}

      {isStaff && (tab === 'requirements' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">Requirements</h2>}
          <Requirements supabase={supabase} resident={resident} />
        </>
      )}

      {isStaff && (tab === 'consents' || tab === 'all') && (
        <section>
          {tab === 'all' && <h2 className="page-break">Consents</h2>}
          <Consents supabase={supabase} resident={resident} canEdit={canEditResident} />
        </section>
      )}

      {isStaff && (tab === 'incidents' || tab === 'all') && (
        <>
          {tab === 'all' && <h2 className="page-break">Incidents</h2>}
          <Incidents supabase={supabase} resident={resident} program={programsFor(resident)[0]?.key ?? 'mcfd'} cls={sp.class} openNew={sp.new === '1'} msg={{ ok: sp.ok, error: sp.error }} lead={levelOf(profile) >= 2 || profile.role === 'admin'} />
        </>
      )}

      {tab === 'all' && (
        <p className="no-print"><PrintButton label="Print full file" /></p>
      )}
      {isStaff && <p className="no-print small"><Link href={`/residents/${id}/report`}>📄 Monthly funder report</Link></p>}
    </main>
  );
}
