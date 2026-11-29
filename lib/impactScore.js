// Performance and Impact Score (policy ECC-HR-PERF-2026-001, approved Nov 29 2026).
// Each staff member gets a score out of 100 every month from a scorecard for their position (Appendix A of the policy).
// Automatic parts come from records the CRM already holds; rated parts come from the supervisor's 1-5 rating;
// mixed parts are half each. A month's score is earned ÷ available × 100, so parts not rated yet don't pull it down
// ("provisional"). Visible-only until May 29 2027: nothing here touches pay, badges or promotion.
import { policySignStatus } from '@/lib/policyDue';

export const VISIBLE_ONLY_UNTIL = '2027-05-29';
const A = 'auto', R = 'rated', M = 'mixed';
const p = (key, label, points, src, measure, how) => ({ key, label, points, src, measure, how });

// measure: docs, duties, safety, training, attendance, shiftlead, house, homes_safety, agency, team_pc, leaders,
// staffing, workforce, occupancy. Rated parts have no measure.
export const CARDS = {
  frontline: { title: 'Care worker (CYW / CSW)', rater: 'Program Coordinator', parts: [
    p('docs', 'Duties and documentation', 35, A, 'docs', 'Shift checklists signed by the end of the shift; duty tasks done on time with proof'),
    p('safety', 'Safety reporting', 15, A, 'safety', 'Incident reports entered within 24 hours; medication given within an hour of the time'),
    p('training', 'Training and compliance', 10, A, 'training', 'Certificates current; policies signed within 14 days'),
    p('care', 'Quality of care', 25, R, null, 'Care-plan goals, file spot-checks, feedback from youth, families, social workers and CLBC'),
    p('reliability', 'Reliability and teamwork', 10, M, 'attendance', 'Half from attendance (no-shows, late arrivals); half rated for covering shifts and teamwork'),
    p('growth', 'Growth', 5, R, null, 'Extra training, ideas used, helping new staff')] },
  team_leader: { title: 'Team Leader', rater: 'Program Coordinator', parts: [
    p('docs', 'Own documentation', 25, A, 'docs', 'Same as a care worker'),
    p('safety', 'Safety reporting', 15, A, 'safety', 'Same as a care worker'),
    p('training', 'Training and compliance', 10, A, 'training', 'Includes the leadership course'),
    p('care', 'Quality of care', 20, R, null, 'As for a care worker'),
    p('shiftlead', 'Shift leadership', 20, A, 'shiftlead', 'Every shift checklist in their house signed on the days they led'),
    p('growth', 'Growth', 10, R, null, 'Mentoring and coaching newer staff')] },
  pc: { title: 'Program Coordinator', rater: 'Program Manager', parts: [
    p('duties', 'Own duties', 20, A, 'duties', 'Coordinator duties done on time with proof'),
    p('house', 'House compliance', 25, A, 'house', 'Average score of the staff in their house'),
    p('safety_oversight', 'Safety oversight', 15, A, 'homes_safety', 'Incidents in their house reviewed by a manager within 7 days'),
    p('supervision', 'Staff supervision', 15, M, 'training_team', 'Half: their team’s training and policy compliance; half rated (supervisions, onboarding)'),
    p('outcomes', 'Outcomes', 15, R, null, 'Care plans reviewed on time; social worker and CLBC feedback'),
    p('growth', 'Growth', 10, R, null, 'Development of self and team')] },
  pm: { title: 'Program Manager', rater: 'Director of Operations', parts: [
    p('duties', 'Own duties', 15, A, 'duties', 'Manager duties done on time with proof'),
    p('program', 'Program compliance across homes', 25, A, 'house', 'Average score of the staff in the homes they manage'),
    p('audits', 'Licensing and audits', 15, M, 'homes_safety', 'Half: incident reviews on time; half rated (inspections, accreditation evidence)'),
    p('coordinators', 'Leading coordinators', 15, M, 'team_pc', 'Half: average score of their coordinators; half rated (turnover, development)'),
    p('outcomes', 'Outcomes and funder relations', 20, R, null, 'Resident outcomes; MCFD and CLBC feedback'),
    p('budget', 'Budget', 10, R, null, 'Homes within budget; overtime controlled')] },
  clinical_lead: { title: 'Clinical Lead', rater: 'CEO', parts: [
    p('reviews', 'Clinical reviews on time', 25, A, 'duties', 'Clinical duties done by the due date'),
    p('bsp', 'Behaviour support plans current', 20, R, null, 'Every resident who needs a plan has a current one'),
    p('restraint', 'Restraint and incident review', 20, M, 'homes_safety', 'Half: incident reviews on time across all homes; half rated (trends acted on)'),
    p('training_given', 'Training delivered', 15, R, null, 'Clinical training given as scheduled'),
    p('outcomes', 'Resident outcomes', 15, R, null, 'Progress on clinical and behaviour goals'),
    p('training', 'Own training and compliance', 5, A, 'training', 'Certificates current; policies signed')] },
  hr: { title: 'HR', rater: 'Executive Director', parts: [
    p('duties', 'HR duties on time', 30, A, 'duties', 'Role charter duties done on time with proof'),
    p('workforce', 'Workforce compliance', 30, A, 'workforce', 'Average training and policy compliance of all staff'),
    p('hiring', 'Hiring and onboarding speed', 15, R, null, 'Days to fill vacancies; onboarding finished on time'),
    p('retention', 'Retention and staff survey', 15, R, null, 'Turnover; staff survey'),
    p('accuracy', 'Accuracy and confidentiality', 10, R, null, 'Personnel file audits; no privacy breaches')] },
  payroll: { title: 'Payroll', rater: 'Executive Director', parts: [
    p('pay', 'Pay accurate and on time', 40, R, null, 'Pay runs on time; corrections needed'),
    p('filings', 'Filings and payroll duties on time', 45, A, 'duties', 'CRA remittances, WorkSafeBC, T4s and other payroll duties'),
    p('recon', 'Reconciliations', 15, R, null, 'Monthly payroll reconciliation clean')] },
  doo: { title: 'Director of Operations', rater: 'Executive Director', parts: [
    p('agency', 'Agency-wide compliance', 25, A, 'agency', 'Average score of all care staff'),
    p('trends', 'Incident and complaint trends', 20, M, 'homes_safety', 'Half: incident reviews on time; half rated (trends acted on)'),
    p('staffing', 'Staffing coverage', 15, A, 'staffing', 'Scheduled shifts that had someone assigned'),
    p('pms', 'Developing Program Managers', 15, R, null, 'Program Manager scores and development'),
    p('duties', 'Own duties', 15, A, 'duties', 'Role charter duties on time'),
    p('occupancy', 'Occupancy', 10, A, 'occupancy', 'Beds filled against capacity')] },
  ed: { title: 'Executive Director', rater: 'CEO', parts: [
    p('contracts', 'Funder contract compliance and renewals', 25, R, null, 'MCFD and CLBC contracts met and renewed'),
    p('agency', 'Overall agency score', 20, A, 'agency', 'Average score of all care staff'),
    p('finance', 'Finances within budget', 20, R, null, 'Budget against actual'),
    p('leaders', 'Leadership team scores', 15, A, 'leaders', 'Average score of the leadership team'),
    p('accreditation', 'Accreditation readiness', 10, R, null, 'COA evidence current'),
    p('duties', 'Own duties', 10, A, 'duties', 'Duties on time')] },
  cso: { title: 'Chief Strategic Officer', rater: 'CEO', parts: [
    p('plan', 'Strategic plan milestones', 35, R, null, 'Milestones met on time'),
    p('funding', 'Funding and RFQ wins', 25, R, null, 'Proposals submitted and won'),
    p('forecast', 'Growth forecast accuracy', 15, R, null, 'Forecast against actual'),
    p('partners', 'Partnerships', 15, R, null, 'New and renewed partnerships'),
    p('duties', 'Own duties', 10, A, 'duties', 'Role charter duties on time')] },
  ceo: { title: 'CEO', rater: 'Board', parts: [
    p('results', 'Agency results', 40, M, 'agency', 'Half: all-homes score; half rated by the Board (audits, finances)'),
    p('strategy', 'Strategy delivered', 20, R, null, 'Strategic plan delivered'),
    p('risk', 'Risk and safety', 20, M, 'homes_safety', 'Half: incident reviews on time; half rated (risk register)'),
    p('culture', 'Culture', 10, R, null, 'Retention; staff survey'),
    p('board', 'Board reporting', 10, A, 'duties', 'Board reports and other duties on time')] },
};
const CARD_OF = { cyw: 'frontline', csw: 'frontline', team_leader: 'team_leader', pc: 'pc', pm: 'pm', clinical_lead: 'clinical_lead',
  hr: 'hr', payroll: 'payroll', doo: 'doo', ed: 'ed', cso: 'cso', ceo: 'ceo' };
