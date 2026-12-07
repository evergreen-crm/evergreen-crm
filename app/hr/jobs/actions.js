'use server';
// HR: job postings and applications (plan B5). HR does everything; the Administrator can too; the CEO can read.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { canEditJobs } from '@/lib/jobsAccess';
import { STATUSES, EMPLOYMENT_TYPES, SHIFT_TEAMS, REGIONS } from '@/lib/jobs';
import { sendEmail } from '@/lib/email';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { emailPrescreenLink } from '@/lib/prescreenLink';
import { sendJobAlerts } from '@/lib/jobAlerts';
import { questionnaireFor } from '@/lib/questionnaire';
import { regionFor } from '@/lib/jobs';
import { PATTERNS } from '@/lib/shiftPattern';

const t = (fd, k, max = 4000) => { const v = fd.get(k); return typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, max) : null; };
const num = (fd, k) => { const v = t(fd, k); const n = v === null ? null : Number(v.replace(/[$,\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };

async function editor() {
  const r = await requireUser(['admin', 'manager', 'staff']);
  if (!canEditJobs(r.profile)) redirect('/hr/jobs?error=' + encodeURIComponent('Only HR or the Administrator can change job postings and applications.'));
  return r;
}

export async function savePosting(fd) {
  const { supabase, user } = await editor();
  const id = t(fd, 'id');
  const back = (q) => redirect(id ? `/hr/jobs/${id}?${q}` : `/hr/jobs?${q}#new`);
  const row = {
    title: t(fd, 'title', 120), position: t(fd, 'position', 120),
    program: ['MCFD', 'CLBC', 'Both'].includes(t(fd, 'program')) ? t(fd, 'program') : 'Both',
    location: t(fd, 'location', 120),
    employment_type: EMPLOYMENT_TYPES.includes(t(fd, 'employment_type')) ? t(fd, 'employment_type') : 'Full-time',
    shift_team: SHIFT_TEAMS.includes(t(fd, 'shift_team')) ? t(fd, 'shift_team') : null,
    hours_per_week: num(fd, 'hours_per_week'),
    wage_min: num(fd, 'wage_min'), wage_max: num(fd, 'wage_max') ?? num(fd, 'wage_min'),
    wage_unit: t(fd, 'wage_unit') === 'year' ? 'year' : 'hour',
    summary: t(fd, 'summary', 3000), duties: t(fd, 'duties'), requirements: t(fd, 'requirements'),
    drives: fd.get('drives') === 'on', closing_date: t(fd, 'closing_date'),
    region: REGIONS.includes(t(fd, 'region')) ? t(fd, 'region') : null,
    questionnaire: ['cyw', 'pc', 'pm', 'director', 'hr', 'hs', 'relief'].includes(t(fd, 'questionnaire')) ? t(fd, 'questionnaire') : null,
  };
  row.shift_pattern = PATTERNS[t(fd, 'shift_pattern')] ? t(fd, 'shift_pattern') : null;
  if (row.shift_pattern) {   // the pattern sets the job type and, if blank, the hours (Dec 7 2026)
    const pt = PATTERNS[row.shift_pattern];
    row.employment_type = pt.type;
    if (!row.hours_per_week && pt.hours) row.hours_per_week = pt.hours;
    if (row.shift_pattern === 'office') row.shift_team = null;
    if (row.shift_pattern === 'relief') row.shift_team = row.shift_team ?? 'Any';
  }
  if (!row.region && row.location) { const r = regionFor({ location: row.location }); if (r !== 'Several regions') row.region = r; }
  if (!row.title) back('error=' + encodeURIComponent('Enter a job title.'));
  if (row.wage_min && row.wage_max && row.wage_max < row.wage_min) back('error=' + encodeURIComponent('The top of the wage range is lower than the bottom.'));
  const { data, error } = id
    ? await supabase.from('job_postings').update(row).eq('id', id).select('id').single()
    : await supabase.from('job_postings').insert({ ...row, created_by: user.id }).select('id').single();
  if (error) back('error=' + encodeURIComponent(error.message.includes('wage_to_open') ? 'An open posting needs a wage range (B.C. pay transparency).' : error.message));
  // Create and publish (standard postings, Dec 7 2026): open it now and send the job alerts.
  if (!id && fd.get('publish') === '1') {
    const { error: pubErr } = await supabase.from('job_postings').update({ status: 'Open', published_by: user.id, published_at: new Date().toISOString() }).eq('id', data.id);
    if (pubErr) {
      revalidatePath('/hr/jobs');
      redirect(`/hr/jobs/${data.id}?error=${encodeURIComponent(pubErr.message.includes('wage_to_open') ? 'Saved as a draft. Add the wage range, then publish (B.C. pay transparency rules require it).' : 'Saved as a draft. Could not publish: ' + pubErr.message)}`);
    }
    let alerts = '';
    try { const r = await sendJobAlerts(data.id); if (r.matched) alerts = ` Job alert sent to ${r.matched} subscriber${r.matched === 1 ? '' : 's'}.`; } catch {}
    revalidatePath('/hr/jobs'); revalidatePath('/jobs');
    redirect(`/hr/jobs/${data.id}?ok=${encodeURIComponent('Published. It is now on the Careers page.' + alerts)}`);
  }
  revalidatePath('/hr/jobs'); revalidatePath('/jobs');
  redirect(`/hr/jobs/${data.id}?ok=${encodeURIComponent(id ? 'Posting saved.' : 'Posting created as a draft. Check it, then publish it.')}`);
}

export async function setPostingStatus(fd) {
  const { supabase, user } = await editor();
  const id = t(fd, 'id'); const status = t(fd, 'status');
  if (!['Draft', 'Open', 'Closed'].includes(status)) redirect(`/hr/jobs/${id}`);
  const { data: before } = await supabase.from('job_postings').select('status').eq('id', id).maybeSingle();
  const patch = { status, ...(status === 'Open' ? { published_by: user.id, published_at: new Date().toISOString() } : {}) };
  const { error } = await supabase.from('job_postings').update(patch).eq('id', id);
  if (error) redirect(`/hr/jobs/${id}?error=${encodeURIComponent(error.message.includes('wage_to_open') ? 'Add the wage range before publishing (B.C. pay transparency rules require it on public postings).' : error.message)}`);
  // Job alerts: email matching subscribers when a posting goes live (each person once per posting).
  let alerts = '';
  if (status === 'Open' && before?.status !== 'Open') { try { const r = await sendJobAlerts(id); if (r.matched) alerts = ` Job alert sent to ${r.matched} subscriber${r.matched === 1 ? '' : 's'}.`; } catch {} }
  revalidatePath('/hr/jobs'); revalidatePath('/jobs'); revalidatePath(`/hr/jobs/${id}`);
  redirect(`/hr/jobs/${id}?ok=${encodeURIComponent({ Open: 'Published. It is now on the Careers page.' + alerts, Closed: 'Closed. It is no longer on the Careers page.', Draft: 'Moved back to draft.' }[status])}`);
}

export async function updateApplication(fd) {
  const { supabase } = await editor();
  const id = t(fd, 'id');
  const patch = {};
  const status = t(fd, 'status');
  if (status && STATUSES.includes(status)) patch.status = status;
  if (fd.has('hr_notes')) patch.hr_notes = t(fd, 'hr_notes', 6000);
  const { error } = await supabase.from('job_applications').update(patch).eq('id', id);
  if (error) redirect(`/hr/jobs/application/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath(`/hr/jobs/application/${id}`); revalidatePath('/hr/jobs');
  redirect(`/hr/jobs/application/${id}?ok=${encodeURIComponent(status ? `Moved to ${status}.` : 'Notes saved.')}`);
}

// Pre-screening: open a pre-screening file already filled in with the applicant's details.
export async function startPrescreen(fd) {
  const { supabase } = await editor();
  const id = t(fd, 'id');
  const { data: a } = await supabase.from('job_applications').select('*, posting:posting_id(id, title, position, program, drives, questionnaire)').eq('id', id).maybeSingle();
  if (!a) redirect('/hr/jobs');
  if (a.prescreen_id) redirect(`/hr/prescreen/${a.prescreen_id}?tab=link`);
  const x = a.answers ?? {};
  // Copy what they already gave on the Careers application, so they only check it and sign (nothing typed twice).
  const prefill = {
    address: [x.contact?.address, x.contact?.city, x.contact?.postal].filter(Boolean).join(', ') || null,
    outside: x.prequal?.outside_bc ?? '',
    // Shifts, start date and kind of work from the application's availability section.
    avail: (x.availability?.shifts ?? []).map((v) => (v === 'Overnights' ? 'Overnights (awake)' : v)),
    start: x.availability?.date ?? '',
    type: (x.availability?.types ?? []).includes('Casual / relief') && (x.availability?.types ?? []).length === 1 ? 'Relief worker' : 'Employee',
    from_application: true,
    summary: (x.work ?? []).filter((w) => w?.duties).map((w) => `${w.title ?? ''} at ${w.employer ?? ''}: ${w.duties}`).join('\n\n').slice(0, 5000) || '',
    roles: (x.work ?? []).slice(0, 2).map((w) => ({ employer: w.employer ?? '', title: w.title ?? '', from: w.start ?? '', to: w.current ? '' : w.end ?? '', duties: w.duties ?? '' })),
    refs: (x.refs ?? []).slice(0, 3).map((r) => ({ name: r.name ?? '', title: r.title ?? '', org: r.agency ?? '', rel: 'Manager / supervisor', phone: r.phone ?? '', email: r.email ?? '', years: r.how_long ?? '' })),
    check: {
      age19: x.prequal?.age19 ? { status: x.prequal.age19 } : undefined,
      work_canada: x.prequal?.work_canada ? { status: x.prequal.work_canada } : undefined,
      noBreaks: x.prequal?.no_breaks ? { status: x.prequal.no_breaks } : undefined,
      teams: x.prequal?.shift ? { status: x.prequal.shift } : undefined,
    },
  };
  const { data: ps, error } = await supabase.from('prescreens').insert({
    first_name: a.first_name, last_name: a.last_name, email: a.email, phone: a.phone,
    position: a.posting ? questionnaireFor(a.posting).title : null, program: a.posting?.program ?? 'Both', drives: !!a.posting?.drives, lived_outside: x.prequal?.outside_bc === 'yes',
    token: (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, ''), require_code: true,
    application_no: a.application_no ?? null, posting_id: a.posting?.id ?? null, prefill,
    file_notes: `From online application ${a.application_no ?? ''} ${a.posting?.title ?? ''} (submitted ${a.submitted_at?.slice(0, 10) ?? ''}).`.slice(0, 2000),
  }).select('id').single();
  if (error) redirect(`/hr/jobs/application/${id}?error=${encodeURIComponent('Could not open pre-screening: ' + error.message)}`);
  await supabase.from('job_applications').update({ prescreen_id: ps.id, status: 'Pre-screening' }).eq('id', id);
  let note = 'Pre-screening file opened with the applicant’s details.';
  if (adminKey()) {
    const admin = createAdminClient();
    // Copy the resume onto the pre-screening file so reviewers (including PCs and PMs) can open it.
    if (a.resume_path) {
      const ext = a.resume_path.split('.').pop();
      const dest = `prescreen/${ps.id}/resume-${Date.now()}.${ext}`;
      const { error: ce } = await admin.storage.from('applications').copy(a.resume_path, dest);
      if (!ce) await admin.from('prescreens').update({ resume_path: dest, resume_name: a.resume_name }).eq('id', ps.id);
    }
    const r = await emailPrescreenLink(admin, ps.id);
    note += r.ok ? ` The private link was emailed to ${r.to}.` : ` The link could not be emailed (${r.error}); send it from the Applicant link tab.`;
  }
  revalidatePath('/hr/prescreen'); revalidatePath(`/hr/jobs/application/${id}`);
  redirect(`/hr/prescreen/${ps.id}?tab=link&ok=${encodeURIComponent(note)}`);
}

// Not selected: a polite email from HR (no personal name), after HR confirms.
export async function declineApplication(fd) {
  const { supabase } = await editor();
  const id = t(fd, 'id');
  if (fd.get('confirm') !== 'on') redirect(`/hr/jobs/application/${id}?error=${encodeURIComponent('Tick the box to confirm.')}#decline`);
  const { data: a } = await supabase.from('job_applications').select('id, first_name, email, status, decline_emailed_at, posting:posting_id(title, job_id)').eq('id', id).maybeSingle();
  if (!a) redirect('/hr/jobs');
  const { error } = await supabase.from('job_applications').update({ status: 'Not selected' }).eq('id', id);
  if (error) redirect(`/hr/jobs/application/${id}?error=${encodeURIComponent(error.message)}`);
  let note = 'Marked as not selected.';
  if (fd.get('send_email') === 'on' && !a.decline_emailed_at) {
    const r = await sendEmail({
      to: a.email,
      subject: `Your application to Evergreen Community Care — ${a.posting?.job_id ?? ''}`,
      text: `Hello ${a.first_name},\n\nThank you for your interest in the ${a.posting?.title} position (Job ID ${a.posting?.job_id}) and for the time you put into your application. After careful review, we have decided not to move forward with your application for this position.\n\nWe encourage you to apply for future openings on our Careers page.\n\nWe wish you all the best.\n\nEvergreen Community Care — HR`,
    });
    if (!r.error) { await supabase.from('job_applications').update({ decline_emailed_at: new Date().toISOString() }).eq('id', id); note += ' The email was sent.'; }
    else note += ` The email could not be sent (${r.error}).`;
  }
  revalidatePath(`/hr/jobs/application/${id}`); revalidatePath('/hr/jobs');
  redirect(`/hr/jobs/application/${id}?ok=${encodeURIComponent(note)}`);
}

// HR: save the hiring team's questionnaire scores (0–3) and interview notes.
export async function saveScores(fd) {
  const { supabase, profile } = await editor();
  const id = t(fd, 'id');
  const score = (k) => { const v = t(fd, k); const n = v === null ? null : Number(v); return [0, 1, 2, 3].includes(n) ? n : null; };
  const ex = {}; const interview = {}; const notes = {};
  for (let i = 1; i <= 6; i++) { const v = score(`ex.ex${i}`); if (v !== null) ex[`ex${i}`] = v; }
  for (let i = 0; i < 8; i++) { const v = score(`interview.${i}`); if (v !== null) interview[i] = v; const n = t(fd, `note.${i}`, 1500); if (n) notes[i] = n; }
  const hr_scores = { ex, interview, notes, by_name: profile.full_name ?? null, at: new Date().toISOString() };
  const { error } = await supabase.from('job_applications').update({ hr_scores }).eq('id', id);
  const q = error ? `error=${encodeURIComponent(error.message)}` : `ok=${encodeURIComponent('Scores saved.')}`;
  revalidatePath(`/hr/jobs/application/${id}`);
  redirect(`/hr/jobs/application/${id}?${q}#questionnaire`);
}
