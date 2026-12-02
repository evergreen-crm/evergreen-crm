// Shift patterns for the Careers page and the application (Dec 2, 2026).
// Evergreen runs fixed teams (day, evening, awake night) on 8-hour shifts, with every other weekend off.
// Full-time: 9 shifts every 2 weeks = 72 hours = 36 hours a week, one weekend on and one off.
// Part-time (weekend partner): the 5 shifts the full-time person is off = 40 hours every 2 weeks = 20 hours a week.
// Together, one full-time and one part-time person cover every shift of that team, 7 days a week.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const TEAMS = {
  Day: { label: 'Day team', time: '7 am – 3 pm', short: '7–3' },
  Evening: { label: 'Evening team', time: '3 pm – 11 pm', short: '3–11' },
  'Awake night': { label: 'Awake-night team', time: '11 pm – 7 am', short: '11–7' },
};
// Week 1 / week 2, Mon..Sun: 1 = working.
const FULL = [[1, 1, 1, 1, 0, 1, 1], [0, 1, 1, 1, 0, 0, 0]];
const PART = FULL.map((w) => w.map((d) => 1 - d));
export const PATTERNS = {
  full: { label: 'Full-time', grid: FULL, hours: 36, note: '9 shifts every 2 weeks (36 hours a week). One weekend on, one weekend off. You can ask for 3–4 extra hours a week.' },
  part: { label: 'Part-time (weekend partner)', grid: PART, hours: 20, note: '5 shifts every 2 weeks (20 hours a week). You work the weekend your full-time partner is off, so you also get every other weekend off.' },
};

// Applicant's choices → the teams and patterns to show.
const SHIFT_TO_TEAM = { Days: 'Day', Evenings: 'Evening', Overnights: 'Awake night' };
export function patternsFor(av = {}, posting = {}) {
  const types = av.types ?? [];
  let teams = (av.shifts ?? []).map((s) => SHIFT_TO_TEAM[s]).filter(Boolean);
  if (posting?.shift_team && TEAMS[posting.shift_team]) teams = [posting.shift_team];
  const kinds = [];
  if (types.some((t) => /full-time|shift work|term/i.test(t))) kinds.push('full');
  if (types.some((t) => /part-time/i.test(t))) kinds.push('part');
  return {
    teams, kinds,
    casual: types.some((t) => /casual|relief/i.test(t)),
    noWeekends: (kinds.length > 0) && !(av.shifts ?? []).includes('Weekends'),
  };
}

// A posting's own pattern for the job card (team + full / part-time).
export function postingPattern(p) {
  const team = TEAMS[p?.shift_team] ? p.shift_team : null;
  if (p?.employment_type === 'Casual / relief') return { team, kinds: [], casual: true };
  const kinds = p?.employment_type === 'Part-time' ? ['part'] : p?.employment_type === 'Full-time' ? ['full'] : ['full', 'part'];
  return { team, kinds };
}