const OWN = ['docs', 'duties', 'safety', 'training', 'attendance'];
const LEADER_CARDS = ['pc', 'pm', 'clinical_lead', 'hr', 'payroll', 'doo', 'cso'];
const CARE_CARDS = ['frontline', 'team_leader'];
export const RATING_SHARE = { 5: 1, 4: 0.8, 3: 0.6, 2: 0.4, 1: 0.2 };
export const BANDS = [
  { min: 95, name: 'Outstanding', tone: 'ok', icon: '🌟' }, { min: 90, name: 'Strong', tone: 'ok', icon: '✅' }, { min: 80, name: 'Meets expectations', tone: '', icon: '👍' },
  { min: 70, name: 'Needs improvement', tone: 'warn', icon: '⚠️' }, { min: 0, name: 'Concern', tone: 'bad', icon: '🔴' }];
export const SRC_ICON = { auto: '🤖', rated: '👤', mixed: '🤝' };
export const KIND_ICON = { Duty: '📋', 'Shift checklist': '📝', 'Incident report': '🚨', Medication: '💊', Certificate: '🎓', Policy: '📘', Attendance: '⏰' };
export const bandOf = (s) => (s == null ? null : BANDS.find((b) => s >= b.min));
// A care worker's month is only put in a band when it rests on enough records (policy v1.1 §3.4).
export const MIN_ITEMS = 10;
export const enoughItems = (row) => !row || !CARE_CARDS.includes(row.card) || (row.items ?? 0) >= MIN_ITEMS;

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
const ratio = (got, of) => (of > 0 ? got / of : null);
const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
export const monthStart = (d = new Date()) => `${iso(d).slice(0, 7)}-01`;
export const prevMonth = (m) => { const t = new Date(`${m}T12:00:00Z`); t.setUTCMonth(t.getUTCMonth() - 1); return iso(t).slice(0, 8) + '01'; };
const monthEnd = (m) => { const t = new Date(`${m}T12:00:00Z`); t.setUTCMonth(t.getUTCMonth() + 1); t.setUTCDate(0); return iso(t); };

