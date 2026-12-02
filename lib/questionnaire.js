// Evergreen Hiring Questionnaires (Dec 2, 2026 – Melvin's document "Evergreen_Hiring_Questionnaires").
// Adapted from the GC Jobs application format and reworded for the BC Human Rights Code.
// Each job posting uses one position's questions (job_postings.questionnaire; picked from the title if not set).
// ED and EX: Yes/No + a required explanation ("See résumé" is not accepted). AQ: Yes/No + an optional note.
// Interview questions, reference questions and the scoring guide are for the hiring team only.

const ED_HELP = 'If yes, explain using concrete examples: where (employer and location), when (dates) and how you gained this experience. “See résumé” will not be accepted.';
export const EXPLAIN_HELP = ED_HELP;

export const POSITIONS = {
  cyw: {
    title: 'Child and Youth Worker (CYW)',
    ed: 'Do you have a diploma or certificate in Child and Youth Care, Community Social Services, Social Work, Psychology or a related field, or an acceptable combination of education, training and experience? Give the program, institution and year.',
    ex: [
      'Do you have at least 1 year of experience supporting children or youth with complex behavioural, emotional or mental health needs?',
      'Do you have experience using de-escalation or crisis intervention to support positive behaviour change, not merely control?',
      'Do you have experience writing shift logs, incident reports or case notes?',
    ],
    aq: [
      'Experience working with Indigenous children, youth, families or communities',
      'Experience working with youth involved with the youth justice system (probation, court orders)',
      'Experience working with youth affected by substance use',
      'Experience working with children or youth who have experienced trauma',
      'Nonviolent Crisis Intervention (CPI) certification',
      'Ability to speak a language other than English or French',
    ],
    interview: [
      'Tell us about a time a youth in your care escalated. What did you notice first, what did you do, and how did it end?',
      'How do you build trust with a young person who refuses support?',
      'A youth discloses something serious to you at the end of your shift. Walk us through what you do.',
      'How do you support cultural safety for an Indigenous youth in a residential setting?',
      'What makes a good shift log or incident report? Give an example of one you wrote.',
      'How do you look after yourself after a hard shift?',
    ],
  },
  pc: {
    title: 'Program Coordinator',
    ed: 'Do you have a diploma or degree in Child and Youth Care, Social Work, Psychology or a related human services field, or an acceptable combination of education, training and experience?',
    ex: [
      'Do you have at least 2 years of experience in youth or community social services?',
      'Do you have experience leading, scheduling or mentoring front-line staff?',
      'Do you have experience coordinating care plans and preparing documentation or reports for social workers or funders?',
    ],
    aq: [
      'Experience coordinating Integrated Case Management or team meetings',
      'Experience working with MCFD or other government funders',
      'Experience working with Indigenous people, communities or organizations',
      'Experience delivering staff orientation or training',
      'Nonviolent Crisis Intervention (CPI) certification',
    ],
    interview: [
      'Two staff call in sick for tonight’s overnight shift. Walk us through how you cover it.',
      'How do you make sure every youth’s care plan is followed on every shift?',
      'Tell us about a time you gave a staff member hard feedback. What happened next?',
      'What do social workers need from you, and how do you keep them informed?',
      'How do you prepare for and run a case conference or Integrated Case Management meeting?',
    ],
  },
  pm: {
    title: 'Program Manager',
    ed: 'Do you have a degree in a human services field (Child and Youth Care, Social Work, Psychology or related), or an acceptable combination of education, training and experience?',
    ex: [
      'Do you have at least 3 years of experience in youth or community social services, including at least 1 year in a supervisory or management role?',
      'Do you have experience managing program budgets, contracts or funder reporting?',
      'Do you have experience developing or monitoring care plans and making recommendations to social workers or funders?',
      'Do you have experience identifying, assessing and managing risks, serious incidents or corrective actions?',
    ],
    aq: [
      'Experience managing multiple programs or sites',
      'Experience with accreditation (CARF, COA) or quality standards',
      'Experience leading youth-to-adult or other service transitions',
      'Experience working with Indigenous people, communities or organizations',
      'Experience recruiting, coaching and retaining staff',
    ],
    interview: [
      'Your program is 8% over budget at mid-year. What do you do?',
      'Tell us about a serious incident you managed: the response, the reporting, and what changed afterwards.',
      'How do you keep staff turnover low in a 24/7 program?',
      'A social worker disagrees with your team’s recommendation for a youth. How do you handle it?',
      'How do you prepare a program for an accreditation survey or a funder review?',
    ],
  },
  director: {
    title: 'Director (Operations / Programs)',
    ed: 'Do you have a degree in a human services field, business or public administration, or an acceptable combination of education, training and experience?',
    ex: [
      'Do you have at least 5 years of senior leadership experience in community, health or social services, including leading managers?',
      'Do you have experience managing multi-million-dollar budgets and negotiating contracts with government funders?',
      'Do you have experience developing and implementing strategy, policies, standards or new programs?',
      'Do you have experience leading quality, risk management or accreditation?',
      'Do you have experience building partnerships with government, health authorities, First Nations or community agencies?',
    ],
    aq: [
      'Master’s degree (MBA, MSW or related)',
      'Experience reporting to or working with a board of directors',
      'Experience leading organizational change or growth',
      'Experience with MCFD contracts and licensing requirements',
      'Experience leading Indigenous partnerships or culturally safe service design',
    ],
    interview: [
      'What would your first 90 days at Evergreen look like?',
      'Tell us about a funder contract you negotiated. What did you ask for, and what did you get?',
      'How do you decide whether to open a new program?',
      'Describe a time you led an organization through a major change. What resistance did you meet?',
      'How do you report risk and performance to a board?',
      'How do you build a lasting partnership with a First Nation?',
    ],
  },
  hr: {
    title: 'Human Resources Manager / Generalist',
    ed: 'Do you have a diploma or degree in Human Resources, Business Administration or a related field, or an acceptable combination of education, training and experience?',
    ex: [
      'Do you have at least 3 years of human resources experience, including full-cycle recruitment and onboarding?',
      'Do you have experience developing and applying HR policies and procedures in line with the BC Employment Standards Act?',
      'Do you have experience handling employee relations matters, workplace investigations or performance management?',
      'Do you have experience maintaining confidential personnel files and records?',
    ],
    aq: [
      'CPHR designation, or working toward it',
      'HR experience in social services, health care or a 24/7 operation',
      'Experience managing criminal record checks and staff credential tracking (First Aid, CPI, licences)',
      'Experience with HR, payroll or scheduling software',
      'Experience with unionized or multi-site workforces',
    ],
    interview: [
      'Evergreen needs to hire 15 front-line staff in 6 weeks. How would you do it?',
      'Walk us through a workplace investigation you led, from complaint to outcome.',
      'How do you track criminal record checks and certifications so none expire unnoticed?',
      'A manager wants to dismiss a staff member tomorrow. What do you check first?',
      'What would you put in a new-staff orientation for a youth care program?',
    ],
  },
  hs: {
    title: 'Health and Safety Coordinator',
    ed: 'Do you have a diploma or certificate in Occupational Health and Safety or a related field, or an acceptable combination of education, training and experience?',
    ex: [
      'Do you have at least 2 years of experience coordinating or supporting an occupational health and safety program?',
      'Do you have experience conducting workplace inspections, risk assessments or incident investigations?',
      'Do you have experience applying WorkSafeBC regulations or other health and safety legislation?',
      'Do you have experience developing safety procedures and delivering safety training?',
    ],
    aq: [
      'CRSP, CHSC or a similar designation',
      'Experience with a joint health and safety committee',
      'Health and safety experience in social services, health care or residential settings',
      'Experience with violence prevention, working alone or emergency planning programs',
      'Instructor certification (First Aid, CPI or similar)',
    ],
    interview: [
      'A staff member is injured restraining a youth. Walk us through your investigation and the WorkSafeBC steps.',
      'How would you set up a working-alone procedure for overnight staff?',
      'What belongs in a violence prevention program for a youth residential home?',
      'How do you get front-line staff to report near misses?',
      'How do you run an effective joint health and safety committee meeting?',
    ],
  },
  relief: {
    title: 'Relief / Casual Support Worker',
    ed: 'Do you have a Health Care Assistant, Community Support Worker or Child and Youth Care certificate, or an acceptable combination of education, training and experience?',
    ex: ['Do you have experience providing care or support to youth or adults with complex needs?'],
    aq: [
      'Experience in residential or group home settings',
      'Nonviolent Crisis Intervention (CPI) certification',
      'Ability to speak a language other than English or French',
    ],
    interview: [
      'What days, times and shifts can you work, and how much notice do you need?',
      'You arrive for a shift in a home you’ve never worked in. What do you do in the first 15 minutes?',
      'A youth refuses to follow the house routine. How do you respond?',
      'Tell us about a time you had to follow a care plan you didn’t fully agree with.',
    ],
  },
};

