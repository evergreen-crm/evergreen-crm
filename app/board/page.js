// 📺 LIVE HOUSE BOARD – all houses (Roles plan Phase D): one card per house with a green / amber / red light and
// what is happening today. Updates every minute. Each person sees the houses they can see (their house, their
// assigned houses, or all houses for directors).
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate } from '@/lib/options';
import { levelOf } from '@/lib/levels';
import { houseBoards, LIGHT } from '@/lib/houseBoard';
import AutoRefresh from './AutoRefresh';

export const dynamic = 'force-dynamic';
const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const BORDER = { red: '#b3261e', amber: '#c77700', green: '#2E5E4E' };

export default async function Board() {
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  // Care workers and Program Coordinators see their own house(s); Program Managers and up see every house they can.
  let ids = null;
  if (profile.role !== 'admin' && levelOf(profile) < 3) {
    const { data: mh } = await supabase.from('manager_homes').select('home_id').eq('profile_id', profile.id);
    ids = [...new Set([profile.home_id, ...(mh ?? []).map((m) => m.home_id)].filter(Boolean))];
  }
  const { today, now, boards } = ids && !ids.length ? { today: '', now: 0, boards: [] } : await houseBoards(supabase, ids);
  const order = { red: 0, amber: 1, green: 2 };
  boards.sort((a, b) => order[a.light] - order[b.light] || a.home.name.localeCompare(b.home.name));
  const count = (l) => boards.filter((b) => b.light === l).length;
  return (
    <main>
      <AutoRefresh seconds={60} />
      <div className="div-banner"><span className="div-icon">📺</span>
        <div><h1>Live house board</h1><p>Today in every house you can see – updated every minute. Red first.</p></div></div>
      <p className="small muted">{fmtDate(today)} · {hm(now)} · 🔴 {count('red')} · 🟠 {count('amber')} · 🟢 {count('green')}</p>
      {boards.length === 0 && <p className="muted">No houses to show.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 12 }}>
        {boards.map((b) => (
          <Link key={b.home.id} href={`/board/${b.home.id}`} className="card" style={{ borderLeft: `6px solid ${BORDER[b.light]}`, textDecoration: 'none', color: 'inherit', margin: 0 }}>
            <h2 style={{ marginTop: 0 }}>{LIGHT[b.light].icon} {b.home.name}</h2>
            <div className="small">
              <div>👥 On shift now: {b.onNow.filter((s) => s.profile_id).map((s) => s.person?.full_name).join(', ') || <span className="muted">nobody assigned</span>}{b.clockedIn.length ? ` · ⏰ ${b.clockedIn.length} clocked in` : ''}</div>
              <div>💊 Medication today: {b.doses.given} given{b.doses.late.length ? <strong style={{ color: '#b3261e' }}> · {b.doses.late.length} late</strong> : ''} · {b.doses.upcoming} coming up</div>
              <div>📝 Daily notes: {b.residents.length - b.noNote.length} of {b.residents.length} residents</div>
              <div>📋 Checklists: {b.checklists.filter((c) => c.status === 'Signed').length} of {b.checklists.length} signed</div>
              <div>🚨 Open incidents: {b.incidents.length}{b.unreported.length ? <strong style={{ color: '#b3261e' }}> · {b.unreported.length} not phoned in</strong> : ''} · ⏳ Overdue: {b.overdue.length}</div>
            </div>
            {b.reasons.length > 0 && <ul className="small" style={{ paddingLeft: 18, marginBottom: 0 }}>{b.reasons.map((r, i) => <li key={i}>{r.level === 'red' ? '🔴' : '🟠'} {r.text}</li>)}</ul>}
          </Link>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>🔴 a dose over an hour late, a critical incident not phoned in, or a shift on now with nobody in it · 🟠 a checklist past its end not signed, overdue duties, or no daily note after 6 pm · 🟢 on track. Problems also go to the house’s Program Coordinator, then the Program Manager, through the daily problem scan.</p>
    </main>
  );
}