// Duty task credit (policy 3.2): on time 1, up to 3 days late 0.5 (safety-critical 0), later or open 0.
function credit(it, upto) {
  const done = it.closed_at ? String(it.closed_at).slice(0, 10) : null;
  if (done && done <= it.due_date) return 1;
  if (done && done <= addDays(it.due_date, 3) && !it.critical) return 0.5;
  if (!done && addDays(it.due_date, 3) > upto && !it.critical) return null; // still inside the grace period: not counted yet
  return 0;
}

export async function computeMonth(admin, month, { today = iso(new Date()) } = {}) {
  const start = month, end0 = monthEnd(month);
  const upto = end0 < today ? end0 : addDays(today, -1);
  if (upto < start) return { month, people: 0 };

  const q = (x) => x.then((r) => { if (r.error) throw new Error(r.error.message); return r.data ?? []; });
  const [people, details, rates, managed, items, shifts, checks, incidents, meds, certs, absences, homes, residents, policies, versions, acks, ratings] = await Promise.all([
    q(admin.from('profiles').select('id, full_name, role, level, staff_group, home_id, created_at, active').eq('active', true).in('role', ['staff', 'manager', 'admin'])),
    q(admin.from('staff_details').select('profile_id, position, also_roles, program, hire_date')),
    q(admin.from('pay_rates').select('position, position_key')),
    q(admin.from('manager_homes').select('profile_id, home_id')),
    q(admin.from('action_items').select('id, owner_id, title, due_date, closed_at, status, excused_at, duty_id, duties(safety_critical)').gte('due_date', start).lte('due_date', upto).not('owner_id', 'is', null)),
    q(admin.from('shifts').select('profile_id, home_id, shift_date').gte('shift_date', start).lte('shift_date', upto)),
    q(admin.from('shift_checklists').select('id, profile_id, home_id, shift_date, shift, status, signed_at, ends_at').gte('shift_date', start).lte('shift_date', upto)),
    q(admin.from('incidents').select('id, home_id, reported_by, occurred_on, created_at, manager_review_at').gte('occurred_on', addDays(start, -7)).lte('occurred_on', upto)),
    q(admin.from('med_administrations').select('given_by, admin_date, scheduled_time, given_at, status').gte('admin_date', start).lte('admin_date', upto).not('given_by', 'is', null)),
    q(admin.from('certifications').select('profile_id, cert_type, issued_on, expires_on')),
    q(admin.from('shift_absences').select('profile_id, shift_date, status').gte('shift_date', start).lte('shift_date', upto)),
    q(admin.from('homes').select('id, name, capacity')),
    q(admin.from('residents').select('home_id, admission_date, discharge_date')),
    q(admin.from('policies').select('id, title, code, applies_to, applies_roles, current_version_id').eq('active', true).eq('require_signature', true)),
    q(admin.from('policy_versions').select('id, published_at')),
    q(admin.from('policy_acks').select('policy_version_id, profile_id, signed_at').lte('signed_at', `${upto}T23:59:59Z`)),
    q(admin.from('impact_ratings').select('profile_id, part_key, rating').eq('month', month)),
  ]);

  const posKey = Object.fromEntries(rates.map((r) => [r.position, r.position_key]));
  const det = Object.fromEntries(details.map((d) => [d.profile_id, d]));
  const cardOf = (pid) => {
    const d = det[pid];
    const k = posKey[d?.position];
    if (k === 'board') return null;
    if (CARD_OF[k]) return CARD_OF[k];
    if (CARD_OF[(d?.also_roles ?? [])[0]]) return CARD_OF[d.also_roles[0]];
    // No position on file: go by access level (1 frontline, 2 PC / HR / Payroll, 3 PM, 4 DoO, 5 ED, 6 CSO, 7 CEO).
    const x = people.find((y) => y.id === pid);
    if (x?.staff_group === 'hr') return 'hr';
    if (x?.staff_group === 'payroll') return 'payroll';
    return { 2: 'pc', 3: 'pm', 4: 'doo', 5: 'ed', 6: 'cso', 7: 'ceo' }[x?.level] ?? 'frontline';
  };
  const staff = people.filter((x) => (x.role !== 'admin' || det[x.id]?.position) && cardOf(x.id));
  const homesOf = (pid) => { const me = people.find((x) => x.id === pid); return new Set([me?.home_id, ...managed.filter((m) => m.profile_id === pid).map((m) => m.home_id)].filter(Boolean)); };
  const by = (arr, k) => { const o = {}; for (const r of arr) (o[r[k]] ??= []).push(r); return o; };
  const itemsBy = by(items, 'owner_id'), shiftsBy = by(shifts, 'profile_id'), checksBy = by(checks, 'profile_id');
  const incBy = by(incidents.filter((i) => i.occurred_on >= start), 'reported_by'), medsBy = by(meds, 'given_by'), absBy = by(absences, 'profile_id');
  const certsBy = by(certs, 'profile_id');
  const rated = {}; for (const r of ratings) (rated[r.profile_id] ??= {})[r.part_key] = r.rating;
  const offDays = (pid) => new Set((absBy[pid] ?? []).filter((a) => ['Called in', 'Excused'].includes(a.status)).map((a) => a.shift_date));

  // Policy compliance at the end of the month, using the 14-day rule (lib/policyDue).
  const signed = new Set(acks.map((a) => `${a.policy_version_id}:${a.profile_id}`));
  const vmap = Object.fromEntries(versions.map((v) => [v.id, v]));
  const polStatus = policySignStatus({ people: staff, details: det, policies, versions: vmap, signed, today: upto });

  const M_ = {};   // measure results per person: { ratio, lost: [] }
  const lostOf = {};
  const own = (pid) => {
    const off = offDays(pid), lost = [];
    // Duty tasks
    let dGot = 0, dOf = 0;
    for (const it of itemsBy[pid] ?? []) {
      if (it.excused_at || off.has(it.due_date)) continue;
      const c = credit({ ...it, critical: !!it.duties?.safety_critical }, upto);
      if (c === null) continue;
      dGot += c; dOf += 1;
      if (c < 1) lost.push({ kind: 'Duty', id: it.id, title: it.title, due: it.due_date, what: c === 0.5 ? 'done up to 3 days late (half credit)' : it.closed_at ? 'done more than 3 days late' : 'not done' });
    }
    // Shift checklists (documentation): signed before the shift ended (+1 hour) = 1; same/next day = 0.5; not signed = 0.
    let cGot = 0, cOf = 0;
    for (const c of checksBy[pid] ?? []) {
      if (off.has(c.shift_date)) continue;
      cOf += 1;
      const s = c.signed_at ? new Date(c.signed_at) : null, e = c.ends_at ? new Date(c.ends_at) : null;
      if (s && (!e || s <= new Date(+e + 3600000))) cGot += 1;
      else if (s && e && s <= new Date(+e + 30 * 3600000)) { cGot += 0.5; lost.push({ kind: 'Shift checklist', title: `${c.shift} shift`, due: c.shift_date, what: 'signed after the shift ended (half credit)' }); }
      else lost.push({ kind: 'Shift checklist', title: `${c.shift} shift`, due: c.shift_date, what: 'not signed' });
    }
    // Safety: incidents entered within 24 h (72 h = half); medication given within an hour of the time.
    let sGot = 0, sOf = 0;
    for (const i of incBy[pid] ?? []) {
      sOf += 1;
      const h = (new Date(i.created_at) - new Date(`${i.occurred_on}T23:59:59`)) / 3600000;
      if (h <= 24) sGot += 1; else { if (h <= 72) sGot += 0.5; lost.push({ kind: 'Incident report', title: 'Incident', due: i.occurred_on, what: h <= 72 ? 'entered 1–3 days later (half credit)' : 'entered more than 3 days later' }); }
    }
    let late = 0;
    for (const m of medsBy[pid] ?? []) {
      sOf += 1;
      if (!m.given_at || !m.scheduled_time) { sGot += 1; continue; }
      const diff = Math.abs(new Date(m.given_at) - new Date(`${m.admin_date}T${m.scheduled_time}`)) / 60000;
      if (diff <= 60) sGot += 1; else late++;
    }
    if (late) lost.push({ kind: 'Medication', title: `${late} dose(s)`, due: upto, what: 'given more than an hour from the scheduled time' });
    // Training: certificates current at month end; policies signed within 14 days.
    const latest = {}; for (const c of certsBy[pid] ?? []) { const o = latest[c.cert_type]; if (!o || (c.issued_on ?? '') > (o.issued_on ?? '')) latest[c.cert_type] = c; }
    const cs = Object.values(latest), expired = cs.filter((c) => c.expires_on && c.expires_on < upto);
    for (const c of expired) lost.push({ kind: 'Certificate', title: c.cert_type, due: c.expires_on, what: 'expired' });
    const ps = polStatus[pid] ?? { need: 0, late: [] };
    for (const l of ps.late) lost.push({ kind: 'Policy', title: l.code ? `${l.title} (${l.code})` : l.title, due: l.due, what: 'not signed within 14 days' });
    const training = avg([ratio(cs.length - expired.length, cs.length), ratio(ps.need - ps.late.length, ps.need)]);
    // Attendance: no-show = 1 missed, late arrival / running late = 0.5, out of shifts scheduled.
    const sh = (shiftsBy[pid] ?? []).length;
    const pen = (absBy[pid] ?? []).reduce((t, a) => t + (a.status === 'No-show' ? 1 : ['Late arrival', 'Running late'].includes(a.status) ? 0.5 : 0), 0);
    for (const a of absBy[pid] ?? []) if (['No-show', 'Late arrival', 'Running late'].includes(a.status)) lost.push({ kind: 'Attendance', title: a.status, due: a.shift_date, what: a.status === 'No-show' ? 'no-show' : 'late arrival (half)' });
    lostOf[pid] = lost;
    return {
      duties: ratio(dGot, dOf), docs: ratio(dGot + cGot, dOf + cOf), safety: ratio(sGot, sOf), training,
      attendance: sh ? Math.max(0, 1 - pen / sh) : null,
      n: { duties: dOf, docs: dOf + cOf, safety: sOf, training: cs.length + ps.need, attendance: sh },
    };
  };
  for (const x of staff) M_[x.id] = own(x.id);

  // Pass 1: personal score for everyone (team measures left out), used for house and leader averages.
  const card = Object.fromEntries(staff.map((x) => [x.id, cardOf(x.id)]));
  const personal = {};
  const scorePerson = (pid, team) => {
    const c = CARDS[card[pid]];
    let earned = 0, available = 0;
    const parts = c.parts.map((pt) => {
      const r = rated[pid]?.[pt.key];
      // Own measures: nothing due this month = nothing missed = full credit. Team measures: no data = not counted.
      const auto = !pt.measure ? undefined : OWN.includes(pt.measure) ? (M_[pid][pt.measure] ?? 1) : (team?.[pt.measure] ?? null);
      let e = 0, a = 0;
      const half = pt.src === M ? 0.5 : 1;
      if (pt.src !== R) {
        const v = auto ?? null;
        if (v != null) { e += v * pt.points * half; a += pt.points * half; }
      }
      if (pt.src !== A && r) { e += RATING_SHARE[r] * pt.points * half; a += pt.points * half; }
      earned += e; available += a;
      const n = OWN.includes(pt.measure) ? M_[pid].n[pt.measure] : null;
      return { key: pt.key, label: pt.label, points: pt.points, src: pt.src, auto: pt.src === R ? null : auto ?? null, n, rating: r ?? null, earned: Math.round(e * 10) / 10, available: a };
    });
    // Records the automatic parts were based on (each measure counted once).
    const seen = new Set(); let items = 0;
    for (const pt of c.parts) if (OWN.includes(pt.measure) && !seen.has(pt.measure)) { seen.add(pt.measure); items += M_[pid].n[pt.measure]; }
    return { parts, items, earned: Math.round(earned * 10) / 10, available, score: available ? Math.round((earned / available) * 1000) / 10 : null };
  };
  for (const x of staff) personal[x.id] = scorePerson(x.id, {}).score;

  // Team measures
  const careStaff = staff.filter((x) => CARE_CARDS.includes(card[x.id]));
  const houseAvg = (homeSet) => avg(careStaff.filter((x) => homeSet.has(x.home_id)).map((x) => personal[x.id]));
  const agency = avg(careStaff.map((x) => personal[x.id]));
  const reviewRatio = (homeSet) => {
    const inc = incidents.filter((i) => i.occurred_on >= addDays(start, -7) && addDays(i.occurred_on, 7) <= upto && (!homeSet || homeSet.has(i.home_id)));
    if (!inc.length) return null;
    return inc.filter((i) => i.manager_review_at && String(i.manager_review_at).slice(0, 10) <= addDays(i.occurred_on, 7)).length / inc.length;
  };
  const allHomes = new Set(homes.map((h) => h.id));
  const teamFor = (pid) => {
    const hs = homesOf(pid), cd = card[pid];
    const wide = ['clinical_lead', 'doo', 'ed', 'ceo'].includes(cd);
    const t = {
      house: houseAvg(hs) == null ? null : houseAvg(hs) / 100,
      homes_safety: reviewRatio(wide ? null : hs),
      agency: agency == null ? null : agency / 100,
      training_team: avg(careStaff.filter((x) => hs.has(x.home_id)).map((x) => M_[x.id].training)),
      workforce: avg(staff.map((x) => M_[x.id].training)),
      team_pc: avg(staff.filter((x) => card[x.id] === 'pc' && [...homesOf(x.id)].some((h) => hs.has(h))).map((x) => personal[x.id])),
      leaders: avg(staff.filter((x) => LEADER_CARDS.includes(card[x.id])).map((x) => personal[x.id])),
    };
    if (t.team_pc != null) t.team_pc /= 100;
    if (t.leaders != null) t.leaders /= 100;
    if (cd === 'team_leader') {
      const days = new Set((shiftsBy[pid] ?? []).map((s) => `${s.home_id}:${s.shift_date}`));
      const led = checks.filter((c) => days.has(`${c.home_id}:${c.shift_date}`));
      t.shiftlead = led.length ? led.filter((c) => c.status === 'Signed').length / led.length : null;
    }
    if (cd === 'doo') {
      const all = shifts.length; // shifts table holds assigned and open shifts
      const open = shifts.filter((s) => !s.profile_id).length; t.staffing = all ? 1 - open / all : null;
      const cap = homes.reduce((s, h) => s + (h.capacity ?? 0), 0);
      const inCare = residents.filter((r) => r.admission_date && r.admission_date <= upto && (!r.discharge_date || r.discharge_date > start)).length;
      t.occupancy = cap ? Math.min(1, inCare / cap) : null;
    }
    for (const k of ['house', 'homes_safety', 'agency', 'training_team', 'workforce', 'team_pc', 'leaders', 'shiftlead', 'staffing', 'occupancy'])
      if (!(k in t)) t[k] = undefined;
    return t;
  };

  // Pass 2: full score with team measures, saved.
  const rows = staff.map((x) => {
    const s = scorePerson(x.id, teamFor(x.id));
    // Only list misses that count on this person's scorecard.
    const used = new Set(CARDS[card[x.id]].parts.map((pt) => pt.measure));
    const counts = (k) => ({ Duty: used.has('duties') || used.has('docs'), 'Shift checklist': used.has('docs'), 'Incident report': used.has('safety'),
      Medication: used.has('safety'), Certificate: used.has('training'), Policy: used.has('training'), Attendance: used.has('attendance') })[k];
    return { profile_id: x.id, month, card: card[x.id], parts: s.parts, items: s.items, lost: (lostOf[x.id] ?? []).filter((l) => counts(l.kind)).slice(0, 60), earned: s.earned, available: s.available, score: s.score, computed_at: new Date().toISOString() };
  });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from('impact_scores').upsert(rows.slice(i, i + 200), { onConflict: 'profile_id,month' });
    if (error) throw new Error(error.message);
  }
  return { month, people: rows.length };
}

