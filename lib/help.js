// Step 8 — the ❓ Help button: short, plain-words help for the page you're on.
// Matched by the start of the web address; the longest match wins.
export const PAGE_HELP = [
  { path: '/', title: 'Home', tips: [
    'Your home page shows what matters for your shift or your job today.',
    '✅ To-do (top bar) lists everything you need to do. It clears itself when the work is done.',
    '🔔 shows your alerts. Tap one to open it.',
    'In an emergency, tap 🆘 (bottom right) — it calls 911 or on-call and alerts your leaders.'] },
  { path: '/portal', title: 'Home', tips: [
    'Your big tiles are the things you do most for your job. Tap one to see what’s inside.',
    '🔍 Find: type a word like “fire drill”, “sick” or “timesheet” to jump to any page.',
    'Everything else is under ☰ More (bottom bar on a phone, or the ☰ Menu at the top).',
    'Frontline staff: start with ⏰ Clock In – Clock Out, then 📋 My shift.'] },
  { path: '/go', title: 'Tile', tips: [
    'This is what’s inside the tile you tapped. Tap a line to open it.',
    '← Home takes you back to your tiles.'] },
  { path: '/ask', title: 'Ask Evergreen', tips: [
    'Type a question about a policy or how to do something, then tap Ask. You’ll see the parts of Evergreen’s policies that match, with the policy name and page — tap it to read the whole policy.',
    'Don’t type the name of a youth or adult in care. Say “a youth” or “a resident”.',
    'In an emergency don’t wait for an answer: call 911, then on-call, or use 🆘.',
    'Medication: always follow the MAR and the pharmacist’s label. Ask Evergreen never gives doses.',
    'Tap 👍 or 👎 so the directors know which answers help.'] },
  { path: '/more', title: 'All sections', tips: [
    'Every part of the CRM you can open, as big tiles: My Day, Individuals, Houses, Schedule, Programs, HR, Payroll, Health & Safety, Quality.',
    'Each tile says what you can see (🔒 Your own house, The houses you’re assigned to…).',
    'Can’t find something? Type a word in 🔍 Find.'] },
  { path: '/s', title: 'Section', tips: [
    'Tap a tile to open that task. ← All sections takes you back.',
    'The 🔒 line says who can see this section. Need more access? Ask the administrator.'] },
  { path: '/admin/security', title: 'Security settings', tips: [
    'Click a box to change who can see that section: No access → Read only → Only their own → Their house → Assigned houses → Every house.',
    'For Individuals, Houses and Schedule the box is also the database rule: it decides which houses’ records people can read and change.',
    'Every change is saved straight away and listed under Change history. ↺ Back to recommended undoes everything.',
    'Program Managers’ houses are set under Schedule → 👥 Staffing & lines → Program Managers for this house.'] },
  { path: '/todo', title: 'My to-do', tips: [
    'Everything you need to do, sorted: Overdue, Today, This week, Later.',
    'Tap an item to go straight to where you do it. It disappears by itself once it’s done.',
    'Red items are overdue — do those first.'] },
  { path: '/id', title: 'Clock In – Clock Out and my ID card', tips: [
    'Clock in: choose your house and tap ▶ Clock in. You must be at the house (within about 100 m), and you can clock in up to 15 minutes before your shift.',
    'More than 5 minutes after the start counts as late — you’ll be asked why. Not clocked in 15 minutes after the start alerts your Program Coordinator.',
    'Can’t make it, or running late? Use 📞 Can’t make my shift / ⏰ Running late before the shift starts.',
    'Not at the house (for example at the hospital with a youth)? You’ll be asked why; your Program Coordinator or Manager approves it.',
    '🛡 Before you leave opens 30 minutes before your shift ends: sign your checklist and daily notes, answer the safety questions, then tap Clock out.',
    'Stayed more than 15 minutes past the end? Write why in the Note box before you clock out.',
    'Location is only checked when you tap a button — never in the background.'] },
  { path: '/checklist', title: 'Shift checklist', tips: [
    'Tick each duty as Done, N/A (with a reason) or Problem (with what happened).',
    '⭐ Safety items can’t be N/A. If something is wrong, choose Problem — your leaders get an alert.',
    'Sign the checklist before you clock out. Once signed it’s locked.'] },
  { path: '/notes', title: 'Daily notes', tips: [
    'Write one note per youth / person for your shift: mood, meals, activities and what happened.',
    'Write facts (what you saw and heard), not opinions. Use their words in quotes.',
    'A note isn’t finished until you tap Sign. You can edit it until your Program Coordinator signs it off.'] },
  { path: '/residents', title: 'Youth and adults', tips: [
    'Open a person to see their alerts, notes, medications (MAR), goals and documents.',
    'Always read the alerts at the top before your shift.',
    'Something serious happened? Use the Incidents tab, and tell on-call right away.'] },
  { path: '/approvals', title: 'Approvals and 🆘', tips: [
    'Open emergencies are at the top — check in with the staff member, then tap Mark handled.',
    'Clock in / out requests: read the reason, then Approve or Decline. The staff member gets an alert.',
    'Check-outs from the last 3 days show who handed over to whom and any injuries.'] },
  { path: '/reports/daily', title: 'Print documentation', tips: [
    'Choose a house (or one person), the dates, and what to include, then tap Show report.',
    'Tap 🖨 Print / Save as PDF. To make a PDF, choose “Save as PDF” as the printer.',
    'Program Coordinators can print their own house. Program Managers and up can print any house.',
    'Every report you open or print is recorded (who, what and when). Each page says CONFIDENTIAL.',
    '“Late entry” means it was written more than a day after the date it is about.'] },
  { path: '/hr/', title: 'Staff file', tips: [
    'This is one staff member’s HR record: details, onboarding, certificates and training.',
    '🗂 Print complete staff file puts everything from hire to exit in one printout (or “Save as PDF”).',
    'Only HR and Program Managers and up can print staff files. Every print is recorded.'] },
  { path: '/qa', title: 'Quality assurance (COA)', tips: [
    'For the Director of Operations, Executive Director, CSO, CEO and Admin only. Every page you open is logged.',
    'The dashboard shows every COA standard area (PQI, RPM, BSM, GLS, HR, TS, ASE, CR) for each house: green on target, yellow attention, red act now. Aim for 90% or more in every area.',
    'Numbers come live from the CRM records — fix the record (incident, certificate, drill, inspection) and the score updates.',
    'Tap “+ Action” next to a measure below target to start an improvement action: root cause, the fix, owner, due date and how you will know it worked.',
    'Every tab prints (🖨 Print) for leadership meetings, the Board and the accreditation surveyors.'] },
  { path: '/incidents', title: 'Official incident form', tips: [
    'Every critical incident gets the funder’s own form, filled in from your incident report: MCFD form CF4179 for youth, the CLBC Critical Incident Report for adults.',
    'MCFD: send it within 24 hours of every reportable incident, one form per incident. CLBC: phone right away and send within 24 hours if urgent; otherwise within 5 working days.',
    'The countdown starts when the incident is saved. The Program Coordinator and Manager are alerted straight away, the Coordinator again at half time, the Manager at three-quarters, and the Director of Operations and Executive Director if it goes overdue.',
    'Fill in “Still to fill in”, add who was notified, then 🖨 Print / Save as PDF and send it. CLBC wants a password-protected PDF by email (the password CLBC gave you) or a fax.',
    'Tap ✓ Mark sent when it has gone out. That stops the reminders and counts toward the “funder reports on time” KPI.'] },
  { path: '/absence', title: 'Can’t make my shift', tips: [
    'Sick, a family emergency or something else? Open the shift, tap 📞 I can’t make this shift, pick the reason and send. No medical details are needed.',
    '🤒 Choose the kind of day off: sick day, unpaid day, vacation or banked time. Payroll works out the pay — ask Payroll if you have a question.',
    'Your shift opens straight away, your Program Coordinator and Program Manager get an alert, and coworkers who can take it are told.',
    'Less than 4 hours before the shift? Also phone the on-call supervisor — the number is on this page (Handbook §23).',
    'Running late? Tap ⏰ I’m running late and say about how many minutes.',
    'Calling in sick never counts against your badge. Late arrivals and confirmed no-shows do.'] },
  { path: '/attendance', title: 'Attendance', tips: [
    'Today’s shifts for each house: who is in, who is late, who called in, and shifts nobody is on.',
    'Possible no-shows (not clocked in 30 minutes after the start): tap ✅ Excuse if they phoned or had a real emergency, or ⛔ Record no-show.',
    'Shifts that need cover go to the same house first, then to every house after 30 minutes. Not covered after an hour (30 minutes if the shift is soon) → the Program Manager is told; still empty at the start → the Director of Operations.',
    'The table shows late arrivals and no-shows this month (for the badge — sick calls never count), and — for directors and Payroll only — this year’s BC paid sick days, unpaid sick days, vacation and banked time per person.'] },
  { path: '/qa/suggestions', title: 'Staff suggestions', tips: [
    'Every idea, concern, compliment and CRM problem staff send with the 💡 Suggest button lands here.',
    'Set the status, write an answer and press Save. Staff who sent it with their name get an alert with your answer.',
    'Tick “Open an improvement action” when something needs fixing. Aim to answer within 2 business days.'] },
  { path: '/suggest', title: 'My suggestions', tips: [
    'Send an idea, concern, compliment or CRM problem to the directors. Use the 💡 Suggest button on any page, or the form here.',
    'Tick “Send without my name” to stay anonymous (then you won’t see the answer).',
    'If anyone is in danger, or a child may need protection, use 🆘, call 911, or call 1-800-663-9122 right away.'] },
  { path: '/qa/surveys', title: 'Surveys & monthly reviews', tips: [
    'Surveys go out by themselves every night: youth and guardians at 30 days (settling in); youth, parents/guardians, social workers and funder contacts at 3 and 6 months after admission, then every 6 months and at discharge.',
    'Staff get one after their first week, at 90 days and every year on their hire date; job applicants after applying; referral sources after intake. Nobody gets more than one automatic survey every 30 days.',
    '📨 Send a survey now emails one straight away (or opens a youth survey to do in person). 📝 Type in a paper or phone survey saves answers you collected another way.',
    'Add the guardian, social worker and funder contact emails on the resident file — without an email, that survey is skipped.',
    'The youth survey is done in person: the Program Coordinator gets a to-do with a link to open on a phone or tablet with the youth.',
    'Reminders go at 7 and 14 days; links close after 30 days. A safety “no” or a score under 3 alerts the directors and opens an improvement action.',
    'Staff, new-hire and applicant results are seen by directors only.'] },
  { path: '/qa/audits', title: 'Resident file audits', tips: [
    'Audit at least 25% of the files in each house every 6 months. “Audit next” lists files never audited or audited longest ago.',
    'Answer every item Yes, No or N/A. Any No, or a score under 90%, opens an improvement action for the house’s Program Coordinator.'] },
  { path: '/qa/records', title: 'Enter QA records', tips: [
    'Pick a record type: QA committee meeting, risk register, external inspection or review, root cause analysis, yearly QA plan and goals, or stakeholder feedback.',
    'Fill in the form and press Save. Fields with a red * are required. Everything you save is listed under the form.',
    'Tap Edit to change a record, or pick a new status and tap Set. Tick “Also open an improvement action” to send the follow-up to someone’s to-do list.',
    'Risk register: the score is likelihood × impact (1–4 low, 5–9 medium, 10–16 high, 20–25 extreme); the highest risks are listed first.'] },
  { path: '/qa/standards', title: 'COA standards', tips: [
    'Each COA section has a starting checklist. Pick a section at the top to see just that one.',
    'For each item: set the status (Met, Partially met, Not met…), owner and due date, write what is in place, and press Save.',
    'Then attach evidence: a CRM page link or an uploaded file (max 10 MB). Add COA’s own numbered standards (e.g. PQI 2) with + Add a standard.'] },
  { path: '/qa/report', title: 'Quarterly QA report', tips: [
    'Pick a quarter. At the bottom, write the summary, concerns and priorities, the ED review date and the Board date, and press Save.',
    'Then 🖨 Print it for the Board and the COA evidence binder.'] },
  { path: '/review', title: 'Monthly QA review', tips: [
    'Due by the 10th for the month before. Program Coordinators review their own house; Program Managers and directors review all houses.',
    'Look at last month’s surveys, incidents and open actions on this page, then write what went well, any concerns and the actions you will take.',
    'Reminders arrive on the 1st and again on the 10th if it is not done; directors see who is missing.'] },
  { path: '/sign', title: 'Documents to sign', tips: [
    'Waiting for my signature: open each one, read it, tick “I have read it”, type your name and draw your signature.',
    'If you don’t agree, tap “I won’t sign this” and say why — it goes to the person who sent it.',
    'If the sender put yellow boxes on the document for you, fill each one in; your signature, name and the date fill in by themselves.',
    'Program Coordinators, Program Managers and Directors can send documents: tap “Send a document for signature”. You can also send to anyone outside Evergreen (a social worker, doctor, parent…) by email.',
    'On a PDF, tap “Place boxes on the document”, pick the person and the kind of box, then click on the page where it goes.',
    'Each request belongs to a house: coordinators and managers see their own house; the CSO, CEO and Admin see every house.',
    'When everyone has answered you get one finished PDF with every box filled in and a signing certificate. Outside signers are emailed a copy.'] },
  { path: '/records', title: 'Missing details', tips: [
    'Shows staff, house and youth/adult records with details missing.',
    'Fill them in within 1 week. After 1 week they go to the Director of Operations; after 1 month to the ED and CEO.',
    'Tap ✏️ Fill in to add what’s missing. Items close by themselves once they’re done.'] },
  { path: '/schedule', title: 'Schedule', tips: [
    '🗓 The Schedule opens on the next 30 days. Your shifts are green (Me), open shifts orange. Use ← / → to move 30 days.',
    'My 6 months: six small calendars of your shifts. Tap 📅 Add to my phone calendar to put them on your phone.',
    '👥 Staffing & lines (Program Coordinator / Manager): choose the date, then tap 1 staff, 2 staff days & evenings, or 2 staff. New spots open from that date; assign people to them under Lines.',
    'You stay on one shift (Day, Evening or Awake night) with a weekend partner. Everyone gets every other weekend off. The pattern repeats every 2 weeks and is posted 6 months ahead.',
    'My shifts: your shifts, offer a shift you can’t work, and protect up to 2 family days a month (book 7+ days ahead).',
    'Open shifts: pick up extra shifts (part-timers up to 36 h a week). Swaps need your Program Coordinator’s OK.',
    'Time off: ask for vacation or leave. Once approved, your shifts become open shifts for others.',
    'Tap “📋 How we decide who works…” for the rules on full-time, part-time and which shift you get.'] },
  { path: '/timesheet', title: 'My hours', tips: [
    'Your clock-in and clock-out times. Clock in and out from your ID card (🪪), not here.',
    'Something wrong? Ask your Program Coordinator to fix it before payroll.'] },
  { path: '/homes', title: 'Houses', tips: [
    'Each house has its residents, calendar, safety records and settings.',
    'Program Managers: tap Edit house to set the map location, house phone and on-call phone.'] },
  { path: '/hr', title: 'HR', tips: [
    'Staff files: details, certificates, training, onboarding and employment status.',
    'Certificates show red when expired and yellow when they expire within 30 days.',
    'Reminders go to the staff member and their Program Coordinator and Manager 30 days and 7 days before something expires.',
    'Expired or missing criminal record check, First Aid or NVCI = not cleared to work: they can’t be given shifts, and shifts in the next 7 days become open shifts until the new certificate is uploaded.'] },
  { path: '/academy', title: 'Evergreen Academy', tips: [
    'Your training courses. Watch the video, then pass the short quiz.',
    'Your 90-day training plan shows what’s due and when.'] },
  { path: '/notifications', title: 'Alerts', tips: [
    'Tap an alert to open it. Urgent ones (🆘, injuries, safety problems, requests) are also emailed to you.',
    'Other unread alerts are emailed once a day at about 7 am.'] },
  { path: '/policies', title: 'Policies', tips: [
    'Read each policy and tap “I have read this”. New versions need to be signed again.'] },
  { path: '/action-items', title: 'Problems to fix', tips: [
    'Each problem has an owner and a due date. Fix it, then submit what you did so a manager can close it.'] },
  { path: '/kpi', title: 'How we’re doing', tips: [
    'Green = on target, yellow = needs attention, red = act now. Tap a number to see what’s behind it.'] },
  { path: '/probation', title: 'First 90 days', tips: [
    'Reviews at 30, 90 and 120 days. Read your review and tap “I have read and discussed this review”.'] },
  { path: '/missing', title: 'Missing youth or adult', tips: [
    'Danger or higher risk? Call 911 first. Then tap 🔎 Report missing (on the person’s page or here). It alerts the Program Coordinator and Program Manager and starts the timer.',
    'Tick each step as you do it, at the same time as searching. Add sightings and notes. The CRM reminds leaders at 30 minutes, 1 hour and 2 hours.',
    'Use “Print for police” for the information sheet. When they’re back, tap ✅ Mark as back, then do the return steps. A Program Coordinator or Manager writes the debrief and closes the log.'] },
  { path: '/dashboard', title: 'Overview', tips: [
    'Everything that needs attention today, across the houses you can see.',
    'Tap any number or line to go to where you fix it.'] },
  { path: '/calendar', title: 'Calendar', tips: [
    'Appointments, visits and events by house. Tap a day to see or add one.',
    'Check the calendar at the start of every shift so nothing is missed.'] },
  { path: '/onboarding', title: 'My onboarding', tips: [
    '📨 References: each of the 3 supervisor references is emailed a form automatically, with reminders after 3, 7 and 12 days. Answers fill in the References tab; a concern is flagged in red and HR gets an alert. No reply after 21 days → HR is told to phone.',
    'Your new-staff checklist: documents, training and sign-offs. Finish each item by its due date.'] },
  { path: '/careers', title: 'Career & perks', tips: [
    'See the career ladder, staff perks and your next step. You can ask for a promotion review here.'] },
  { path: '/board', title: 'Live house board', tips: [
    'Every house you can see, today: 🔴 needs action now (late medication, critical incident not phoned in, a shift with nobody in it), 🟠 needs attention, 🟢 on track. It updates every minute.',
    'Tap a house for the detail: shifts, checklists, medication, daily notes by resident, incidents and overdue duties.'] },
  { path: '/letters', title: 'Letters', tips: [
    'HR and managers: choose a person and a letter – it is filled in from the staff record. Check anything in [square brackets], then send it for e-signature.',
    'Staff: your letters are here. Need proof of employment? Ask for an employment verification letter.'] },
  { path: '/my-week', title: 'My week', tips: [
    'Monday to Sunday at a glance: your shifts, what is due each day, what you finished and your Impact Score. Overdue items are at the top – do those first.',
    'Supervisors: tap "My team’s week" to see who is behind. A summary of your week is emailed every Monday.'] },
  { path: '/my-score', title: 'My Impact Score', tips: [
    'Your score out of 100 for the month: duties, shift checklists, reports, training and signatures on time, plus your supervisor’s rating.',
    'Reminders come first – you only lose points if something is still not done. "Why points were lost" shows each item. Not your fault? Ask your supervisor to excuse it.'] },
  { path: '/impact', title: 'Impact scores', tips: [
    'Lowest scores first, so you can see who needs support. Open a person to rate their care and growth, and to excuse a miss that was not their fault.'] },
  { path: '/badges', title: 'Performance badges', tips: [
    '🟢 on track, 🟡 needs attention, 🔴 action needed. Your badge is set each month by your leaders. Nobody sets their own.',
    'Tap your badge to see why, and what helps you move up.'] },
  { path: '/install', title: 'Get the app', tips: [
    'Put Evergreen on your phone’s home screen so it opens like an app. Follow the steps for iPhone or Android.'] },
  { path: '/intake', title: 'New referrals', tips: [
    'Managers: start an intake and email MCFD or CLBC forms. People fill them in and sign online without an account.'] },
  { path: '/launch', title: 'Opening a new house', tips: [
    'The MCFD SHSS transition-in plan for each new house, and how ready it is to open.'] },
  { path: '/hr/prescreen', title: 'Job applicants', tips: [
    '📨 References: each of the 3 supervisor references is emailed a form automatically, with reminders after 3, 7 and 12 days. Answers fill in the References tab; a concern is flagged in red and HR gets an alert. No reply after 21 days → HR is told to phone.',
    'Each applicant’s screening file with GREEN, YELLOW or RED clearance. Nobody starts work before GREEN.'] },
  { path: '/checkins', title: 'Staff on shift', tips: [
    'Who is on shift now, when they last checked in, and each check-in’s location for the day.'] },
  { path: '/admin', title: 'Admin', tips: [
    'Give people access, turn access off, and add houses and residents.'] },
  { path: '/words', title: 'What does this mean?', tips: [
    'Every short form and word we use (MAR, PC, NVCI, SHSS…), in plain language.'] },
  { path: '/help', title: 'Help', tips: [
    'Ask a question with the form. How-to questions go to your Program Coordinator; problems with the CRM go to the Administrator.',
    'You’ll get an alert (and an email) when someone answers.'] },
];

