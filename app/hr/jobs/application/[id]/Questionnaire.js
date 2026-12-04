// The position's questionnaire for the hiring team: the applicant's answers with 0–3 scores, the automatic
// "meets essentials" check, interview questions to score, the reference-check questions and the scoring guide.
import { questionnaireFor, CONDITIONS, REFERENCE_QUESTIONS, SCORES, screenIn } from '@/lib/questionnaire';
import { fmtDate } from '@/lib/options';
import { saveScores } from '../../actions';
import ShiftPattern from '@/app/components/ShiftPattern';
import { patternsFor } from '@/lib/shiftPattern';

const yn = (v) => ({ yes: 'Yes', no: 'No', skip: 'Prefer not to answer' }[v] ?? '—');
function Pick({ name, value, disabled }) {
  return (
    <select name={name} defaultValue={value ?? ''} disabled={disabled} aria-label="Score" style={{ width: 'auto' }}>
      <option value="">Score…</option>
      {SCORES.map(([n, label]) => <option key={n} value={n}>{n} – {label.split(':')[0].split(',')[0]}</option>)}
    </select>
  );
}

export default function Questionnaire({ a, edit }) {
  const x = a.answers ?? {};
  const p = questionnaireFor(a.posting);
  const sc = a.hr_scores ?? {};
  const r = screenIn(x, a.posting, sc);
  const s = x.screen ?? {};
  const av = x.availability ?? {};
  const old = !x.screen; // sent before the questionnaire was added

  return (
    <section className="card">
      <h2 style={{ marginTop: 0 }}>Questionnaire: {p.title}</h2>
      {old
        ? <p className="small muted">This application was sent before the position questionnaire was added. Use the interview questions below.</p>
        : <div className={`message ${r.essentials.meets ? 'ok' : ''}`}>
            <strong>{r.essentials.meets ? '✅ Meets the essentials' : '❌ Does not meet the essentials'}</strong>
            {!r.essentials.meets && <> – missing: {r.essentials.gaps.join(', ')}</>}
            <div className="small">
              Experience scores: {r.scored ? `${r.exTotal} of ${r.exMax}` : 'not scored yet'}
              {r.scored && (r.pass ? ' · ✅ screen in (every EX scored 2 or more)' : ' · ❌ screen out unless the team agrees (an EX scored under 2)')}
              {' · '}Assets: {r.assets} of {r.assetMax}
              {r.interviewDone > 0 && ` · Interview: ${r.interviewTotal} of ${r.interviewMax} (${r.interviewDone} of ${p.interview.length} questions scored)`}
            </div>
          </div>}

      <form action={saveScores}>
        <input type="hidden" name="id" value={a.id} />
        {!old && <>
          <h3>Screening questions (score each “yes”, 0–3)</h3>
          {[['ed1', 'ED1', p.ed], ...p.ex.map((q, i) => [`ex${i + 1}`, `EX${i + 1}`, q])].map(([k, label, q]) => (
            <div key={k} style={{ borderTop: '1px solid var(--border, #ddd)', padding: '8px 0' }}>
              <p className="small" style={{ margin: 0 }}><strong>{label}.</strong> {q}</p>
              <p style={{ margin: '4px 0' }}><strong>{yn(s[k])}</strong>{s[`${k}_why`] ? <span style={{ whiteSpace: 'pre-wrap' }}> — {s[`${k}_why`]}</span> : ''}</p>
              {k !== 'ed1' && <Pick name={`ex.${k}`} value={sc.ex?.[k]} disabled={!edit} />}
            </div>))}

          <h3>Asset qualifications</h3>
          <ul className="small">{p.aq.map((q, i) => { const v = x.assets?.[`aq${i + 1}`]; return (
            <li key={i}>{v === 'yes' ? '✅' : '·'} {q}: <strong>{yn(v)}</strong>{x.assets?.[`aq${i + 1}_note`] ? ` — ${x.assets[`aq${i + 1}_note`]}` : ''}</li>); })}</ul>

          <h3>Availability</h3>
          <p className="small">Can start {av.date ? fmtDate(av.date) : '—'} · Open to: {(av.types ?? []).join(', ') || '—'} · Shifts: {(av.shifts ?? []).join(', ') || '—'}</p>
          {(() => { const pt = patternsFor(av, a.posting); return (<>
            {pt.teams.map((t) => pt.kinds.map((k) => <ShiftPattern key={t + k} team={t} kind={k} compact />))}
            {pt.casual && <p className="small">Also open to casual / relief shifts.</p>}
            {pt.noWeekends && <p className="small">⚠️ Did not tick weekends (teams work every other weekend).</p>}
          </>); })()}

          <h3>Conditions of employment</h3>
          <ol className="small">{CONDITIONS.map((c) => { const v = x.conditions?.[c.key]; return (
            <li key={c.key}>{c.q} <strong>{c.history && v === 'yes' ? '⚠️ Yes' : yn(v)}</strong>
              {c.history && v === 'yes' && <><div style={{ whiteSpace: 'pre-wrap' }}>“{x.conditions[`${c.key}_detail`] ?? ''}”</div>
                <div className="muted">Not an automatic screen-out. Ask about it in the interview and check with references. Never hold it against someone if it was linked to a disability, pregnancy, family status or another protected ground.</div></>}
            </li>); })}</ol>
          <p className="small">May we contact the current employer: <strong>{x.refs_contact_current || '—'}</strong></p>
        </>}

        {a.prescreen_id && !(sc.interview ?? []).some((v) => v !== null && v !== undefined && v !== '') ? <>
          <h3>Interview questions to ask</h3>
          <p className="message small">This applicant has a screening file, so the interview is scored once, there: <a href={`/hr/prescreen/${a.prescreen_id}?tab=interview`}>open the interview on the screening file</a>. These position questions are shown there too.</p>
          <ol className="small">{p.interview.map((q) => <li key={q}>{q}</li>)}</ol>
        </> : <>
        <h3>Interview questions (score 0–3 and add notes)</h3>
        {a.prescreen_id && <p className="muted small">Scored here before the screening file was opened. New interviews are scored on the <a href={`/hr/prescreen/${a.prescreen_id}?tab=interview`}>screening file</a>.</p>}
        {p.interview.map((q, i) => (
          <div key={i} style={{ borderTop: '1px solid var(--border, #ddd)', padding: '8px 0' }}>
            <p className="small" style={{ margin: '0 0 4px' }}><strong>{i + 1}.</strong> {q}</p>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Pick name={`interview.${i}`} value={sc.interview?.[i]} disabled={!edit} />
              <textarea name={`note.${i}`} rows={2} maxLength={1500} defaultValue={sc.notes?.[i] ?? ''} disabled={!edit} placeholder="Notes" style={{ flex: 1 }} />
            </div>
          </div>))}
        </>}
        {edit && <p><button className="small">Save scores and notes</button>{sc.by_name && <span className="small muted"> Last saved by {sc.by_name} {sc.at ? fmtDate(sc.at.slice(0, 10)) : ''}</span>}</p>}
      </form>

      <details>
        <summary className="small">Reference-check questions</summary>
        <ol className="small">{REFERENCE_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
      </details>
      <details>
        <summary className="small">Scoring guide</summary>
        <ul className="small">{SCORES.map(([n, l]) => <li key={n}><strong>{n}</strong> – {l}</li>)}</ul>
        <p className="small">Screen in when the essentials are met and every EX scores 2 or more. Assets break ties. Score each answer on its own, using only what the applicant wrote or said.</p>
      </details>
    </section>
  );
}
