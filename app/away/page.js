// 🏖 Youth away – the house view: who is away, the staffing check for the next 14 days (staff booked vs what the
// youth at home need), what to do with extra staff, the youth-away duty list, and staffed hours with nobody home.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf } from '@/lib/levels';
import { fmtDate, todayISO, addDaysISO } from '@/lib/options';
import { cancelAway, releaseRelief } from './actions';
import { AWAY_DUTIES } from '@/lib/away';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Youth away · Evergreen' };



export default async function AwayPage({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const { data: homes } = await supabase.from('homes').select('id, name').order('name');
  const home = (homes ?? []).find((h) => h.id === sp.home) ?? (homes ?? []).find((h) => h.id === profile.home_id) ?? homes?.[0];
  const lead = levelOf(profile) >= 2 || profile.role === 'admin';

  let aways = [], check = [], month = [], err = null, relief = [], awayShifts = [], released = [];
  if (home) {
    const monthStart = `${today.slice(0, 7)}-01`;
    const [a, c, m] = await Promise.all([
      supabase.from('resident_away').select('id, away_from, back_on, reason, staff_with_youth, notes, resident:resident_id(id, first_name, preferred_name, last_name)')
        .eq('home_id', home.id).is('cancelled_at', null).gte('back_on', today).order('away_from'),
      supabase.rpc('away_staffing', { p_home: home.id, p_from: today, p_to: addDaysISO(today, 13) }),
      supabase.rpc('away_staffing', { p_home: home.id, p_from: monthStart, p_to: today }),
    ]);
    err = a.error ?? c.error;
    aways = a.data ?? []; check = c.data ?? []; month = m.data ?? [];
    if (lead) {
      const [rc, ws, rr] = await Promise.all([
        supabase.rpc('relief_release_candidates', { p_home: home.id }),
        supabase.from('shift_checklists').select('id, shift, shift_date, status, away_note, profiles(full_name)').eq('home_id', home.id).eq('away_mode', true)
          .gte('shift_date', monthStart).order('shift_date', { ascending: false }).limit(40),
        supabase.from('relief_releases').select('shift_date, start_time, end_time, hours_notice, released_at, worker:profile_id(full_name), by:released_by(full_name)')
          .eq('home_id', home.id).gte('released_at', `${monthStart}T00:00:00`).order('released_at', { ascending: false }),
      ]);
      relief = rc.data ?? []; awayShifts = ws.data ?? []; released = rr.data ?? [];
    }
  }
  const nm = (r) => [r?.preferred_name || r?.first_name, r?.last_name ? `${r.last_name[0]}.` : ''].filter(Boolean).join(' ');
  // Only days that an away touches, or where more staff are booked than the youth at home need (gaps are on the schedule).
  const flagged = check.filter((r) => r.away > 0 || r.booked > r.suggested);
  const noSchedule = check.length > 0 && check.every((r) => r.booked === 0);
  const emptyHours = month.filter((r) => r.home_now === 0 && r.residents > 0 && r.booked > 0).reduce((n, r) => n + r.booked * 8, 0);
  const extraHours = month.filter((r) => r.away > 0 && r.booked > r.suggested).reduce((n, r) => n + (r.booked - r.suggested) * 8, 0);

  const advice = (r) => {
    if (r.home_now === 0 && r.booked > 0) return `Nobody home. ${r.shift === 'Night' ? 'No awake night is needed. ' : ''}Full-time staff do youth-away duties or cover another house; cancel relief shifts at least 24 hours ahead.`;
    if (r.booked > r.suggested) return `${r.booked - r.suggested} more than needed for the youth at home: youth-away duties, cover an open shift elsewhere, or cancel a relief shift 24+ hours ahead.`;
    if (r.booked < r.suggested) return `Short ${r.suggested - r.booked}: fill the shift.`;
    return 'Staffing fits.';
  };

  return (
    <main>
      <h1>🏖 Youth away</h1>
      <p className="muted">Who is away from the house, and what that means for staffing. Staff are still paid when youth are away, so the extra hours go to useful work, not empty shifts.</p>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message error">{sp.error}</p>}
      {err && <p className="message error">{/resident_away|away_staffing/.test(err.message) ? 'Youth away is not set up yet (run supabase/youth-away.sql).' : err.message}</p>}

      {(homes ?? []).length > 1 && (
        <form className="row no-print" style={{ gap: 8, alignItems: 'end' }}>
          <label>House<select name="home" defaultValue={home?.id}>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
          <button className="secondary">Show</button>
        </form>
      )}
      {!home && <p className="muted">No house to show.</p>}

      {home && <>
        <section>
          <h2>Away now and coming up</h2>
          {aways.length === 0 ? <p className="muted">Nobody is away. Log an away on the youth’s page → 🏖 Away tab.</p> : (
            <table><thead><tr><th>Youth</th><th>Leaves</th><th>Back</th><th>Why</th><th></th></tr></thead>
              <tbody>{aways.map((a) => (
                <tr key={a.id}>
                  <td><Link href={`/residents/${a.resident?.id}?tab=away`}>{nm(a.resident)}</Link></td>
                  <td>{fmtDate(a.away_from)}</td><td>{fmtDate(a.back_on)}</td>
                  <td>{a.reason}{a.staff_with_youth && <div className="small">👤 a staff member stays with the youth</div>}{a.notes && <div className="small muted">{a.notes}</div>}</td>
                  <td>{lead && <form action={cancelAway}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back_to" value={`/away?home=${home.id}`} /><button className="link small">Cancel</button></form>}</td>
                </tr>))}</tbody></table>
          )}
        </section>

        <section>
          <h2>Staffing check · next 14 days</h2>
          <p className="small muted">“Suggested” is for the youth who are home. Always check each youth’s plan and the house contract: the stricter rule wins. A missing youth counts as home.</p>
          {noSchedule && <p className="message small">No staff are booked at this house in the next 14 days yet, so the check can only show the days youth are away. Build the schedule under Schedule → Staffing & lines.</p>}
          {flagged.length === 0 ? <p className="muted">Nothing to change: staffing matches the youth at home every shift.</p> : (
            <div className="table-wrap"><table>
              <thead><tr><th>Day</th><th>Shift</th><th>Youth home</th><th>Staff booked</th><th>Suggested</th><th>What to do</th></tr></thead>
              <tbody>{flagged.map((r) => (
                <tr key={`${r.day}${r.shift}`} style={r.booked < r.suggested ? { background: 'var(--danger-bg, #fde8e8)' } : r.booked > r.suggested ? { background: 'var(--warn-bg, #fff6db)' } : undefined}>
                  <td>{fmtDate(r.day)}</td><td>{r.shift}</td><td>{r.home_now} of {r.residents}</td><td>{r.booked}</td><td>{r.suggested}</td>
                  <td className="small">{advice(r)}{r.booked !== r.suggested && lead && <> · <Link href={`/schedule?tab=week&w=${r.day}&home=${home.id}`}>Week</Link> · <Link href="/schedule?tab=open">Open shifts</Link></>}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </section>

        {lead && relief.length > 0 && (
          <section className="card">
            <h2 style={{ marginTop: 0 }}>🙋 Relief shifts not needed</h2>
            <p className="small muted">These relief (casual) shifts start more than 24 hours from now and aren’t needed while youth are away. Release one and the relief worker is told right away. Full-time and part-time staff are never released: they get youth-away duties.</p>
            <table className="small"><thead><tr><th>Shift</th><th>Relief worker</th><th>Youth home</th><th>Staff booked / needed</th><th></th></tr></thead>
              <tbody>{relief.map((r) => (
                <tr key={r.shift_id}>
                  <td>{fmtDate(r.shift_date)} {String(r.start_time).slice(0, 5)}–{String(r.end_time).slice(0, 5)}<div className="muted">{Math.round(r.hours_notice)} h from now</div></td>
                  <td>{r.full_name}</td><td>{r.home_now}</td><td>{r.booked} / {r.suggested}</td>
                  <td><form action={releaseRelief}><input type="hidden" name="shift_id" value={r.shift_id} /><input type="hidden" name="back_to" value={`/away?home=${home.id}`} /><button className="secondary small">Release</button></form></td>
                </tr>))}</tbody></table>
          </section>
        )}

        <section className="card">
          <h2 style={{ marginTop: 0 }}>✅ Youth-away duties</h2>
          <p className="small muted">When no youth are home, or more staff are on than the youth at home need, each staff member’s shift checklist adds a youth-away section on its own: training first if a certificate is expiring, then 2 or 3 of these jobs (the ones not done for the longest time here). They write what they did before they sign.</p>
          <ol className="small">{AWAY_DUTIES.map((d) => <li key={d}>{d}</li>)}</ol>
        </section>

        {lead && (
          <section>
            <h2>This month so far</h2>
            <p>Staffed hours with <strong>nobody home</strong>: <strong>{emptyHours}</strong> h · hours above what the youth at home needed: <strong>{extraHours}</strong> h.</p>
            <p>Shifts with youth-away duties: <strong>{awayShifts.length}</strong> ({awayShifts.length * 8} h) · relief shifts released: <strong>{released.length}</strong> ({released.length * 8} h not paid).</p>
            {awayShifts.length > 0 && (
              <details><summary className="small">What staff did during youth-away time</summary>
                <ul className="small">{awayShifts.map((w) => <li key={w.id}><strong>{fmtDate(w.shift_date)} {w.shift}</strong> · {w.profiles?.full_name}: {w.away_note ?? <span className="muted">(not written yet)</span>} <Link href={`/checklist?id=${w.id}`}>checklist</Link></li>)}</ul>
              </details>
            )}
            {released.length > 0 && (
              <details><summary className="small">Relief shifts released</summary>
                <ul className="small">{released.map((r, i) => <li key={i}>{fmtDate(r.shift_date)} {String(r.start_time).slice(0, 5)}–{String(r.end_time).slice(0, 5)} · {r.worker?.full_name} · told {Math.round(r.hours_notice)} h ahead by {r.by?.full_name}</li>)}</ul>
              </details>
            )}
            <p className="small muted">Counted from the schedule (8 hours a shift). MCFD funding is capacity-based and continues during short absences; a bed vacant over 90 days changes the funding. CLBC must be told about absences over 30 days.</p>
          </section>
        )}
      </>}
    </main>
  );
}