export function helpFor(pathname = '/') {
  let best = PAGE_HELP[0];
  for (const h of PAGE_HELP) {
    if (h.path === '/') continue;
    if ((pathname === h.path || pathname.startsWith(h.path + '/')) && h.path.length > (best.path === '/' ? 0 : best.path.length)) best = h;
  }
  return best;
}

export const HELP_TOPICS = ['How do I…?', 'Something isn’t working', 'Sign-in or access', 'Other'];

export const FAQ = [
  { q: 'I forgot to clock out.', a: 'Tell your Program Coordinator right away. They can fix your time on the timesheet.' },
  { q: 'Clock in says I’m not at the house.', a: 'Step outside or near a window and try again (phones can be 20–60 m off indoors). If you really are away from the house, give the reason and send the request.' },
  { q: 'The location prompt doesn’t appear.', a: 'Allow location for this site in your phone settings (Settings → Safari or Chrome → Location → Allow), then try again.' },
  { q: 'I can’t sign my daily note.', a: 'Every box with ⭐ must be filled in. Scroll up — the empty one is outlined in red.' },
  { q: 'I didn’t get the sign-in code.', a: 'Check your junk / spam folder. Codes expire after a few minutes, so ask for a new one. Still nothing? Ask for help with “Sign-in or access”.' },
  { q: 'Who do I call in an emergency?', a: 'Call 911 if anyone is in danger. Then use the 🆘 button — it calls on-call and alerts your Program Coordinator and Managers with your location.' },
  { q: 'I think a youth is being abused or neglected.', a: 'If they’re in danger now, call 911. Then call 1-800-663-9122 (24/7) yourself. It’s the law, and telling your Program Coordinator doesn’t replace your own report. Then tell on-call and write an incident report. See “Rules and laws we follow”.' },
  { q: 'A youth hasn’t come home.', a: 'Tap 🔎 Report missing on their page (call 911 first if they’re at higher risk). Search the house and area, call and text them, and call friends and family. Call police right away if they’re at higher risk or in danger. Tell on-call and their social worker, with the police file number. See “When a youth is missing”.' },
  { q: 'I can’t work my shift.', a: 'On the Schedule page, open My shifts and tap “Offer to a coworker” on that shift, or use “Ask for time off”. You keep the shift until someone takes it and your Program Coordinator approves. For sickness on the day, call on-call as early as you can.' },
  { q: 'I want more hours.', a: 'Open Schedule → Open shifts and tap Pick up. Part-timers can go up to 36 h a week. The CRM checks your rest time for you.' },
  { q: 'How do I keep a day free for my family?', a: 'Schedule → My shifts → choose the date → “Protect this day”. You can protect up to 2 days a month, booked at least 7 days ahead. You won’t be asked to pick up shifts that day.' },
];

