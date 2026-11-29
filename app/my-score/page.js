// MY SCORE: my own Impact Score – this month, the yearly score, each part and why points were lost.
import { requireUser } from '@/lib/auth';
import ScoreView, { MonthPicker } from '@/app/impact/ScoreView';
import { monthStart, CARDS } from '@/lib/impactScore';
import NotReady from '@/app/components/NotReady';

export const dynamic = 'force-dynamic';

export default async function MyScore({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const { data: rows, error } = await supabase.from('impact_scores').select('*').eq('profile_id', user.id).order('month', { ascending: false }).limit(13);
  const month = sp.month ?? rows?.[0]?.month ?? monthStart();
  const row = (rows ?? []).find((r) => r.month === month);
  const { data: notes } = await supabase.from('impact_ratings').select('part_key, rating, note').eq('profile_id', user.id).eq('month', month);
  return (
    <main>
      <h1>📈 My Impact Score</h1>
      <p className="muted">How reliably your work is done, worked out every night from your duties, shift checklists, reports, training and signatures, plus your supervisor’s rating of the quality of your care. Reminders come first: you only lose points if something is still not done.</p>
      {error && <NotReady what="The Impact Score" file="impact-score.sql" card={false} />}
      {(rows ?? []).length > 1 && <MonthPicker months={rows} month={month} base="/my-score" />}
      {!error && !row && <section className="card"><p>Your first score will appear after tonight’s update.</p></section>}
      {row && <ScoreView row={row} history={rows} />}
      {(notes ?? []).some((n) => n.note) && (
        <section className="card"><h2>Your supervisor’s notes</h2>
          <ul>{notes.filter((n) => n.note).map((n) => <li key={n.part_key}>{CARDS[row?.card]?.parts.find((p) => p.key === n.part_key)?.label ?? n.part_key}: {n.rating}/5 – {n.note}</li>)}</ul>
        </section>
      )}
    </main>
  );
}