// Section 7: conditions of employment. 1–6 must be Yes to meet essentials. 7 (employment history) never screens
// anyone out: a "yes" needs an explanation, and HR reviews it case by case.
export const CONDITIONS = [
  { key: 'crc', q: 'Are you able and willing to obtain and maintain a clear Criminal Record Check, including vulnerable sector?' },
  { key: 'firstaid', q: 'Do you have current Standard First Aid and CPR, or will you obtain it before starting?' },
  { key: 'driver', q: 'Do you have a valid BC Class 5 driver’s licence, a reliable insured vehicle, and a driver’s abstract you can provide?' },
  { key: 'hours', q: 'Are you willing to work evenings, nights, weekends and statutory holidays as the position requires?' },
  { key: 'travel', q: 'Are you willing to travel to program sites as required?' },
  { key: 'proof', q: 'Are you able to provide proof of eligibility to work in Canada?' },
  { key: 'dismissed', q: 'Employment history: have you ever been dismissed from a job, or resigned at your employer’s request or instead of being disciplined or dismissed?', history: true },
];

export const AVAIL_TYPES = ['Permanent full-time', 'Permanent part-time', 'Temporary or term', 'Casual or relief', 'Shift work'];
export const AVAIL_SHIFTS = ['Days', 'Evenings', 'Overnights', 'Weekends', 'Statutory holidays'];
export const CONTACT_CURRENT = ['Yes', 'No', 'Only after an offer'];