// 📚 Help topics: step-by-step answers grouped by subject. Shown on the Help page.
export const HELP_GUIDES = [
  { icon: '🕐', title: 'Shifts, clock in and clock out', items: [
    ['Before your shift', 'Read the alerts on each youth or adult, the house calendar and the last shift’s notes.'],
    ['Clock in', 'Open 🪪 My ID card, choose your house and tap ▶ Clock in. You must be at the house.'],
    ['During your shift', 'Tick your shift checklist as you go and write daily notes. Something serious? Incident report and on-call, right away.'],
    ['Before you leave', '30 minutes before the end: sign the checklist and notes, answer the safety questions, hand over to the next staff, then Clock out.'],
  ] },
  { icon: '📝', title: 'Daily notes and incident reports', items: [
    ['What to write', 'Facts: what you saw and heard, times, who was there. Use the person’s own words in quotes. No opinions or labels.'],
    ['When', 'During or right after your shift. Never from memory days later.'],
    ['Incidents', 'Use the Incidents tab on the person’s page. Youth: the social worker must be told right away and MCFD gets a form within 24 hours. Adults: urgent incidents go to CLBC right away, with the form within 24 hours.'],
    ['Signing', 'A note isn’t finished until you tap Sign. Once your Program Coordinator signs it off, it’s locked.'],
  ] },
  { icon: '📅', title: 'Schedule, time off and extra shifts', items: [
    ['Your pattern', 'One shift type, one weekend partner, every other weekend off. Same 2-week pattern, posted 6 months ahead.'],
    ['Extra shifts', 'Schedule → Open shifts → Pick up. Up to 36 h a week. At least 11 hours’ rest between shifts and no more than 5 in a row.'],
    ['Time off', 'Schedule → Time off. Ask as early as you can. You’ll get an alert when it’s decided.'],
    ['Who gets which shift', 'Staff choose first, then safety, family needs, reliability, seniority, and a draw. See the rules box on the Schedule page.'],
  ] },
  { icon: '🧒', title: 'Youth and adults we support', items: [
    ['Their page', 'Alerts, care plan, daily notes, medications (MAR), goals, documents and incidents.'],
    ['Medication', 'Only what’s on the MAR. Record each dose right away. Errors are incidents.'],
    ['Their rights', 'Youth in care have legal rights (privacy, family contact, culture, complaints…). See “Rules and laws we follow”.'],
    ['Missing details', 'If something is missing from a person’s record (doctor, allergies, emergency contact…), the Program Coordinator gets 1 week to fill it in.'],
  ] },
  { icon: '🎓', title: 'Training, policies and your first 90 days', items: [
    ['Academy', 'Watch each video and pass the short quiz. Your 90-day plan shows what’s due.'],
    ['Policies', 'Read each one and tap “I have read this”. New versions must be signed again.'],
    ['Certificates', 'Keep First Aid, NVCI and others up to date. HR shows red when expired and yellow within 30 days.'],
    ['Reviews', 'At 30, 90 and 120 days. Read yours and confirm you discussed it.'],
  ] },
  { icon: '💵', title: 'Hours and pay', items: [
    ['My hours', 'Your clock-in and clock-out times feed payroll. Check them every pay period.'],
    ['Something wrong?', 'Ask your Program Coordinator to fix it before payroll closes.'],
    ['Awake nights', 'Paid the same as day shifts.'],
    ['Overtime', 'BC law: after 8 hours a day or 40 a week. Extra shifts you pick up stay within 36 h a week.'],
  ] },
  { icon: '🔔', title: 'Alerts, emails and to-do', items: [
    ['✅ To-do', 'Everything you need to do, in order. Items clear themselves when done.'],
    ['🔔 Alerts', 'Urgent ones are emailed right away. The rest come in one email at about 7 am.'],
    ['Leaders', 'Missing details go to you first. After 1 week they go to the Director of Operations, and after 1 month to the ED, CSO and CEO.'],
  ] },
];
