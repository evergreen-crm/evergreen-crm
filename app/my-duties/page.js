// 🗓 My duty calendar: everything my role must do — every shift, week, month, quarter and year — with the next due
// date, where to do it and what proof to keep, plus a 12-month roadmap. Built from the duty register (the same
// duties the nightly duty engine turns into to-do tasks), so it never disagrees with My to-do. ?role= looks at
// another role (everyone can see what every role does); ?print=1 is the version for the binder.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { todayISO, fmtDate } from '@/lib/options';
import { adminKey, createAdminClient } from '@/lib/supabase/admin';
import { ENTRY_TYPES } from '@/lib/entries';
import { DUTY_ROLES, BUCKETS, dutyRoleOf, bucketOf, nextDue, whenWords, roadmap } from '@/lib/dutyCalendar';
import PrintButton from '@/app/PrintButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My duty calendar · Evergreen' };

export default async function MyDuties({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const mine = dutyRoleOf(profile, levelOf(profile), groupOf(profile));
  const role = DUTY_ROLES.some((r) => r.key === sp.role) ? sp.role : mine;
  const roleName = DUTY_ROLES.find((r) => r.key === role)?.label;
  const today = todayISO();

  const db = adminKey() ? createAdminClient() : supabase; // the register is policy, not personal data
  const [{ data: duties, error }, { data: open }] = await Promise.all([
    db.from('duties').select('id, duty_code, title, owner_role, trigger_kind, schedule, schedule_param, event_key, within_hours, remind_days, safety_critical, proof, source_doc, form_kind')
      .eq('active', true).eq('owner_role', role).order('title'),
    supabase.from('action_items').select('id, title, due_date, link, duty_id').eq('owner_id', profile.id).in('status', ['Open', 'In progress']).not('duty_id', 'is', null),
  ]);
  // Roles whose duties come to me today (empty roles above mine, leave, or a cover).
  const others = DUTY_ROLES.filter((r) => r.key !== mine && r.key !== 'support_worker');
  const whoRows = await Promise.all(others.map(async (r) => ({ r, w: (await supabase.rpc('duty_who', { p_role: r.key, p_home: profile.home_id ?? null })).data?.[0] })));
  // Plus any cover set for me by name (a manager covering a house role is not tied to one house).
  const { data: myCovers } = await supabase.from('duty_covers').select('owner_role, reason, ends_on, home:home_id(name), away:instead_of(full_name)')
    .eq('covered_by', profile.id).is('ended_at', null).lte('starts_on', today);
  const covering = whoRows.filter((x) => x.w?.profile_id === profile.id);
  for (const c of (myCovers ?? []).filter((c) => !c.ends_on || c.ends_on >= today)) {
    if (covering.some((x) => x.r.key === c.owner_role) || c.owner_role === mine) continue;
    const r = DUTY_ROLES.find((d) => d.key === c.owner_role);
    if (r) covering.push({ r, w: { how: `covering${c.away?.full_name ? ` for ${c.away.full_name}` : ''}${c.home?.name ? ` at ${c.home.name}` : ''}${c.ends_on ? ` until ${fmtDate(c.ends_on)}` : ''}` } });
  }
  const openBy = {};
  for (const a of open ?? []) (openBy[a.duty_id] ??= []).push(a);
  const list = (duties ?? []).map((d) => ({ ...d, bucket: bucketOf(d), due: nextDue(d, today), form: d.form_kind && ENTRY_TYPES[d.form_kind] ? `/forms/${d.form_kind}` : null }));
  const months = roadmap(list, today);
  const thisWeek = list.filter((d) => d.due && d.due <= addDays(today, 7)).sort((a, b) => a.due.localeCompare(b.due));

  const Row = ({ d, print }) => (
    <tr>
      <td>{d.safety_critical && <span title="Safety-critical">⭐ </span>}{d.title}{!print && openBy[d.id] && <div className="small"><Link href="/todo">✅ In your to-do now{openBy[d.id][0].due_date ? ` · due ${fmtDate(openBy[d.id][0].due_date)}` : ''}</Link></div>}</td>
      <td className="small">{whenWords(d)}{d.due && <div><strong>Next: {fmtDate(d.due)}</strong></div>}</td>
      <td className="small">{d.form ? (print ? `Form: ${ENTRY_TYPES[d.form_kind].label}` : <Link href={d.form}>📝 {ENTRY_TYPES[d.form_kind].label}</Link>) : d.bucket === 'shift' ? (print ? 'Shift checklist' : <Link href="/checklist">✅ Shift checklist</Link>) : (print ? 'My to-do' : <Link href="/todo">My to-do</Link>)}
        {d.proof && <div className="muted">Proof: {d.proof}</div>}</td>
    </tr>
  );

  const sections = BUCKETS.map((b) => ({ ...b, items: list.filter((d) => d.bucket === b.key) })).filter((b) => b.items.length);

  if (sp.print) {
    return (
      <main>
        <p className="no-print small"><Link href={`/my-duties?role=${role}`}>← Back</Link> · <PrintButton /></p>
        <h1>🗓 Duty calendar · {roleName}</h1>
        <p className="small">Evergreen Community Care · printed {fmtDate(today)} · {list.length} duties. ⭐ = safety-critical. Each duty also appears in My to-do before it is due.</p>
        {sections.map((b) => (
          <section key={b.key} style={{ breakInside: 'avoid-page' }}>
            <h2>{b.icon} {b.label}</h2>
            <table className="small"><thead><tr><th>Duty</th><th>When</th><th>Where / proof</th></tr></thead>
              <tbody>{b.items.map((d) => <Row key={d.id} d={d} print />)}</tbody></table>
          </section>
        ))}
      </main>
    );
  }

  return (
    <main>
      <h1>🗓 My duty calendar</h1>
      <p className="muted">Everything a <strong>{roleName}</strong> does, and when. Each duty also comes to <Link href="/todo">My to-do</Link> and <Link href="/my-week">My Week</Link> before it is due, so nothing is forgotten.</p>
      {error && <p className="message error">The duty register could not be read: {error.message}</p>}
      {covering.length > 0 && (
        <p className="message">🔁 <strong>You also get these roles’ duties now:</strong> {covering.map((x, i) => <span key={x.r.key}>{i > 0 && ' · '}<Link href={`/my-duties?role=${x.r.key}`}>{x.r.label}</Link> <span className="muted small">({x.w.how})</span></span>)}. <Link href="/duty-cover">Who covers what →</Link></p>
      )}

      <form className="row no-print" style={{ gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
        <label>Role<select name="role" defaultValue={role}>{DUTY_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}{r.key === mine ? ' (me)' : ''}</option>)}</select></label>
        <button className="secondary">Show</button>
        <Link href={`/my-duties?role=${role}&print=1`} className="small">🖨 Printable version</Link>
      </form>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>🧠 How you won’t forget</h2>
        <ol className="small" style={{ margin: 0 }}>
          <li><strong>Every shift:</strong> the <Link href="/checklist">shift checklist</Link> lists the duties; you tick them and sign.</li>
          <li><strong>Every week, month, quarter and year:</strong> the portal puts the duty in <Link href="/todo">My to-do</Link> ahead of time (4 days for weekly, a week for monthly, two weeks for quarterly, a month for yearly) and sends a reminder.</li>
          <li><strong>Monday:</strong> <Link href="/my-week">My Week</Link> shows the whole week; overdue items turn 🔴 and your supervisor sees them too.</li>
          <li><strong>Something happens</strong> (an admission, an incident, a new hire): the task is made for you at once with its deadline.</li>
          <li><strong>Done:</strong> open the task, fill in the form if there is one (📝), and mark it done. Keep the proof listed below.</li>
        </ol>
      </section>

      {thisWeek.length > 0 && (
        <section>
          <h2>⏰ Due in the next 7 days</h2>
          <ul>{thisWeek.map((d) => <li key={d.id}><strong>{fmtDate(d.due)}</strong> · {d.title}{d.form && <> · <Link href={d.form}>📝 form</Link></>}</li>)}</ul>
        </section>
      )}

      <section>
        <h2>🗺 The next 12 months</h2>
        <p className="small muted">Monthly, quarterly and yearly duties with a fixed date (weekly duties are every Friday). Tap a month to see them.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
          {months.map((mo) => (
            <details key={mo.key} className="card" style={{ margin: 0 }}>
              <summary><strong>{mo.label}</strong> <span className="muted small">· {mo.items.length}</span></summary>
              <ul className="small" style={{ paddingLeft: 16, margin: '6px 0 0' }}>{mo.items.map((d, i) => <li key={`${d.id}${i}`}>{fmtDate(d.due).replace(/, \d{4}$/, '')}: {d.title}</li>)}</ul>
            </details>
          ))}
        </div>
      </section>

      {sections.map((b) => (
        <section key={b.key}>
          <h2>{b.icon} {b.label} <span className="muted small">({b.items.length})</span></h2>
          <p className="small muted">{b.note}</p>
          <div className="table-wrap"><table>
            <thead><tr><th>Duty</th><th>When</th><th>Where to do it / proof</th></tr></thead>
            <tbody>{b.items.map((d) => <Row key={d.id} d={d} />)}</tbody>
          </table></div>
        </section>
      ))}
      {list.length === 0 && !error && <p className="muted">No duties are listed for this role yet.</p>}
      <p className="small muted">⭐ = safety-critical. Duties come from the duty register (MCFD and CLBC policies and the role charters). <Link href="/help/find">🧭 Where do I go?</Link> shows step by step how to do common tasks.</p>
    </main>
  );
}

function addDays(d, n) { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