export const REFERENCE_QUESTIONS = [
  'How do you know the applicant, and for how long?',
  'What were their main duties?',
  'How did they handle a crisis or a difficult client situation?',
  'How did they work with co-workers, supervisors and outside agencies?',
  'How reliable were they with attendance, shifts and documentation?',
  'Were there any concerns about their conduct with clients?',
  'Would you rehire them? Why or why not?',
];

export const SCORES = [
  [0, 'Not demonstrated, or “see résumé”'],
  [1, 'Partly demonstrated: general statements, no concrete example'],
  [2, 'Demonstrated: one clear example with where, when and how'],
  [3, 'Strongly demonstrated: several examples with results'],
];

// Which questionnaire a posting uses: the one HR chose, otherwise worked out from the title / position.
export function positionKeyFor(posting) {
  if (posting?.questionnaire && POSITIONS[posting.questionnaire]) return posting.questionnaire;
  const t = `${posting?.position ?? ''} ${posting?.title ?? ''}`.toLowerCase();
  if (/relief|casual|on.call/.test(t)) return 'relief';
  if (/director|executive|chief/.test(t)) return 'director';
  if (/program manager|\bpm\b/.test(t)) return 'pm';
  if ((/coordinator/.test(t) && !/safety/.test(t)) || /\bpc\b/.test(t)) return 'pc';
  if (/human resources|\bhr\b|people/.test(t)) return 'hr';
  if (/safety|ohs/.test(t)) return 'hs';
  return 'cyw';
}
export const questionnaireFor = (posting) => ({ key: positionKeyFor(posting), ...POSITIONS[positionKeyFor(posting)] });

