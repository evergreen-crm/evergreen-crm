// 📺 One house, today: who is on shift, checklists, daily notes by resident, medication doses, open incidents
// and overdue duties. Updates every minute.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate } from '@/lib/options';
import { levelOf } from '@/lib/levels';
import { houseBoards, LIGHT } from '@/lib/houseBoard';
import AutoRefresh from '../AutoRefresh';

export const dynamic = 'force-dynamic';
const hm = (t) => String(t ?? '').slice(0, 5);
const clock = (ts) => new Date(ts).toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Vancouver' });

export default async function HouseBoard({ params }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  let allowed = profile.role === 'admin' || levelOf(profile) >= 3 || profile.home_id === id;
  if (!allowed) { const { data: mh } = await supabase.from('manager_homes').select('home_id').eq('profile_id', profile.id).eq('home_id', id); allowed = !!mh?.length; }
  const { today, boards } = allowed ? await houseBoards(supabase, [id]) : { today: '', boards: [] };
  const b = boards[0];
  if (!b) return <main><p className="small"><Link href="/board">← All houses</Link></p><p>House not found, or you cannot see it.</p></main>;
  const { data: oc } = await supabase.rpc('on_call_now', { p_home: id });
  const onCall = (oc ?? [])[0];
  return (
    <main>
      <AutoRefresh seconds={60} />
      <p className="small"><Link href="/board">← All houses</Link> · <Link href={`/homes/${id}`}>House page</Link></p>
      <h1>{LIGHT[b.light].icon} {b.home.name} – today</h1>
      <p className="small muted">{fmtDate(today)} · {LIGHT[b.light].label} · updates every minute</p>
      <p className="small">📞 <Link href="/on-call">On call now</Link>: {onCall ? <><strong>{onCall.full_name}</strong>{onCall.phone ? <> · <a href={`tel:${String(onCall.phone).replace(/[^\d+]/g, '')}`}>{onCall.phone}</a></> : null}</> : <span className="muted">nobody scheduled</span>}</p>
      {b.reasons.length > 0 && <section className="card" style={{ borderLeft: `5px solid ${b.light === 'red' ? '#b3261e' : '#c77700'}` }}><ul style={{ paddingLeft: 18, margin: 0 }}>{b.reasons.map((r, i) => <li key={i}>{r.level === 'red' ? '🔴' : '🟠'} {r.text}</li>)}</ul></section>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
        <section className="card" style={{ margin: 0 }}>
          <h2>👥 Shifts today</h2>
          {b.shifts.length === 0 ? <p className="muted">No shifts scheduled.</p> : <ul style={{ paddingLeft: 18 }}>{b.shifts.map((s) => <li key={s.id}>{hm(s.start_time)}–{hm(s.end_time)} {s.person?.full_name ?? <strong style={{ color: '#b3261e' }}>open – nobody assigned</strong>}{b.onNow.some((o) => o.id === s.id) ? ' · on now' : ''}</li>)}</ul>}
          {b.clockedIn.length > 0 && <p className="small">⏰ Clocked in: {b.clockedIn.map((c) => `${c.person?.full_name} (${clock(c.clock_in)})`).join(', ')}</p>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h2>📋 Shift checklists</h2>
          {b.checklists.length === 0 ? <p className="muted">None started today.</p> : <ul style={{ paddingLeft: 18 }}>{b.checklists.map((c) => <li key={c.id}>{c.shift}: {c.status === 'Signed' ? '✅ signed' : c.late ? '🟠 past its end, not signed' : '⏳ in progress'} · {c.done}/{c.total} done{c.problems ? ` · ⚠️ ${c.problems} problem(s)` : ''} <span className="muted">({c.person?.full_name ?? '—'})</span> <Link href={`/checklist?id=${c.id}`}>open</Link></li>)}</ul>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h2>💊 Medication today</h2>
          <p>{b.doses.given} given · {b.doses.upcoming} coming up{b.doses.late.length ? <strong style={{ color: '#b3261e' }}> · {b.doses.late.length} late</strong> : ''}</p>
          {b.doses.late.length > 0 && <ul style={{ paddingLeft: 18 }}>{b.doses.late.map((d, i) => <li key={i}>🔴 {d.resident}: {d.med} at {d.time} – <Link href={`/residents/${d.rid}?tab=mar`}>open MAR</Link></li>)}</ul>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h2>📝 Daily notes</h2>
          {b.residents.length === 0 ? <p className="muted">No residents.</p> : <ul style={{ paddingLeft: 18 }}>{b.residents.map((r) => <li key={r.id}>{b.noNote.some((n) => n.id === r.id) ? '⏳' : '✅'} <Link href={`/residents/${r.id}?tab=notes`}>{r.first_name} {(r.last_name ?? '').slice(0, 1)}.</Link></li>)}</ul>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h2>🚨 Open incidents</h2>
          {b.incidents.length === 0 ? <p className="muted">None open.</p> : <ul style={{ paddingLeft: 18 }}>{b.incidents.map((i) => <li key={i.id}>{i.is_critical ? '🚨 Critical: ' : ''}{i.incident_type} ({fmtDate(i.occurred_on)}){i.is_critical && !i.verbal_report_at ? <strong style={{ color: '#b3261e' }}> – not phoned in</strong> : ''} – <Link href={`/residents/${i.resident_id}?tab=incidents`}>open</Link></li>)}</ul>}
        </section>
        <section className="card" style={{ margin: 0 }}>
          <h2>⏳ Overdue duties</h2>
          {b.overdue.length === 0 ? <p className="muted">Nothing overdue.</p> : <ul style={{ paddingLeft: 18 }}>{b.overdue.slice(0, 12).map((i) => <li key={i.id}>{i.severity === 'red' ? '⚠️' : '📌'} <Link href={`/action-items/${i.id}`}>{i.title}</Link> <span className="muted">({fmtDate(i.due_date)})</span></li>)}</ul>}
          {b.overdue.length > 12 && <p className="small"><Link href="/action-items">…and {b.overdue.length - 12} more</Link></p>}
        </section>
      </div>
    </main>
  );
}
