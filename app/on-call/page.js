// 📞 On call: who to call right now for each house (one tap), and the schedule. Directors, the Administrator and
// Program Managers (for their houses) plan it. Whoever is on call also gets the house's alerts (house_leaders).
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { bcWhen, bcInput, presets, gaps } from '@/lib/onCall';
import { addOnCall, removeOnCall } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'On call · Evergreen' };
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;

export default async function OnCall({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const now = new Date();
  const [{ data: homes }, { data: rows }, { data: people }] = await Promise.all([
    supabase.from('homes').select('id, name, on_call_phone').order('name'),
    supabase.from('on_call').select('id, home_id, profile_id, role, starts_at, ends_at, note, person:profile_id(full_name, phone)').gte('ends_at', now.toISOString()).lte('starts_at', new Date(now.getTime() + 35 * 86400e3).toISOString()).order('starts_at'),
    supabase.from('profiles').select('id, full_name, level, home_id').eq('active', true).in('role', ['staff', 'manager', 'admin']).gte('level', 2).is('staff_group', null).order('level', { ascending: false }),
  ]);
  const canPlanAny = profile.role === 'admin' || (levelOf(profile) >= 4 && !groupOf(profile));
  const canPlan = canPlanAny || levelOf(profile) === 3;
  const all = rows ?? [];
  const live = (h) => all.filter((r) => new Date(r.starts_at) <= now && (r.home_id === h || r.home_id === null))
    .sort((a, b) => (a.home_id === null) - (b.home_id === null) || (a.role !== 'primary') - (b.role !== 'primary'));
  const mine = (homes ?? []).slice().sort((a, b) => (b.id === profile.home_id) - (a.id === profile.home_id));
  const p = presets(now);

  return (
    <main>
      <p className="small no-print"><Link href="/">← Home</Link></p>
      <h1>📞 On call</h1>
      <p className="muted small">The manager on call answers staff after hours and on weekends. Whoever is on call also gets the house’s urgent alerts (🆘, missing youth, incidents, sick calls). In an emergency call <strong>911</strong> first.</p>
      {sp.ok && <p className="ok">{sp.ok}</p>}
      {sp.error && <p className="error">{sp.error}</p>}

      <div className="oc-now">
        {mine.map((h) => {
          const l = live(h.id);
          const g = gaps(all, h.id, 7, now);
          return (
            <section key={h.id} className="card">
              <h2 style={{ marginTop: 0 }}>{h.name}{h.id === profile.home_id ? ' · my house' : ''}</h2>
              {!l.length ? (
                <p>No one is scheduled right now.{h.on_call_phone ? <> Call the house on-call phone: <a className="oc-call" href={tel(h.on_call_phone)}>📞 {h.on_call_phone}</a></> : ' Contact your Program Manager.'}</p>
              ) : l.map((r) => (
                <div key={r.id} className="oc-person">
                  <div><strong>{r.role === 'primary' ? 'On call' : 'Backup'}: {r.person?.full_name}</strong>
                    <div className="small muted">until {bcWhen(r.ends_at)}{r.home_id === null ? ' · all houses' : ''}</div></div>
                  {r.person?.phone ? <a className="oc-call" href={tel(r.person.phone)}>📞 Call</a> : <span className="small muted">No phone on file</span>}
                </div>
              ))}
              {canPlan && g.length > 0 && <p className="small" style={{ color: '#9a3412' }}>⚠️ Nobody on call: {g.slice(0, 3).map((x) => `${bcWhen(x.from)} – ${bcWhen(x.to)}`).join(' · ')}{g.length > 3 ? ` and ${g.length - 3} more` : ''} (next 7 days, after hours)</p>}
            </section>
          );
        })}
      </div>

      {canPlan && (
        <form action={addOnCall} className="card no-print">
          <h2 style={{ marginTop: 0 }}>Add to the schedule</h2>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <label>Who<select name="profile_id" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {(people ?? []).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
            </select></label>
            <label>House<select name="home_id" defaultValue={canPlanAny ? 'all' : profile.home_id ?? ''}>
              {canPlanAny && <option value="all">All houses</option>}
              {(homes ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select></label>
            <label>Role<select name="role" defaultValue="primary"><option value="primary">On call</option><option value="backup">Backup</option></select></label>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <label>From (BC time)<input type="datetime-local" name="from" required defaultValue={p[0].from} /></label>
            <label>To<input type="datetime-local" name="to" required defaultValue={p[0].to} /></label>
            <label style={{ flex: 1, minWidth: 160 }}>Note<input name="note" maxLength={200} placeholder="Optional" /></label>
          </div>
          <p className="small muted">Quick times: {p.map((x, i) => <span key={x.key}>{i ? ' · ' : ''}<strong>{x.label}</strong>: {x.from.replace('T', ' ')} → {x.to.replace('T', ' ')}</span>)}</p>
          <button>Add</button>
        </form>
      )}

      <h2>Schedule (next 5 weeks)</h2>
      {!all.length ? <p className="muted">Nothing scheduled yet.</p> : (
        <div style={{ overflowX: 'auto' }}><table>
          <thead><tr><th>From</th><th>To</th><th>Who</th><th>House</th><th>Role</th>{canPlan && <th />}</tr></thead>
          <tbody>{all.map((r) => (
            <tr key={r.id} style={new Date(r.starts_at) <= now ? { background: '#eef6f1' } : undefined}>
              <td className="small">{bcWhen(r.starts_at)}</td><td className="small">{bcWhen(r.ends_at)}</td>
              <td>{r.person?.full_name}{r.note ? <div className="small muted">{r.note}</div> : null}</td>
              <td className="small">{r.home_id ? (homes ?? []).find((h) => h.id === r.home_id)?.name : 'All houses'}</td>
              <td className="small">{r.role === 'primary' ? 'On call' : 'Backup'}</td>
              {canPlan && <td><form action={removeOnCall}><input type="hidden" name="id" value={r.id} /><button className="link small">{new Date(r.starts_at) <= now ? 'End now' : 'Remove'}</button></form></td>}
            </tr>))}</tbody>
        </table></div>
      )}
    </main>
  );
}