const has = (v) => typeof v === 'string' ? v.trim().length > 0 : v != null && v !== '';
const seeResume = (s) => /^\s*(see|refer to|as per)?\s*(my\s+)?(attached\s+)?r[ée]sum[ée]\.?\s*$/i.test(s ?? '') || /^\s*see (attached|cv)\s*$/i.test(s ?? '');

// What is still missing in the questionnaire sections (plain sentences for the applicant).
export function questionnaireMissing(a, posting) {
  const m = [];
  const p = questionnaireFor(posting);
  const s = a?.screen ?? {};
  const items = [['ed1', 'ED1'], ...p.ex.map((_, i) => [`ex${i + 1}`, `EX${i + 1}`])];
  for (const [k, label] of items) {
    if (!has(s[k])) m.push(`Screening questions: answer ${label}`);
    else if (s[k] === 'yes' && (!has(s[`${k}_why`]) || seeResume(s[`${k}_why`]))) m.push(`Screening questions: explain your “yes” to ${label} with a concrete example (“see résumé” is not accepted)`);
  }
  p.aq.forEach((_, i) => { if (!has(a?.assets?.[`aq${i + 1}`])) m.push(`Asset qualifications: answer AQ${i + 1}`); });
  if (!has(a?.availability?.date)) m.push('Availability: your earliest start date');
  if (!(a?.availability?.types ?? []).length) m.push('Availability: the employment types you are open to');
  for (const c of CONDITIONS) {
    if (!has(a?.conditions?.[c.key])) m.push(`Conditions of employment: answer “${c.q.slice(0, 50)}…”`);
    else if (c.history && a.conditions[c.key] === 'yes' && !has(a.conditions[`${c.key}_detail`])) m.push('Conditions of employment: briefly explain the dismissal or resignation');
  }
  if (!has(a?.refs_contact_current)) m.push('References: may we contact your current employer?');
  return m;
}

// Meets essentials: legally entitled to work in Canada, ED1 and every EX "yes", conditions 1–6 "yes".
export function essentials(a, posting) {
  const p = questionnaireFor(posting);
  const s = a?.screen ?? {};
  const gaps = [];
  if (a?.prequal?.work_canada !== 'yes') gaps.push('Legally entitled to work in Canada');
  if (s.ed1 !== 'yes') gaps.push('ED1 (education)');
  p.ex.forEach((_, i) => { if (s[`ex${i + 1}`] !== 'yes') gaps.push(`EX${i + 1}`); });
  CONDITIONS.filter((c) => !c.history).forEach((c, i) => { if (a?.conditions?.[c.key] !== 'yes') gaps.push(`Condition ${i + 1}`); });
  return { meets: gaps.length === 0, gaps };
}

// Hiring team's screen-in rule: ED1 met, every EX scored 2 or more, conditions 1–6 "yes".
export function screenIn(a, posting, scores = {}) {
  const p = questionnaireFor(posting);
  const e = essentials(a, posting);
  const exScores = p.ex.map((_, i) => scores?.ex?.[`ex${i + 1}`]);
  const scored = exScores.every((v) => v != null);
  const assets = p.aq.filter((_, i) => a?.assets?.[`aq${i + 1}`] === 'yes').length;
  const interview = p.interview.map((_, i) => scores?.interview?.[i]).filter((v) => v != null);
  return {
    essentials: e,
    scored,
    exTotal: exScores.reduce((t, v) => t + (Number(v) || 0), 0),
    exMax: p.ex.length * 3,
    pass: e.meets && scored && exScores.every((v) => Number(v) >= 2),
    assets, assetMax: p.aq.length,
    interviewTotal: interview.reduce((t, v) => t + Number(v), 0), interviewMax: p.interview.length * 3, interviewDone: interview.length,
  };
}