// Yearly score (policy 3.4): average of the last 12 complete months; the last 6 count 1.5×; months with
// fewer than 5 working days are left out (here: months with nothing available to score); improvement bonus up to 3.
export function yearlyScore(months) {
  const ms = [...months].filter((m) => m.score != null && m.available > 0 && enoughItems(m)).sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  if (!ms.length) return null;
  let w = 0, t = 0;
  ms.forEach((m, i) => { const k = i >= ms.length - 6 ? 1.5 : 1; w += k; t += k * Number(m.score); });
  let score = t / w;
  let bonus = 0;
  if (ms.length >= 9) {
    const first = avg(ms.slice(0, 3).map((m) => Number(m.score))), last = avg(ms.slice(-3).map((m) => Number(m.score)));
    if (last - first >= 10) bonus = Math.min(3, Math.round((last - first) * 1.5) / 10);
  }
  score = Math.min(100, score + bonus);
  return { score: Math.round(score * 10) / 10, months: ms.length, bonus };
}

// Nightly: this month so far, and last month during the first 7 days (so late changes and ratings are picked up).
export async function runImpactScores(admin, { now = new Date() } = {}) {
  const m = monthStart(now);
  const out = [await computeMonth(admin, m)];
  if (now.getDate() <= 7) out.push(await computeMonth(admin, prevMonth(m)));
  return out;
}
