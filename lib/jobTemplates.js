// Standard job postings (Dec 7, 2026). HR picks one, checks the city, region and wage, and posts it.
// Wording follows the role charters (ECC-10-11 to 10-23), the hiring questionnaires (lib/questionnaire.js)
// and Evergreen's work pattern: fixed 8-hour teams, continuous paid duty, every other weekend off.
// grid: wage-grid level used to fill the wage range (blank for salaried roles until pay is set).

const COMMON_NEED = [
  '19 years of age or older and legally entitled to work in Canada',
  'A clear criminal record check (vulnerable sector) under the Criminal Records Review Act, renewed every 5 years',
  'Current Standard First Aid and CPR (or obtained before your first shift)',
  'Three professional references from people who supervised you',
];
const CARE_NEED = [
  'Willing to work continuous paid duty: you stay with the people in care for the whole shift and share meals with them',
  'Clear written English for shift notes and incident reports',
];
const join = (...lists) => lists.flat().join('\n');

export const JOB_TEMPLATES = [
  {
    key: 'cyw-ft', shift_pattern: 'full', label: 'Child & Youth Care Worker — full-time', questionnaire: 'cyw', position: 'Child & Youth Care Worker', grid: 11,
    title: 'Child & Youth Care Worker (Full-time)', program: 'MCFD', employment_type: 'Full-time', shift_team: 'Day', hours_per_week: 36, drives: true,
    summary: 'Evergreen Community Care is opening small staffed homes (1–2 youth) for children and youth in care under the Ministry of Children and Family Development. As a Child & Youth Care Worker you are the steady, caring adult in a youth’s day: you keep them safe, help them build routines and skills, and stay connected to school, family and culture. Full-time is 36 hours a week on a fixed team of 8-hour shifts, with every other weekend off.',
    duties: join([
      'Provide safe, warm, trauma-informed care and supervision, following each youth’s care plan and behaviour support plan',
      'Support daily routines: meals, hygiene, school, appointments, activities and bedtime',
      'Use de-escalation and positive behaviour support; physical intervention only as trained and as a last resort',
      'Give medications as trained and record them on the MAR',
      'Write clear shift notes and incident reports in the Evergreen portal before the end of each shift',
      'Support connections with family, culture, community and the youth’s social worker',
      'Complete the shift checklist: safety checks, house tasks and handover to the next team',
      'Follow MCFD standards, Evergreen policies and the duty to report a child who may need protection',
    ]),
    requirements: join([
      'Diploma or certificate in Child and Youth Care, Community Social Services, Social Work, Psychology or a related field, or an equal mix of education and experience',
      'At least 1 year supporting children or youth with complex behavioural, emotional or mental health needs',
      'Experience with de-escalation or crisis intervention, and with writing shift logs or incident reports',
    ], COMMON_NEED, CARE_NEED, [
      'A valid BC Class 5 driver’s licence and a clean driver’s abstract',
      'Nice to have: CPI (Nonviolent Crisis Intervention), Indigenous cultural safety training, experience with trauma, substance use or youth justice',
    ]),
  },
  {
    key: 'cyw-pt', shift_pattern: 'part', label: 'Child & Youth Care Worker — part-time weekends', questionnaire: 'cyw', position: 'Child & Youth Care Worker', grid: 11,
    title: 'Child & Youth Care Worker (Part-time, weekends)', program: 'MCFD', employment_type: 'Part-time', shift_team: 'Day', hours_per_week: 20, drives: true,
    summary: 'Join a small Evergreen Community Care home for children and youth in care (MCFD). This part-time position is the weekend partner of a full-time worker: 5 eight-hour shifts every two weeks (about 20 hours a week), mostly weekends, on a fixed team so the youth see familiar faces.',
    duties: join([
      'Provide safe, caring, trauma-informed supervision, following each youth’s care plan',
      'Plan and support weekend routines, outings, family visits and activities',
      'Use de-escalation and positive behaviour support; give medications as trained and record them',
      'Write shift notes and incident reports in the Evergreen portal and hand over to the next team',
      'Follow MCFD standards, Evergreen policies and the duty to report',
    ]),
    requirements: join([
      'Diploma or certificate in Child and Youth Care, Community Social Services or a related field, or an equal mix of education and experience',
      'At least 1 year supporting children or youth with complex needs',
      'Available every other weekend plus the weekday shifts of the pattern',
    ], COMMON_NEED, CARE_NEED, ['A valid BC Class 5 driver’s licence and a clean driver’s abstract']),
  },
  {
    key: 'relief', shift_pattern: 'relief', label: 'Relief / casual support worker', questionnaire: 'relief', position: 'Child & Youth Care Worker', grid: 11,
    title: 'Relief Support Worker (Casual)', program: 'MCFD', employment_type: 'Casual / relief', shift_team: 'Any', hours_per_week: null, drives: true,
    summary: 'Pick up shifts when it suits you. Relief workers at Evergreen Community Care cover open 8-hour shifts (day, evening or awake night) in our homes for children and youth. You are offered open shifts in the portal and choose the ones you take. A great way to get experience and to join a full-time team later.',
    duties: join([
      'Cover open shifts, following the care plan, house routine and shift checklist',
      'Keep youth safe and supported; use de-escalation and positive behaviour support',
      'Write shift notes and incident reports in the Evergreen portal',
      'Follow Evergreen policies and the duty to report',
    ]),
    requirements: join([
      'Child and Youth Care, Community Support Worker or Health Care Assistant certificate, or an equal mix of education and experience',
      'Experience supporting youth or adults with complex needs',
      'Able to take shifts at short notice, including evenings, nights and weekends',
    ], COMMON_NEED, CARE_NEED),
  },
  {
    key: 'pc', shift_pattern: 'office', label: 'Program Coordinator', questionnaire: 'pc', position: 'Program Coordinator', grid: null,
    title: 'Program Coordinator', program: 'MCFD', employment_type: 'Full-time', shift_team: null, hours_per_week: 36, drives: true,
    summary: 'Lead the day-to-day running of an Evergreen Community Care home for children and youth in care (MCFD). You coach the team, keep the schedule covered, make sure every care plan is followed, and are the main contact for each youth’s social worker. Salaried, with on-call included and time off in lieu after 2 hours on site.',
    duties: join([
      'Supervise, schedule and coach the home’s team; run shift handovers and team meetings',
      'Make sure every youth’s care plan, behaviour support plan and medication plan is followed and reviewed',
      'Review daily notes, incidents and medication records; close incidents with review notes',
      'Be the main contact for social workers, families and schools; prepare reports and case conference notes',
      'Cover sick calls and take part in the on-call schedule',
      'Keep the home safe and inspection-ready: checklists, drills, records and MCFD standards',
      'Witness staff policy sign-offs and support new staff through orientation and probation',
    ]),
    requirements: join([
      'Diploma or degree in Child and Youth Care, Social Work, Psychology or a related field, or an equal mix of education and experience',
      'At least 2 years in youth or community social services',
      'Experience leading, scheduling or mentoring front-line staff',
      'Experience coordinating care plans and writing reports for social workers or funders',
    ], COMMON_NEED, ['A valid BC Class 5 driver’s licence and a clean driver’s abstract', 'Nice to have: CPI instructor or trainer experience, Indigenous cultural safety training']),
  },
  {
    key: 'pm', shift_pattern: 'office', label: 'Program Manager', questionnaire: 'pm', position: 'Program Manager', grid: null,
    title: 'Program Manager', program: 'MCFD', employment_type: 'Full-time', shift_team: null, hours_per_week: 36, drives: false,
    summary: 'Manage Evergreen Community Care’s homes for children and youth in care. You lead the Program Coordinators, own quality, risk and funder reporting, manage the program budget, and help open new homes. Salaried, with on-call included.',
    duties: join([
      'Lead and support Program Coordinators and their teams; approve schedules, timesheets and leave',
      'Oversee care planning, serious incidents, funder reporting and corrective actions',
      'Manage the program budget and contract requirements with MCFD',
      'Lead quality assurance and accreditation readiness; review KPIs monthly',
      'Recruit, onboard and develop staff with HR',
      'Take part in the leadership on-call schedule and cover the Program Coordinator role when needed',
    ]),
    requirements: join([
      'Degree in Child and Youth Care, Social Work, Psychology or a related field, or an equal mix of education and experience',
      'At least 3 years in youth or community social services, including 1 year in a supervisory or management role',
      'Experience with program budgets, contracts or funder reporting',
      'Experience managing risk, serious incidents and corrective actions',
    ], COMMON_NEED),
  },
  {
    key: 'hr', shift_pattern: 'office', label: 'Human Resources Manager / Generalist', questionnaire: 'hr', position: 'HR', grid: null,
    title: 'Human Resources Generalist', program: 'Both', employment_type: 'Full-time', shift_team: null, hours_per_week: 36, drives: false,
    summary: 'Build the people side of a growing community care agency. You run full-cycle hiring through the Evergreen portal, keep every criminal record check and certificate current, support managers with employee relations, and keep personnel records confidential and compliant.',
    duties: join([
      'Post jobs, screen applications, schedule interviews, check references and prepare offers',
      'Track criminal record checks, work permits and certifications so none expire unnoticed',
      'Run onboarding and orientation with Program Coordinators; keep personnel files complete',
      'Advise managers on performance, discipline and investigations under BC employment law',
      'Keep HR policies current and support the yearly policy review',
    ]),
    requirements: join([
      'Diploma or degree in Human Resources, Business Administration or a related field, or an equal mix of education and experience',
      'At least 3 years of HR experience, including full-cycle recruitment and onboarding',
      'Working knowledge of the BC Employment Standards Act and confidential record-keeping',
      'Nice to have: CPHR (or working toward it); HR experience in social services or a 24/7 operation',
    ], COMMON_NEED.slice(0, 2), ['Three professional references from people who supervised you']),
  },
  {
    key: 'hs', shift_pattern: 'office', label: 'Health and Safety Coordinator', questionnaire: 'hs', position: null, grid: null,
    title: 'Health and Safety Coordinator', program: 'Both', employment_type: 'Full-time', shift_team: null, hours_per_week: 36, drives: true,
    summary: 'Keep Evergreen Community Care’s staff and the people in our care safe. You run our occupational health and safety program across small residential homes: inspections, risk assessments, investigations, training and the joint health and safety committee.',
    duties: join([
      'Run workplace inspections, risk assessments and incident investigations; follow up on corrective actions',
      'Keep the OHS program, working-alone and violence-prevention procedures current with WorkSafeBC requirements',
      'Coordinate fire drills, emergency plans and safety training',
      'Support the joint health and safety committee and report trends to leadership',
    ]),
    requirements: join([
      'Diploma or certificate in Occupational Health and Safety or a related field, or an equal mix of education and experience',
      'At least 2 years coordinating or supporting an OHS program',
      'Experience applying WorkSafeBC regulations, conducting inspections and delivering safety training',
      'Nice to have: CRSP or CHSC; First Aid or CPI instructor certification',
    ], COMMON_NEED, ['A valid BC Class 5 driver’s licence (travel between homes)']),
  },
  {
    key: 'director', shift_pattern: 'office', label: 'Director of Operations', questionnaire: 'director', position: 'Director of Operations', grid: null,
    title: 'Director of Operations', program: 'Both', employment_type: 'Full-time', shift_team: null, hours_per_week: 36, drives: false,
    summary: 'Lead operations for a growing BC community care agency serving children, youth and adults through MCFD and CLBC. You lead the Program Managers, build relationships with funders and communities, and grow new programs with quality and accreditation in mind.',
    duties: join([
      'Lead Program Managers and oversee all homes and programs',
      'Negotiate and manage contracts with MCFD and CLBC; oversee budgets and funder reporting',
      'Lead quality, risk management and COA accreditation',
      'Plan and open new programs; build partnerships with First Nations, health authorities and community agencies',
      'Report on performance and risk to the CEO and the Board of Directors',
    ]),
    requirements: join([
      'Degree in human services, business or public administration, or an equal mix of education and experience',
      'At least 5 years of senior leadership in community, health or social services, including leading managers',
      'Experience with large budgets and government funder contracts',
      'Nice to have: a master’s degree (MBA, MSW or related)',
    ], COMMON_NEED),
  },
];

export const templateFor = (key) => JOB_TEMPLATES.find((t) => t.key === key) ?? null;

// Wage range for a grid level from the newest wage grid in effect (rows: { effective_date, grid_level, hourly_rate }).
export function gridRange(rows, level, today = new Date().toISOString().slice(0, 10)) {
  if (!level) return null;
  const live = (rows ?? []).filter((r) => r.effective_date <= today);
  const eff = live.map((r) => r.effective_date).sort().pop();
  const rates = live.filter((r) => r.effective_date === eff && Number(r.grid_level) === Number(level)).map((r) => Number(r.hourly_rate)).filter(Boolean);
  return rates.length ? { min: Math.min(...rates), max: Math.max(...rates) } : null;
}
