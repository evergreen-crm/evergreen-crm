// 🗓 MY WEEK (Roles plan, Phase B): Monday to Sunday at a glance – my shifts, what is due each day, what I
// finished, what is overdue, and my Impact Score. Supervisors also get "My team's week".
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { fmtDate, addDaysISO, todayISO } from '@/lib/options';
import { getMyWeek, getTeamWeek, mondayOf } from '@/lib/myWeek';
import { Band, Trend } from '@/app/impact/ScoreView';

export const dynamic = 'force-dynamic';
const hm = (t) => (t ? String(t).slice(0, 5) : '');

function Due({ t, today }) {
  const late = t.due && t.due < today;
  return (
    <li className="small" style={{ margin: '2px 0' }}>
      {late ? '🔴' : t.icon ?? '•'} <Link href={t.href}>{t.title}</Link>{late && <span className="muted"> (overdue)</span>}
    </li>
  );
}

export default async function MyWeek({ searchParams }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const week = mondayOf(/^\d{4}-\d{2}-\d{2}$/.test(sp?.w ?? '') ? sp.w : today);
  const canTeam = levelOf(profile) >= 2 || groupOf(profile) === 'hr' || profile.role === 'admin';
  const view = canTeam && sp?.view === 'team' ? 'team' : 'me';
  const base = (w, v = view) => `/my-week?w=${w}${v === 'team' ? '&view=team' : ''}`;
  const me = view === 'me' ? await getMyWeek(supabase, profile, week) : null;
  const team = view === 'team' ? await getTeamWeek(supabase, profile, week) : null;
  const end = addDaysISO(week, 6);
  // Coordinator / manager office-day swaps this week (supabase/leader-cover-overtime.sql).
  const { data: swapsWk } = view === 'me'
    ? await supabase.from('leader_swaps').select('id, shift_date, shift_label, shift_hours, office_date, homes(name)').eq('profile_id', profile.id).eq('status', 'Planned')
        .or(`and(shift_date.gte.${addDaysISO(week, -1)},shift_date.lte.${end}),and(office_date.gte.${week},office_date.lte.${end})`).order('shift_date')
    : { data: [] };

  return (
    <main>
      <div className="div-banner">
        <span className="div-icon">🗓</span>
        <div><h1>My week</h1><p>Your shifts, what is due each day, what you finished and your Impact Score – Monday to Sunday. <a href="/my-duties">🗓 Whole-year duty calendar →</a></p></div>
      </div>
      <p className="no-print">
        <Link href={base(addDaysISO(week, -7))}>← Last week</Link> · <strong>{fmtDate(week)} – {fmtDate(end)}</strong> · <Link href={base(addDaysISO(week, 7))}>Next week →</Link>
        {week !== mondayOf(today) && <> · <Link href={base(mondayOf(today))}>This week</Link></>}
        {canTeam && <> · {view === 'me' ? <Link href={base(week, 'team')}>👥 My team’s week</Link> : <Link href={base(week, 'me')}>🙋 My own week</Link>}</>}
      </p>

      {me && (
        <>
          {(swapsWk ?? []).length > 0 && (
            <section className="card">
              <h2 style={{ marginTop: 0 }}>🔁 My swaps this week</h2>
              <ul className="list compact">{swapsWk.map((w) => (
                <li key={w.id}><span>Covering <strong>{w.shift_label ?? 'a shift'}</strong> on {fmtDate(w.shift_date)} at {w.homes?.name ?? ''} → office day <strong>{fmtDate(w.office_date)}</strong> is {Number(w.shift_hours) >= 8 ? 'off' : `${Number(w.shift_hours)} h shorter`}</span></li>))}</ul>
              <p className="muted small">The shift replaces office hours, so your week stays at 40 — no overtime. Ask your Program Manager to move the office day if needed.</p>
            </section>
          )}
          <section className="card">
            <div className="row">
              <div><div className="small muted">Shifts</div><div style={{ fontSize: '1.5em' }}>🕒 {me.shiftCount}</div></div>
              <div><div className="small muted">Due this week</div><div style={{ fontSize: '1.5em' }}>📋 {me.dueCount}</div></div>
              <div><div className="small muted">Overdue</div><div style={{ fontSize: '1.5em', color: me.overdue.length ? '#b3261e' : undefined }}>{me.overdue.length ? '🔴' : '✅'} {me.overdue.length}</div></div>
              <div><div className="small muted">Done this week</div><div style={{ fontSize: '1.5em' }}>✔️ {me.doneCount}</div></div>
              <div><div className="small muted">Impact Score (this month)</div><div style={{ fontSize: '1.2em' }}><Link href="/my-score"><Band score={me.score?.score} row={me.score} /></Link><Trend now={me.score} before={me.scoreBefore} /></div></div>
            </div>
          </section>

          {me.startHere.length > 0 && (
            <section className="card" style={{ borderLeft: '4px solid #2E5E4E' }}>
              <h2>⭐ Start here</h2>
              <ul style={{ paddingLeft: 18 }}>{me.startHere.map((t) => <li key={t.key}>{t.icon} <Link href={t.href}><strong>{t.title}</strong></Link>{t.due ? <span className="muted small"> – by {fmtDate(t.due)}</span> : null}</li>)}</ul>
              <p className="small muted">Sign your offer letter first. Your onboarding, training and policies are listed below and on My to-do.</p>
            </section>
          )}

          {me.overdue.length > 0 && (
            <section className="card" style={{ borderLeft: '4px solid #b3261e' }}>
              <h2>🔴 Overdue – do these first</h2>
              <ul style={{ paddingLeft: 18 }}>{me.overdue.slice(0, 12).map((t) => <Due key={t.key} t={t} today={today} />)}</ul>
              {me.overdue.length > 12 && <p className="small"><Link href="/todo">…and {me.overdue.length - 12} more on My to-do →</Link></p>}
              <p className="small muted">Overdue duties go to your supervisor automatically. Finishing them keeps your Impact Score up.</p>
            </section>
          )}

          <section className="card">
            <h2>Day by day</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              {me.days.map((d) => (
                <div key={d.date} style={{ border: `1px solid ${d.isToday ? '#2E5E4E' : '#e6ece8'}`, borderRadius: 8, padding: 8, background: d.isToday ? '#f1f7f4' : undefined }}>
                  <strong>{d.name} {d.date.slice(8)}</strong>{d.isToday && <span className="badge" style={{ marginLeft: 6 }}>Today</span>}
                  {d.shifts.map((s) => <div key={s.id} className="small">🕒 {hm(s.start_time)}–{hm(s.end_time)} {s.homes?.name ?? ''}</div>)}
                  {d.due.length > 0 && <ul style={{ paddingLeft: 16, margin: '4px 0' }}>{d.due.map((t) => <Due key={t.key} t={t} today={today} />)}</ul>}
                  {d.done.map((a) => <div key={a.id} className="small muted">✔️ {a.title}</div>)}
                  {!d.shifts.length && !d.due.length && !d.done.length && <div className="small muted">—</div>}
                </div>
              ))}
            </div>
          </section>

          {me.anytime.length > 0 && (
            <section className="card"><h2>📌 Any time this week</h2><ul style={{ paddingLeft: 18 }}>{me.anytime.map((t) => <Due key={t.key} t={t} today={today} />)}</ul></section>
          )}
          {me.later.length > 0 && (
            <section className="card"><h2>⏭ Coming up after this week</h2>
              <ul style={{ paddingLeft: 18 }}>{me.later.map((t) => <li key={t.key} className="small">{t.icon} <Link href={t.href}>{t.title}</Link> <span className="muted">– {fmtDate(t.due)}</span></li>)}</ul></section>
          )}
          <p className="small muted">The full list is on <Link href="/todo">My to-do</Link>. A Monday email sums up your week.</p>
        </>
      )}

      {team && (
        <section className="card">
          <h2>👥 My team’s week</h2>
          <p className="small muted">People you supervise, most overdue first. Overdue duties also move up to you automatically.</p>
          {team.team.length === 0 ? <p className="muted">Nobody to show yet.</p> : (
            <table>
              <thead><tr><th>Name</th><th>🕒 Shifts</th><th>🔴 Overdue</th><th>📋 Due this week</th><th>✔️ Done this week</th><th>📈 Impact Score</th></tr></thead>
              <tbody>
                {team.team.map((p) => (
                  <tr key={p.id}>
                    <td>{p.full_name}<div className="small muted">{p.home ?? ''}</div></td>
                    <td>{p.shifts}</td>
                    <td style={{ color: p.overdue ? '#b3261e' : undefined }}>{p.overdue ? `🔴 ${p.overdue}` : '✅ 0'}</td>
                    <td>{p.dueThisWeek}</td>
                    <td>{p.doneThisWeek}</td>
                    <td><Link href={`/impact/${p.id}`}><Band score={p.score?.score} row={p.score} /></Link><Trend now={p.score} before={p.scoreBefore} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </main>
  );
}
