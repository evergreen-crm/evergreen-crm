// 🏖 The youth's "Away" tab: log a family visit, respite or camp, hospital stay; see past and coming aways.
import Link from 'next/link';
import { fmtDate, todayISO, addDaysISO } from '@/lib/options';
import { logAway, cancelAway } from '@/app/away/actions';

export default async function Away({ supabase, resident, msg = {} }) {
  const today = todayISO();
  const { data: rows, error } = await supabase.from('resident_away').select('id, away_from, back_on, reason, staff_with_youth, notes, cancelled_at, creator:created_by(full_name)')
    .eq('resident_id', resident.id).order('away_from', { ascending: false }).limit(30);
  const here = `/residents/${resident.id}?tab=away`;
  const now = (rows ?? []).find((a) => !a.cancelled_at && a.away_from <= today && a.back_on > today);
  return (
    <section>
      <h2>🏖 Away from the house</h2>
      <p className="muted small">Log planned time away (a family visit, respite or camp, a hospital stay). The house leaders are told and the <Link href={`/away?home=${resident.home_id}`}>staffing check</Link> shows those days. A <strong>missing</strong> youth is not “away”: use <Link href="/missing">🔎 Missing youth</Link>.</p>
      {msg.ok && <p className="message ok">{msg.ok}</p>}
      {msg.error && <p className="message error">{msg.error}</p>}
      {error && <p className="message error">{/resident_away/.test(error.message) ? 'Youth away is not set up yet (supabase/youth-away.sql).' : error.message}</p>}
      {now && <p className="message">Away now: {now.reason}, back {fmtDate(now.back_on)}.</p>}
      <form action={logAway} className="card stack">
        <input type="hidden" name="resident_id" value={resident.id} /><input type="hidden" name="back_to" value={here} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label>Leaves on<input type="date" name="away_from" required defaultValue={today} /></label>
          <label>Back on<input type="date" name="back_on" required defaultValue={addDaysISO(today, 2)} /></label>
          <label>Why<select name="reason" defaultValue="Family or home visit"><option>Family or home visit</option><option>Respite or camp</option><option>Hospital</option><option>Other</option></select></label>
        </div>
        <label className="check"><input type="checkbox" name="staff_with_youth" /> A staff member stays with the youth (for example in hospital)</label>
        <label>Notes (who they are with, phone number, plan for return)<input name="notes" maxLength={500} /></label>
        <button>Save away</button>
      </form>
      {(rows ?? []).length > 0 && (
        <table className="small">
          <thead><tr><th>Leaves</th><th>Back</th><th>Why</th><th>Notes</th><th></th></tr></thead>
          <tbody>{rows.map((a) => (
            <tr key={a.id} style={a.cancelled_at ? { opacity: 0.5 } : undefined}>
              <td>{fmtDate(a.away_from)}</td><td>{fmtDate(a.back_on)}</td>
              <td>{a.reason}{a.staff_with_youth && ' · staff with youth'}{a.cancelled_at && ' · cancelled'}</td>
              <td>{a.notes}{a.creator?.full_name && <div className="muted">by {a.creator.full_name}</div>}</td>
              <td>{!a.cancelled_at && a.back_on > today && (
                <form action={cancelAway}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back_to" value={here} /><button className="link small">Cancel</button></form>
              )}</td>
            </tr>))}</tbody>
        </table>
      )}
    </section>
  );
}
