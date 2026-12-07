// Timesheets: clock in / out, two-week pay periods, manager approval.
import { canApproveTime, canApproveOvertime, levelName, levelOf } from '@/lib/levels';
import { overtimeMap, OT_REASONS, weekStart } from '@/lib/overtime';
import { canExportPayroll } from '@/lib/payrollData';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { payPeriod, addDaysISO, todayISO, fmtDate, fmtDateTime, TZ } from '@/lib/options';
import { addTime, approveTime, approveOvertime, deleteTime } from '@/app/timesheet/actions';

const hours = (e) => !e.clock_out ? 0 : Math.max(0, (new Date(e.clock_out) - new Date(e.clock_in)) / 3600000 - (e.break_minutes ?? 0) / 60);
const localDate = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ts));

export default async function TimesheetPage({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const isMgr = canApproveTime(profile);
  const otBoss = canApproveOvertime(profile);
  const today = todayISO();
  const period = payPeriod(sp.p ?? today);
  const who = isMgr ? (sp.staff ?? '') : user.id;

  const [{ data: homes }, { data: people }, { data: openEntry }] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    isMgr ? supabase.from('profiles').select('id, full_name').in('role', ['staff', 'manager']).order('full_name') : { data: [] },
    supabase.from('time_entries').select('*').eq('profile_id', user.id).is('clock_out', null).maybeSingle(),
  ]);

  // A day before / after the period so overnight shifts are included, then filter by local date.
  let q = supabase.from('time_entries').select('*, person:profile_id(full_name), homes(name), approver:approved_by(full_name, level, role), otby:ot_by(full_name)')
    .gte('clock_in', addDaysISO(period.start, -1)).lte('clock_in', addDaysISO(period.end, 2));
  if (who) q = q.eq('profile_id', who);
  const { data: raw } = await q.order('clock_in', { ascending: false });
  const rows = (raw ?? []).filter((e) => { const d = localDate(e.clock_in); return d >= period.start && d <= period.end; });

  const totals = {};
  for (const e of rows) { const k = e.person?.full_name ?? 'Me'; totals[k] = (totals[k] ?? 0) + hours(e); }
  const pending = rows.filter((e) => e.clock_out && !e.approved_at).length;

  // Overtime on shifts waiting for approval (every house counts), and who could have swapped that week.
  const waiting = rows.filter((e) => e.clock_out && !e.approved_at);
  let ot = new Map();
  if (waiting.length) {
    const t = waiting.map((e) => new Date(e.clock_in).getTime());
    const { data: ctx } = isMgr
      ? await supabase.rpc('hours_for_overtime', { p_people: [...new Set(waiting.map((e) => e.profile_id))], p_from: new Date(Math.min(...t) - 8 * 864e5).toISOString(), p_to: new Date(Math.max(...t) + 8 * 864e5).toISOString() })
      : { data: rows };
    ot = overtimeMap(ctx ?? rows);
  }
  const otWaiting = waiting.filter((e) => (ot.get(e.id) ?? 0) > 0);
  let leaders = [], swaps = [];
  if (isMgr && otWaiting.length) {
    const [{ data: l }, { data: w }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, level, role').eq('active', true).is('staff_group', null).gte('level', 2).lte('level', 4).order('full_name'),
      supabase.from('leader_swaps').select('profile_id, shift_date, office_date').eq('status', 'Planned').gte('shift_date', addDaysISO(period.start, -7)).lte('shift_date', addDaysISO(period.end, 7)),
    ]);
    leaders = l ?? []; swaps = w ?? [];
  }
  const roleOf = (p) => (p?.role === 'admin' ? 'Administrator' : levelName(levelOf(p)));
  const leaderRoom = (d) => {
    const wk = weekStart(d);
    return leaders.map((p) => ({ ...p, used: swaps.filter((x) => x.profile_id === p.id && weekStart(x.shift_date) === wk).length })).filter((p) => p.used < 2);
  };
  const qs = (o) => '/timesheet?' + new URLSearchParams({ ...(who && isMgr && { staff: who }), p: period.start, ...o }).toString();

  return (
    <main>
      <div className="title-row">
        <h1>Hours</h1>
        <span className="small no-print">
          <Link href={qs({ p: addDaysISO(period.start, -14) })}>← Previous period</Link>{' · '}
          <Link href={qs({ p: today })}>Current</Link>{' · '}
          <Link href={qs({ p: addDaysISO(period.start, 14) })}>Next →</Link>
        </span>
      </div>
      <p className="muted">Pay period {fmtDate(period.start)} to {fmtDate(period.end)} · <Link href="/id">📍 Clock in and check in with location from your ID card</Link>{isMgr && <> · <Link href="/checkins">Check-in log</Link></>}{canExportPayroll(profile) && <> · <Link href={`/timesheet/export?p=${period.start}`}>⬇ Payroll export</Link></>}</p>

      {sp.ok && <p className="message" id="approve">{sp.ok}</p>}
      {sp.error && <p className="message error">{sp.error}</p>}
      <div className="card no-print">
        {openEntry
          ? <p><strong>You are clocked in</strong> since {fmtDateTime(openEntry.clock_in)}. <Link href="/id#checkin" className="button">🛡 Before you leave / Clock out</Link></p>
          : <p>You are not clocked in. <Link href="/id#checkin" className="button">▶ Clock in at the house</Link></p>}
        <p className="muted small">Clock in and out from your ID card. It checks you are at the house, and runs a short safety check before you leave.</p>
      </div>

      {isMgr && (
        <form className="row no-print" action="/timesheet">
          <input type="hidden" name="p" value={period.start} />
          <label>Staff
            <select name="staff" defaultValue={who}>
              <option value="">Everyone</option>
              {people?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </label>
          <button className="secondary">Show</button>
        </form>
      )}

      <div className="stats">
        {Object.entries(totals).map(([k, h]) => (
          <div key={k} className="stat"><strong>{h.toFixed(2)}</strong><span>hours · {k}</span></div>
        ))}
        {isMgr && <div className={`stat ${pending ? 'warn' : ''}`}><strong>{pending}</strong><span>waiting for approval</span></div>}
      </div>

      {rows.length === 0 && <p className="muted">No time recorded in this period.</p>}
      {rows.length > 0 && (
        <form action={approveTime}>
          <input type="hidden" name="p" value={period.start} />{who && <input type="hidden" name="staff" value={who} />}
          <table>
            <thead><tr>{isMgr && <th></th>}<th>Date</th>{isMgr && <th>Staff</th>}<th>In</th><th>Out</th><th>Break</th><th>Hours</th><th>Status</th>{isMgr && <th></th>}</tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  {isMgr && <td>{e.clock_out && !e.approved_at && e.profile_id !== user.id && !((ot.get(e.id) ?? 0) > 0) && <input type="checkbox" name="id" value={e.id} defaultChecked />}</td>}
                  <td>{fmtDate(localDate(e.clock_in))}<div className="muted small">{e.homes?.name}{e.notes && ` · ${e.notes}`}</div></td>
                  {isMgr && <td>{e.person?.full_name}</td>}
                  <td>{fmtDateTime(e.clock_in).split(', ').pop()}</td>
                  <td>{e.clock_out ? fmtDateTime(e.clock_out).split(', ').pop() : <span className="badge warn">On shift</span>}</td>
                  <td>{e.break_minutes ? `${e.break_minutes} min` : '—'}</td>
                  <td>{hours(e).toFixed(2)}</td>
                  <td>{e.approved_at
                    ? <><span className="badge">✓ Approved</span><div className="small">by {e.approver?.full_name ?? '—'} ({roleOf(e.approver)})<br />{fmtDateTime(e.approved_at)}</div>
                        {Number(e.ot_hours) > 0 && <div className="small">⚠ Overtime {Number(e.ot_hours).toFixed(2)} h approved by {e.otby?.full_name ?? '—'}{e.ot_reason ? ` — ${e.ot_reason}` : ''}</div>}</>
                    : e.clock_out ? <>{(ot.get(e.id) ?? 0) > 0 ? <span className="badge bad">⚠ Overtime {ot.get(e.id).toFixed(2)} h</span> : <span className="badge warn">Pending</span>}{isMgr && e.profile_id === user.id && <div className="small muted">Your own — a Program Manager approves it</div>}</> : ''}</td>
                  {isMgr && <td><button formAction={deleteTime} name="delete_id" value={e.id} className="link small">Remove</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
          {isMgr && pending > otWaiting.length && <p className="no-print"><button>Approve ticked entries</button> <span className="small muted">Shifts with overtime and your own shifts can’t be ticked — they need a Program Manager.</span></p>}
        </form>
      )}

      {isMgr && otWaiting.length > 0 && (
        <section className="card rh-urgent" id="overtime">
          <h2 style={{ marginTop: 0 }}>⚠ Overtime check</h2>
          <p className="small">These shifts go past 8 hours in a day or 40 hours in a week (Sunday–Saturday). Overtime is paid once worked, so the saving comes earlier: <strong>relief staff first, then a coordinator or manager swap, overtime last.</strong> {otBoss ? 'Approve each one with a reason.' : 'A Program Manager approves overtime.'}</p>
          {otWaiting.map((e) => {
            const room = leaderRoom(localDate(e.clock_in)).filter((p) => p.id !== e.profile_id);
            return (
              <div key={e.id} className="req-row">
                <p style={{ margin: 0 }}><strong>{e.person?.full_name}</strong> · {fmtDate(localDate(e.clock_in))} · {hours(e).toFixed(2)} h · <strong>{ot.get(e.id).toFixed(2)} h overtime</strong> · {e.homes?.name ?? ''}</p>
                <p className="small muted" style={{ margin: '2px 0' }}>Coordinators or managers who still had a swap left that week: {room.length ? room.map((p) => `${p.full_name} (${roleOf(p)}, ${p.used} of 2 used)`).join(' · ') : 'none'}</p>
                {otBoss && e.profile_id !== user.id ? (
                  <form action={approveOvertime} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                    <input type="hidden" name="id" value={e.id} /><input type="hidden" name="p" value={period.start} />{who && <input type="hidden" name="staff" value={who} />}
                    <label>Reason<select name="reason" required defaultValue=""><option value="" disabled>Choose…</option>{OT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
                    <label>Note<input name="note" maxLength={200} placeholder="optional, needed for Other" /></label>
                    <button>✅ Approve overtime</button>
                  </form>
                ) : <p className="small"><span className="badge warn">Waiting for a Program Manager</span></p>}
              </div>
            );
          })}
          <p className="muted small">Every overtime approval is saved with the approver’s name, the time and the reason, and shows in the CEO audit log and the payroll export.</p>
        </section>
      )}

      <details className="card no-print">
        <summary><strong>+ Add a missed punch</strong></summary>
        <form action={addTime}>
          <div className="row">
            {isMgr && (
              <label>Staff
                <select name="profile_id" defaultValue={who || user.id}>
                  {people?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
              </label>
            )}
            <label>House
              <select name="home_id" defaultValue={profile.home_id ?? ''}>
                <option value="">—</option>
                {homes?.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </label>
            <label>Date<input type="date" name="date" required defaultValue={today} /></label>
            <label>Start<input type="time" name="start" required /></label>
            <label>End<input type="time" name="end" required /></label>
            <label>Break (min)<input type="number" min="0" name="break_minutes" defaultValue="0" /></label>
          </div>
          <label>Reason<input name="notes" required placeholder="e.g., forgot to clock in" /></label>
          <button>Add</button>
        </form>
      </details>
    </main>
  );
}
