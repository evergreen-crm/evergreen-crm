// 🧭 "Where do I go?" – real situations, step by step, each step a link to the page (Dec 4, 2026).
// Shared by the Help → Where do I go? page and its printable version. Keep the links to pages that exist.
// {house} = the person's own house page, {residents} = their house's resident list (or the house list).
// Roles: cyw (frontline), pc (Program Coordinator), pm (Program Manager), hr, payroll, ceo (directors and CEO).

export const ROLES = [
  { key: 'cyw', label: 'Child and Youth Worker', short: 'Youth Worker' },
  { key: 'pc', label: 'Program Coordinator', short: 'Coordinator' },
  { key: 'pm', label: 'Program Manager', short: 'Manager' },
  { key: 'hr', label: 'Human Resources', short: 'HR' },
  { key: 'payroll', label: 'Payroll', short: 'Payroll' },
  { key: 'ceo', label: 'CEO / Directors', short: 'CEO' },
];

const S = (text, href, where) => ({ text, href, where });

export const GUIDES = [
  // ---------------- Every shift (frontline) ----------------
  { id: 'first-shift', icon: '🌅', title: 'My shift, start to finish', roles: ['cyw', 'pc'], group: 'Every shift',
    words: 'start shift clock in handover checklist end of shift',
    steps: [
      S('Clock in when you arrive (phone location and photo)', '/id#checkin', 'Home → Clock in / out'),
      S('Read the shift log and handover from the last shift', '{house}?tab=commbook', 'My house → Shift log'),
      S('See what is due today', '/my-week', 'My Week'),
      S('Tick your shift duties as you go', '/checklist', 'Shift checklist'),
      S('Give medications and sign each dose', '/document', 'Documentation → Document records'),
      S('Write the daily note for each youth, then Sign all', '/notes', 'Daily notes'),
      S('Write your handover for the next shift', '{house}?tab=commbook', 'My house → Shift log'),
      S('Clock out', '/id#checkin', 'Home → Clock in / out'),
    ] },
  { id: 'meds', icon: '💊', title: 'Give and sign a medication', roles: ['cyw', 'pc'], group: 'Every shift',
    words: 'medication MAR dose pill late missed refused prn',
    steps: [
      S('Open Document records, pick the house and the youth', '/document', 'Documentation → Document records'),
      S('Sign the dose: Given, Late, Refused or Missed (a reason is needed if not on time)', '/document', 'Medication section'),
      S('A mistake with a medication is an incident: report it', '{residents}', 'Youth → Incidents tab'),
    ], tip: 'Doses can only be signed from the medication start date and the admission date.' },
  { id: 'notes', icon: '📝', title: 'Write daily notes', roles: ['cyw', 'pc'], group: 'Every shift',
    words: 'daily note shift note log document record',
    steps: [
      S('Open Daily notes: everyone at your house this shift is on one screen', '/notes', 'Daily notes'),
      S('Tap the choices, add what happened, then Sign all at the end of the shift', '/notes', 'Daily notes'),
      S('For a form (MCFD or CLBC), open Forms', '/forms', 'Documentation → Forms'),
    ] },
  { id: 'school', icon: '🎒', title: 'Record school attendance', roles: ['cyw', 'pc'], group: 'Every shift',
    words: 'school attended skipped suspended late',
    steps: [
      S('Open School today and tap each youth', '/school', 'School today'),
      S('School details and contacts are on the youth\'s School tab', '{residents}', 'Youth → School tab'),
    ] },

  { id: 'my-duties', icon: '🗓', title: 'What am I supposed to do, and when?', roles: ['cyw', 'pc', 'pm', 'hr', 'payroll', 'ceo'], group: 'Every shift',
    words: 'duties due weekly monthly yearly calendar remember forget roadmap reminder',
    steps: [
      S('My duty calendar: every shift, week, month, quarter and year, with next dates', '/my-duties', 'Me → My duty calendar'),
      S('This week, day by day', '/my-week', 'My Week'),
      S('What is waiting for me now', '/todo', 'My to-do'),
    ], tip: 'Every duty comes to My to-do before it is due, so you don\'t have to remember it.' },

  // ---------------- Something happened ----------------
  { id: 'incident', icon: '⚠️', title: 'Report an incident', roles: ['cyw', 'pc', 'pm'], group: 'Something happened',
    words: 'incident injury aggression police restraint self-harm report critical',
    steps: [
      S('Make everyone safe first. Call 911 if anyone is in danger', 'tel:911', 'Emergency'),
      S('Open the youth, then the Incidents tab, and fill in the report', '{residents}', 'Youth → Incidents tab'),
      S('Phone your Program Coordinator or on-call. Serious types alert them automatically', '/on-call', 'On call'),
    ], tip: 'Missing, abuse, serious injury, police, self-harm and restraint are always saved as critical.' },
  { id: 'missing', icon: '🔎', title: 'A youth is missing', roles: ['cyw', 'pc', 'pm', 'ceo'], group: 'Something happened',
    words: 'missing runaway awol unauthorized absence police',
    steps: [
      S('Press 🆘 Emergency → Missing youth and start the missing log', '/missing', 'Home → Emergency → Missing youth'),
      S('Follow the steps on screen (search, phone police, phone the social worker)', '/missing', 'Missing youth'),
      S('Phone on-call', '/on-call', 'On call'),
      S('When the youth is back, close the log and finish the incident report', '{residents}', 'Youth → Incidents tab'),
    ] },
  { id: 'unsafe', icon: '🗣️', title: 'A youth says they don\'t feel safe', roles: ['cyw', 'pc', 'pm', 'ceo'], group: 'Something happened',
    words: 'my voice safe abuse disclosure report duty to report',
    steps: [
      S('Listen, stay calm, and make the youth safe', null, ''),
      S('Duty to report: phone the social worker or the Child Protection line', null, ''),
      S('Report it as an incident', '{residents}', 'Youth → Incidents tab'),
      S('Messages youth send in My Voice show here for leaders', '/voice', 'My Voice'),
    ] },
  { id: 'complaint', icon: '📣', title: 'Someone makes a complaint', roles: ['cyw', 'pc', 'pm', 'hr', 'ceo'], group: 'Something happened',
    words: 'complaint concern family neighbour',
    steps: [S('Log it in the Complaints register (anyone can log one)', '/complaints', 'Complaints')] },

  // ---------------- My work ----------------
  { id: 'sick', icon: '🤒', title: 'I\'m sick or can\'t make my shift', roles: ['cyw', 'pc'], group: 'My work',
    words: 'sick call in absent late family emergency',
    steps: [
      S('Press 🤒 Sick on the home screen and pick the shift', '/absence?kind=Sick&pay=bc', 'Home → Sick'),
      S('Less than 4 hours before the shift? Also phone on-call', '/on-call', 'On call'),
    ] },
  { id: 'pickup', icon: '🙋', title: 'Pick up an extra shift', roles: ['cyw'], group: 'My work',
    words: 'extra shift open shift pick up overtime',
    steps: [S('Open shifts to pick up, then tap Pick up', '/schedule?tab=open', 'Schedule → Open shifts')] },
  { id: 'timeoff', icon: '🌴', title: 'Ask for time off', roles: ['cyw', 'pc', 'pm', 'hr', 'payroll'], group: 'My work',
    words: 'vacation holiday time off leave',
    steps: [S('Schedule → Time off, then send the request', '/schedule?tab=timeoff', 'Schedule → Time off')] },
  { id: 'hours', icon: '⏱', title: 'See my hours', roles: ['cyw', 'pc'], group: 'My work',
    words: 'hours timesheet pay',
    steps: [S('My hours', '/timesheet', 'Clock in / out → My hours')] },
  { id: 'training', icon: '🎓', title: 'My training and orientation', roles: ['cyw', 'pc', 'pm'], group: 'My work',
    words: 'training course academy orientation certificate quiz 90-day',
    steps: [
      S('My 6-day orientation', '/orientation', 'My orientation'),
      S('Courses and quizzes', '/academy', 'Evergreen Academy'),
      S('My 90-day plan', '/academy/plan', 'Academy → 90-day plan'),
    ] },
  { id: 'sign', icon: '✍️', title: 'Sign my offer, policies and documents', roles: ['cyw', 'pc', 'pm', 'hr', 'payroll'], group: 'My work',
    words: 'offer letter sign policy document onboarding',
    steps: [
      S('My offer letter', '/offer', 'Offer letter'),
      S('Policies to read and sign (14 days)', '/policies', 'More → Policies'),
      S('Other documents to sign', '/sign', 'More → Documents to sign'),
      S('My onboarding checklist', '/onboarding', 'Onboarding'),
    ] },

  { id: 'policy-register', icon: '📋', title: 'See every policy we have and who signs each one', roles: ['pc', 'pm', 'hr', 'ceo'], group: 'My work',
    words: 'policy register library how many policies list who signs staff coordinator manager category number',
    steps: [
      S('Policy register (counts, categories, who signs)', '/policies/register', 'More → Policies → Policy register'),
      S('What one role signs (e.g. frontline)', '/policies/register?role=frontline', 'Policy register → Show the list'),
      S('Who has signed (sign-off report)', '/policies/report', 'Policies → Sign-off report'),
    ] },

  // ---------------- Running the house ----------------
  { id: 'callin', icon: '📞', title: 'A staff member phones in sick', roles: ['pc', 'pm'], group: 'Running the house',
    words: 'staff sick call in cover open shift',
    steps: [
      S('Find their shift on the Week schedule and press 📞 Called in', '/schedule?tab=week', 'Schedule → Week'),
      S('The shift opens and staff are asked to cover. Watch who picks it up', '/attendance', 'Attendance'),
      S('Approve the pick-up', '/approvals', 'Approvals'),
    ] },
  { id: 'today', icon: '📺', title: 'See how the house is doing today', roles: ['pc', 'pm', 'ceo'], group: 'Running the house',
    words: 'house board today status dashboard green red',
    steps: [
      S('Live house board (green, amber, red)', '/board', 'House board'),
      S('Everything that needs attention today', '/dashboard', 'Overview'),
      S('Who is on shift now', '/checkins', 'Staff on shift now'),
      S('Duties ticked this shift', '/checklist?view=house', 'Shift checklist → house view'),
    ] },
  { id: 'review', icon: '🔍', title: 'Review notes and incidents', roles: ['pc', 'pm'], group: 'Running the house',
    words: 'review notes incidents close sign off',
    steps: [
      S('Open the youth, Daily notes tab', '{residents}', 'Youth → Daily notes'),
      S('Incidents tab → Review and close (review notes needed)', '{residents}', 'Youth → Incidents tab'),
      S('Items waiting for you', '/todo', 'My to-do'),
    ], tip: 'A critical incident closes only after the social worker is phoned, the written report is sent and the internal review is done.' },
  { id: 'schedule', icon: '🗓', title: 'Build or fix the schedule', roles: ['pc', 'pm'], group: 'Running the house',
    words: 'schedule lines staffing roster shifts',
    steps: [
      S('Set staffing (1 or 2 per shift) and staff lines', '/schedule?tab=teams', 'Schedule → Staffing & lines'),
      S('30-day calendar (gaps show as GAP)', '/schedule', 'Schedule'),
      S('Add or remove a shift by hand', '/schedule?tab=week', 'Schedule → Week'),
      S('Who is on call', '/on-call', 'On call'),
    ] },
  { id: 'approvals', icon: '✅', title: 'Approve requests', roles: ['pc', 'pm'], group: 'Running the house',
    words: 'approve swap time off clock in permission timesheet',
    steps: [
      S('Clock-in permission, alerts and requests', '/approvals', 'Approvals'),
      S('Time off', '/schedule?tab=timeoff', 'Schedule → Time off'),
      S('Timesheets (Program Manager)', '/timesheet', 'Timesheets'),
    ] },
  { id: 'reports', icon: '🖨', title: 'Print a report', roles: ['pc', 'pm', 'ceo'], group: 'Running the house',
    words: 'report print daily monthly',
    steps: [
      S('Daily and period reports', '/reports/daily', 'Print a report'),
      S('Monthly QA review', '/review', 'Monthly review'),
      S('A youth\'s full file', '{residents}', 'Youth → Full file (print)'),
    ] },
  { id: 'house-tasks', icon: '🧭', title: 'What a house needs, by stage', roles: ['pc', 'pm', 'ceo'], group: 'Running the house',
    words: 'house requirements fire drill inspection monthly yearly',
    steps: [
      S('House requirements map (before opening, daily, monthly, yearly, closing)', '/house-requirements', 'House requirements'),
      S('Fire drills and safety checks', '{house}?tab=safety', 'My house → Fire drills & safety'),
      S('House forms', '{house}?tab=forms', 'My house → Forms'),
    ] },

  // ---------------- A youth ----------------
  { id: 'new-youth', icon: '🏡', title: 'A new youth is coming', roles: ['pm', 'ceo', 'pc'], group: 'A youth',
    words: 'new youth intake admission referral placement move in',
    steps: [
      S('Start the referral and send the MCFD intake forms', '/intake', 'Intake'),
      S('Add the youth (admission date, social worker, school)', '/residents/new', 'Add a resident'),
      S('Check the 17 MCFD requirements and their due dates', '{residents}', 'Youth → Requirements tab'),
      S('Add medications from the prescription', '{residents}', 'Youth → Medications tab'),
      S('Give the social worker portal access', '{residents}', 'Youth → Social worker tab'),
      S('School details', '{residents}', 'Youth → School tab'),
      S('Plan of care and consents', '{residents}', 'Youth → Plan and Consents tabs'),
      S('Make sure staffing covers the new youth', '/schedule?tab=teams', 'Schedule → Staffing & lines'),
      S('Tell the team in the shift log', '{house}?tab=commbook', 'My house → Shift log'),
    ], tip: 'Notes and medications start on the admission date.' },
  { id: 'youth-file', icon: '📁', title: 'Find anything about a youth', roles: ['cyw', 'pc', 'pm', 'ceo'], group: 'A youth',
    words: 'youth file profile plan goals money consents documents',
    steps: [
      S('Open your house → Residents → the youth', '{residents}', 'My house → Residents'),
      S('Tabs: Overview, Daily notes, Medications, Plan, Goals, School, Money, Incidents, Requirements, Consents, Documents', '{residents}', 'Youth page'),
    ] },
  { id: 'away', icon: '🏖', title: 'A youth is going away (visit, camp, hospital)', roles: ['cyw', 'pc', 'pm', 'ceo'], group: 'A youth',
    words: 'away visit home visit camp respite hospital weekend absent staffing extra staff',
    steps: [
      S('Open the youth → 🏖 Away tab: the day they leave, the day they are back, and why', '{residents}', 'Youth → Away tab'),
      S('Check staffing for those days (extra staff, or short)', '/away', 'My house → Youth away'),
      S('Extra staff: youth-away duties, cover an open shift, or cancel a relief shift 24+ hours ahead', '/schedule?tab=open', 'Schedule → Open shifts'),
    ], tip: 'A missing youth is not "away": staffing stays the same and you use 🔎 Missing youth.' },
  { id: 'discharge', icon: '👋', title: 'A youth moves out', roles: ['pm', 'ceo'], group: 'A youth',
    words: 'discharge move out leave transition',
    steps: [
      S('Open the youth and edit the profile: add the discharge date', '{residents}', 'Youth → Edit'),
      S('Print the full file for the social worker', '{residents}', 'Youth → Full file (print)'),
      S('End the social worker\'s portal access', '{residents}', 'Youth → Social worker tab'),
    ] },

  // ---------------- Staff and hiring ----------------
  { id: 'post-job', icon: '💼', title: 'Post a job', roles: ['hr', 'ceo'], group: 'Staff and hiring',
    words: 'job posting careers hire recruit advertise',
    steps: [
      S('Standard job postings: pick the position, check city, region and wage, then Create and publish', '/hr/jobs#templates', 'HR → Jobs & applications'),
      S('Publish it: it shows on the public Careers page and job alerts go out', '/jobs', 'Careers page'),
    ] },
  { id: 'hire', icon: '🤝', title: 'Screen and hire someone', roles: ['hr', 'pm', 'ceo'], group: 'Staff and hiring',
    words: 'application screen interview reference hire offer',
    steps: [
      S('Open the application and score the questionnaire', '/hr/jobs', 'Jobs & applications'),
      S('Open a screening file from the application (it copies their answers)', '/hr/prescreen', 'Screening files'),
      S('Interview (scored once, on the screening file) and reference checks', '/hr/prescreen', 'Screening file → Interview, References'),
      S('Checklist: criminal record check date, ID, certificates → Hire', '/hr/prescreen', 'Screening file → Checklist'),
      S('The Administrator gives portal access; the offer letter goes out automatically', '/admin', 'Admin'),
    ] },
  { id: 'onboard', icon: '🧭', title: 'Onboard a new hire', roles: ['hr', 'pc', 'pm'], group: 'Staff and hiring',
    words: 'onboarding orientation probation new staff',
    steps: [
      S('Their staff file → Onboarding (checklist and training plan)', '/hr', 'Staff files → person → Onboarding'),
      S('Team orientation progress', '/orientation/team', 'Team orientation'),
      S('First 90 days reviews', '/probation', 'First 90 days'),
    ] },
  { id: 'certs', icon: '📜', title: 'Certificates that are expiring', roles: ['hr', 'pm'], group: 'Staff and hiring',
    words: 'certificate expiry first aid crc criminal record nvci permit',
    steps: [
      S('Staff files: expiring and missing certificates show on each person', '/hr', 'Staff files'),
      S('Missing details to fix', '/records', 'Missing details'),
    ], tip: 'Staff with an expired criminal record check, First Aid, NVCI or work permit come off the schedule.' },
  { id: 'letters', icon: '✉️', title: 'Send a letter to a staff member', roles: ['hr', 'pm', 'ceo'], group: 'Staff and hiring',
    words: 'letter employment letter warning promotion',
    steps: [S('Letters → choose the letter → send for e-signature', '/letters', 'Letters')] },
  { id: 'pay-rates', icon: '💲', title: 'Set pay rates', roles: ['hr', 'ceo'], group: 'Staff and hiring',
    words: 'wage pay rate salary offer',
    steps: [S('Pay rates: offers waiting for a rate are sent the moment it is set', '/hr/pay-rates', 'Pay rates')] },

  // ---------------- Pay ----------------
  { id: 'payroll', icon: '💵', title: 'Run payroll', roles: ['payroll', 'ceo'], group: 'Pay',
    words: 'payroll export timesheet hours sick days',
    steps: [
      S('Check timesheets', '/timesheet', 'Payroll → Staff hours'),
      S('Sick days and attendance', '/attendance', 'Payroll → Sick days'),
      S('Export the file for the payroll provider', '/timesheet/export', 'Payroll export'),
    ] },
  { id: 'billing', icon: '🛏', title: 'Nights in care for billing', roles: ['pm', 'ceo', 'payroll'], group: 'Pay',
    words: 'billing invoice nights days in care',
    steps: [S('Days in care, by month', '/reports/days-in-care', 'Quality & reports → Days in care')] },

  // ---------------- Leading the agency ----------------
  { id: 'new-house', icon: '🏗', title: 'Open a new house', roles: ['ceo'], group: 'Leading the agency',
    words: 'new house launch opening contract mcfd go no-go',
    steps: [
      S('Opening plans → new plan (contract number and date, milestones, 87-item checklist, 38 documents)', '/launch', 'Opening plans'),
      S('Hire the team', '/hr/jobs', 'Jobs & applications'),
      S('Set staffing and lines', '/schedule?tab=teams', 'Schedule → Staffing & lines'),
      S('Contract start-up checklist (fills from the opening plan)', '/forms/contract_start', 'Forms'),
      S('Opening-day readiness', '/admin/go-live', 'Opening-day readiness'),
    ], tip: 'MCFD and legal items need proof (a file or a note) before they can be ticked.' },
  { id: 'cover', icon: '🔁', title: 'Someone is on leave, or a role is empty', roles: ['pm', 'ceo', 'pc'], group: 'Leading the agency',
    words: 'leave vacation cover vacant role duties acting replacement',
    steps: [
      S('See who gets each role\'s duties today, and why', '/duty-cover', 'Me → Who covers what'),
      S('Set a cover with dates (their open tasks move to the person covering)', '/duty-cover', 'Who covers what → Set a cover'),
      S('The person covering sees the extra roles in their duty calendar', '/my-duties', 'My duty calendar'),
    ], tip: 'With no cover set, empty roles go to the next level up, and approved leave goes to the next person up automatically.' },
  { id: 'quality', icon: '📈', title: 'How are we doing?', roles: ['pm', 'ceo'], group: 'Leading the agency',
    words: 'kpi quality qa dashboard standards performance',
    steps: [
      S('KPIs', '/kpi', 'Quality & reports'),
      S('QA dashboard by house (COA standards)', '/qa', 'Quality assurance'),
      S('Issues with owners and due dates', '/action-items', 'Action items'),
      S('All houses at a glance', '/board', 'House board'),
    ] },
  { id: 'audit', icon: '🛡️', title: 'Who did what (audit log)', roles: ['ceo'], group: 'Leading the agency',
    words: 'audit log security who opened access',
    steps: [
      S('Security audit log', '/admin/audit', 'More → Security audit log'),
      S('Who opened a youth\'s file', '{residents}', 'Youth → Who opened'),
    ] },
];

// The steps with the person's own house filled in.
export function guidesFor(home) {
  const house = home ? `/homes/${home}` : '/homes';
  const residents = home ? `/homes/${home}?tab=residents` : '/homes';
  return GUIDES.map((g) => ({ ...g, steps: g.steps.map((s) => ({ ...s, href: s.href?.replace('{house}', house).replace('{residents}', residents) ?? null })) }));
}

// Which role guide a person starts on.
export function roleOf(profile, lvl, grp) {
  if (grp === 'hr') return 'hr';
  if (grp === 'payroll') return 'payroll';
  if (profile?.role === 'admin' || lvl >= 4) return 'ceo';
  if (lvl === 3) return 'pm';
  if (lvl === 2) return 'pc';
  return 'cyw';
}
