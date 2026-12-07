// The form to create or edit a job posting (plan B5).
import { savePosting } from './actions';
import { EMPLOYMENT_TYPES, SHIFT_TEAMS, REGIONS } from '@/lib/jobs';
import { POSITIONS, positionKeyFor } from '@/lib/questionnaire';
import { BC_PLACES } from '@/lib/bcPlaces';
import { PATTERNS } from '@/lib/shiftPattern';
import ShiftPattern from '@/app/components/ShiftPattern';

const defaultPattern = (p) => (p.employment_type === 'Casual / relief' ? 'relief' : p.employment_type === 'Part-time' ? 'part' : !p.shift_team && p.questionnaire && p.questionnaire !== 'cyw' ? 'office' : 'full');

export default function PostingForm({ p = {}, positions = [], disabled = false }) {
  return (
    <form action={savePosting}>
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="row">
          <label>Job title *<input name="title" required maxLength={120} defaultValue={p.title ?? ''} placeholder="Youth Care Worker — awake nights" /></label>
          <label>Position (wage grid)
            <select name="position" defaultValue={p.position ?? ''}>
              <option value="">—</option>{positions.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        <label>Application questions (screening, assets, interview)
          <select name="questionnaire" defaultValue={p.questionnaire ?? ''}>
            <option value="">Pick from the job title{p.title ? ` (now: ${POSITIONS[positionKeyFor(p)].title})` : ''}</option>
            {Object.entries(POSITIONS).map(([k, v]) => <option key={k} value={k}>{v.title}</option>)}
          </select>
        </label>
        <div className="row">
          <label>Program
            <select name="program" defaultValue={p.program ?? 'Both'}><option value="MCFD">MCFD (children and youth)</option><option value="CLBC">CLBC (adults)</option><option value="Both">Both</option></select>
          </label>
          <label>Region (Careers page tab)<select name="region" defaultValue={p.region ?? ''}><option value="">Automatic (from the city or town)</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label>City or town (start typing)<input name="location" list="bc-places" maxLength={120} defaultValue={p.location ?? ''} placeholder="e.g. Surrey" autoComplete="off" />
            <datalist id="bc-places">{BC_PLACES.map((x) => <option key={x.name} value={x.name}>{x.region}</option>)}</datalist></label>
        </div>
        <div className="row">
          <label>Full-time or part-time
            <select name="employment_type" defaultValue={p.employment_type ?? 'Full-time'}>{EMPLOYMENT_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label>Shift team
            <select name="shift_team" defaultValue={p.shift_team ?? ''}><option value="">—</option>{SHIFT_TEAMS.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label>Hours a week<input name="hours_per_week" type="number" min="1" max="60" step="0.5" defaultValue={p.hours_per_week ?? ''} /></label>
        </div>
        <fieldset style={{ border: '1px solid var(--border, #ddd)', borderRadius: 8, padding: '8px 12px', margin: '8px 0' }}>
          <legend><strong>Shift pattern</strong> — pick the one you want; applicants see the same picture</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            {Object.entries(PATTERNS).map(([k, pt]) => (
              <label key={k} className="card" style={{ margin: 0, padding: 8, cursor: 'pointer', display: 'block' }}>
                <span style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                  <input type="radio" name="shift_pattern" value={k} defaultChecked={(p.shift_pattern ?? defaultPattern(p)) === k} style={{ width: 'auto' }} />
                  <strong>{pt.label}</strong>{pt.hours ? <span className="small muted"> · {pt.hours} h/week</span> : null}
                </span>
                <ShiftPattern team={p.shift_team && p.shift_team !== 'Any' ? p.shift_team : 'Day'} kind={k} compact title={false} />
                {pt.grid && <span className="small muted">{pt.note}</span>}
              </label>
            ))}
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>Times in the pictures follow the shift team above (day 7–3, evening 3–11, awake night 11–7). The job type and hours a week are filled in from the pattern if you leave them as they are.</p>
        </fieldset>
        <div className="row">
          <label>Wage from * (to publish)<input name="wage_min" inputMode="decimal" defaultValue={p.wage_min ?? ''} placeholder="25.50" /></label>
          <label>Wage to<input name="wage_max" inputMode="decimal" defaultValue={p.wage_max ?? ''} placeholder="28.75" /></label>
          <label>Per<select name="wage_unit" defaultValue={p.wage_unit ?? 'hour'}><option value="hour">hour</option><option value="year">year</option></select></label>
          <label>Closing date<input name="closing_date" type="date" defaultValue={p.closing_date ?? ''} /></label>
        </div>
        <p className="muted small">B.C. pay transparency rules require the wage or wage range on public job postings. Use the range from the <a href="/hr/wage-grid">Wage grid</a> for the position.</p>
        <label>Summary (first thing applicants read)<textarea name="summary" rows={3} maxLength={3000} defaultValue={p.summary ?? ''} /></label>
        <label>What you’ll do (one point per line)<textarea name="duties" rows={4} maxLength={4000} defaultValue={p.duties ?? ''} /></label>
        <label>What you need (one point per line)<textarea name="requirements" rows={4} maxLength={4000} defaultValue={p.requirements ?? ''} /></label>
        <label className="check"><input type="checkbox" name="drives" defaultChecked={!!p.drives} /> This job drives the people in care (asks about a B.C. driver’s licence)</label>
        <p>{p.id ? <button>Save posting</button> : <>
          <button name="publish" value="1">Create and publish</button>{' '}
          <button name="publish" value="0" className="secondary">Create (draft)</button></>}
        </p>
      </fieldset>
    </form>
  );
}
