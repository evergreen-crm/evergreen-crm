// 🔁 Who covers what: for every role, who gets its duties today and why (holds the role, role empty so the next
// level up, on leave so the next person up, or covering). Program Managers, directors, the CEO and the Administrator
// can set cover with dates for leave or a vacant role. Everyone from Program Coordinator up can see it.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { fmtDate, todayISO } from '@/lib/options';
import { DUTY_ROLES } from '@/lib/dutyCalendar';
import { addCover, endCover } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Who covers what · Evergreen' };

const HOUSE_ROLES = ['program_coordinator', 'home_lead', 'program_manager'];
const ORG_ROLES = ['hr', 'payroll', 'clinical_lead', 'director_of_operations', 'executive_director', 'cso', 'ceo', 'board'];
const label = (k) => DUTY_ROLES.find((r) => r.key === k)?.label ?? k;

export default async function DutyCover({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const lvl = levelOf(profile), grp = groupOf(profile);
  if (!(profile.role === 'admin' || (lvl >= 2 && !grp))) return <main><h1>🔁 Who covers what</h1><p className="muted">This page is for Program Coordinators and above.</p></main>;
  const canSet = profile.role === 'admin' || (lvl >= 3 && !grp);
  const today = todayISO();

  const [{ data: homes }, { data: people }, { data: covers, error }] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('profiles').select('id, full_name, level, role').eq('active', true).neq('role', 'family').order('full_name'),
    supabase.from('duty_covers').select('id, owner_role, home_id, starts_on, ends_on, reason, ended_at, by:covered_by(full_name), away:instead_of(full_name), home:home_id(name)')
      .is('ended_at', null).order('starts_on', { ascending: false }),
  ]);
  const who = async (role, home) => ({ role, home, row: (await supabase.rpc('duty_who', { p_role: role, p_home: home?.id ?? null })).data?.[0] ?? null });
  const rows = await Promise.all([
    ...ORG_ROLES.map((r) => who(r, null)),
    ...(homes ?? []).flatMap((h) => HOUSE_ROLES.map((r) => who(r, h))),
  ]);
  const current = (covers ?? []).filter((c) => !c.ends_on || c.ends_on >= today);
  const tone = (how = '') => (/^Covering/.test(how) ? '#e6f0ff' : /empty|leave|Nobody/.test(how) ? '#fff6db' : undefined);

  const Table = ({ list }) => (
    <div className="table-wrap"><table>
      <thead><tr><th>Role</th><th>Duties go to</th><th>Why</th><th></th></tr></thead>
      <tbody>{list.map(({ role, home, row }) => (
        <tr key={`${role}${home?.id ?? ''}`} style={{ background: tone(row?.how) }}>
          <td>{label(role)}</td>
          <td><strong>{row?.full_name ?? '—'}</strong></td>
          <td className="small">{row?.how}{row?.ends_on && ` · until ${fmtDate(row.ends_on)}`}</td>
          <td className="small"><Link href={`/my-duties?role=${role}`}>Duties</Link></td>
        </tr>))}</tbody>
    </table></div>
  );

  return (
    <main>
      <h1>🔁 Who covers what</h1>
      <p className="muted">Every duty has someone. When a role is empty, its duties go to the next level up (with no Director of Operations or Executive Director, the CEO gets them). When someone is on approved leave, their duties go to the next person up for those days. Set a cover below to choose the person yourself.</p>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message error">{sp.error}</p>}
      {error && <p className="message error">{/duty_covers/.test(error.message) ? 'Cover is not set up yet (run supabase/duty-cover.sql).' : error.message}</p>}

      <h2>Organization roles</h2>
      <Table list={rows.filter((r) => !r.home)} />
      {(homes ?? []).map((h) => (
        <section key={h.id}>
          <h2>{h.name}</h2>
          <Table list={rows.filter((r) => r.home?.id === h.id)} />
        </section>
      ))}

      <h2>Covers in place</h2>
      {current.length === 0 ? <p className="muted">No covers set. Duties follow the usual roles.</p> : (
        <table className="small"><thead><tr><th>Role</th><th>House</th><th>Covered by</th><th>Instead of</th><th>Dates</th><th>Reason</th><th></th></tr></thead>
          <tbody>{current.map((c) => (
            <tr key={c.id}>
              <td>{label(c.owner_role)}</td><td>{c.home?.name ?? 'All'}</td><td>{c.by?.full_name}</td><td>{c.away?.full_name ?? '—'}</td>
              <td>{fmtDate(c.starts_on)} – {c.ends_on ? fmtDate(c.ends_on) : 'until ended'}</td><td>{c.reason}</td>
              <td>{canSet && <form action={endCover}><input type="hidden" name="id" value={c.id} /><button className="link small">End</button></form>}</td>
            </tr>))}</tbody></table>
      )}

      {canSet && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>➕ Set a cover</h2>
          <p className="small muted">Leave, a vacant role, or a temporary change. The open tasks of the person away move to the person covering, and new tasks go to them until the end date. Leave the end date empty for a vacant role.</p>
          <form action={addCover} className="stack">
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>Role<select name="owner_role" required defaultValue="">
                <option value="" disabled>Choose…</option>
                {[...HOUSE_ROLES, ...ORG_ROLES].map((r) => <option key={r} value={r}>{label(r)}</option>)}
              </select></label>
              <label>House<select name="home_id" defaultValue=""><option value="">All houses / organization</option>{(homes ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>Covered by<select name="covered_by" required defaultValue=""><option value="" disabled>Choose…</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
              <label>Instead of (optional)<select name="instead_of" defaultValue=""><option value="">—</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <label>From<input type="date" name="starts_on" defaultValue={today} required /></label>
              <label>Until (empty = until ended)<input type="date" name="ends_on" /></label>
              <label>Reason<input name="reason" maxLength={300} placeholder="Vacation, sick leave, role vacant…" /></label>
            </div>
            <button>Save cover</button>
          </form>
        </section>
      )}
    </main>
  );
}
