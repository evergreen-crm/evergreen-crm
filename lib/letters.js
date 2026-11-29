// Letters centre (Roles plan Phase C): the standard letters to staff, filled from the staff record, edited by
// HR, made into a PDF with the signature box already placed, and sent through the e-signature system.
// Promotion and board appointment letters carry the role charter for the new position as Schedule A.
import 'server-only';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { personLabel } from '@/lib/levels';
import { LOGO_PNG_BASE64 } from '@/lib/brandLogo';

export const LETTER_KINDS = {
  probation_confirm: { label: 'Probation confirmation', icon: '🎉', sign: true, category: 'Contract or job change' },
  position_change: { label: 'Promotion / position change', icon: '🌱', sign: true, category: 'Contract or job change', charter: true },
  pay_change: { label: 'Pay change', icon: '💲', sign: true, category: 'Contract or job change' },
  verification: { label: 'Employment verification', icon: '📄', sign: false, category: 'Other' },
  end_of_employment: { label: 'End of employment', icon: '👋', sign: true, category: 'Contract or job change' },
  board_appointment: { label: 'Board appointment', icon: '🏛', sign: true, category: 'Contract or job change', charter: true },
};

// Role charter for each position (ECC-ROLE-2026-001 … 013, Policy Library D10).
export const CHARTER_OF = { cyw: 'ECC-ROLE-2026-001', csw: 'ECC-ROLE-2026-002', team_leader: 'ECC-ROLE-2026-003', pc: 'ECC-ROLE-2026-004',
  pm: 'ECC-ROLE-2026-005', clinical_lead: 'ECC-ROLE-2026-006', hr: 'ECC-ROLE-2026-007', payroll: 'ECC-ROLE-2026-008', doo: 'ECC-ROLE-2026-009',
  ed: 'ECC-ROLE-2026-010', cso: 'ECC-ROLE-2026-011', ceo: 'ECC-ROLE-2026-012', board: 'ECC-ROLE-2026-013' };

const long = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '[date]');
// Occupation codes (NOC 2021) for immigration letters. Others: HR confirms.
export const NOC_OF = { cyw: '42201 – Social and community service workers', csw: '42201 – Social and community service workers',
  team_leader: '42201 – Social and community service workers', pc: '42201 – Social and community service workers',
  pm: '40030 – Managers in social, community and correctional services' };
export const PURPOSES = { general: 'General', bank: 'Bank, mortgage or rental', immigration: 'Immigration (IRCC)' };
const money = (w) => (w?.rate == null ? null : `$${Number(w.rate).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per ${w.unit === 'year' ? 'year' : 'hour'}${w.level ? ` (Grid ${w.level}, Step 1)` : ''}`);

// Everything a letter needs about one person. db: a client that can read the person (HR / manager session or admin).
export async function letterContext(db, profileId, details = {}) {
  const [{ data: p }, { data: sd }, { data: prob }, { data: rates }] = await Promise.all([
    db.from('profiles').select('id, full_name, email, home_id, homes:homes!profiles_home_id_fkey(name)').eq('id', profileId).maybeSingle(),
    db.from('staff_details').select('position, hire_date, program, employment_type, hours_per_week, employee_no, last_day, separation_reason').eq('profile_id', profileId).maybeSingle(),
    db.from('staff_probation').select('status, confirmed_on').eq('staff_id', profileId).maybeSingle(),
    db.from('pay_rates').select('position, position_key'),
  ]);
  const position = details.newPosition || sd?.position || '[position]';
  const key = (rates ?? []).find((r) => r.position === position)?.position_key ?? null;
  let wage = null;
  try { const { data } = await db.rpc('position_wage', { p_position: position, p_on: details.effective || new Date().toISOString().slice(0, 10), p_program: sd?.program ?? 'All' }); wage = data; } catch {}
  // Actual hours from timesheets: average per week over the last 13 weeks, and this calendar year.
  const since = new Date(Date.now() - 91 * 86400000).toISOString();
  const yearStart = `${new Date().getFullYear()}-01-01T00:00:00Z`;
  const { data: te } = await db.from('time_entries').select('clock_in, clock_out, break_minutes').eq('profile_id', profileId).not('clock_out', 'is', null).gte('clock_in', since < yearStart ? since : yearStart);
  const hrs = (rows) => rows.reduce((t, r) => t + Math.max(0, (new Date(r.clock_out) - new Date(r.clock_in)) / 3600000 - (r.break_minutes ?? 0) / 60), 0);
  const all = te ?? [];
  const hours13 = Math.round((hrs(all.filter((r) => r.clock_in >= since)) / 13) * 10) / 10;
  const hoursYtd = Math.round(hrs(all.filter((r) => r.clock_in >= yearStart)));
  // Actual pay: the accepted offer if there is one, otherwise the pay table.
  const { data: off } = await db.from('offer_letters').select('wage, wage_unit, hours').eq('profile_id', profileId).eq('status', 'Accepted').order('accepted_at', { ascending: false }).limit(1).maybeSingle();
  const rate = off?.wage != null ? { rate: off.wage, unit: off.wage_unit === 'year' ? 'year' : 'hour' } : wage;
  const perWeek = Number(String(sd?.hours_per_week ?? off?.hours ?? '').match(/\d+(\.\d+)?/)?.[0]) || null;
  const yearly = rate?.rate == null ? null : rate.unit === 'year' ? Number(rate.rate) : perWeek ? Math.round(Number(rate.rate) * perWeek * 52) : null;
  return { hours13, hoursYtd, hasTime: all.length > 0, perWeek, rate, yearly, noc: NOC_OF[key] ?? null, person: p, sd: sd ?? {}, prob: prob ?? {}, position, oldPosition: sd?.position ?? null, positionKey: key, charter: CHARTER_OF[key] ?? null, wage, payText: details.payText || money(wage) || '[pay – HR to confirm]', home: p?.homes?.name ?? null };
}

function verificationLetter(ctx, d, name) {
  const purpose = d.purpose ?? 'general';
  const current = !ctx.sd.last_day;
  const cad = (n) => `$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const status = [ctx.sd.employment_type ? `permanent ${String(ctx.sd.employment_type).toLowerCase()}` : 'permanent',
    ctx.prob.status === 'Confirmed full-time' ? 'probation completed' : ctx.prob.status === 'On probation' ? 'in probation' : null,
    current ? 'continuing, with no end date' : null].filter(Boolean).join(', ');
  const lines = [
    `- Position: ${ctx.position}`,
    `- Employer: Evergreen Community Care Inc., a licensed residential care agency in British Columbia`,
    `- Start date: ${long(ctx.sd.hire_date)}`,
    ctx.sd.last_day ? `- Last day of work: ${long(ctx.sd.last_day)}` : null,
    `- Employment status: ${status}`,
  ];
  if (d.includeHours) {
    lines.push(`- Regular hours: ${ctx.perWeek ? `${ctx.perWeek} hours per week` : '[regular hours per week]'}; 8-hour shifts on a day, evening or night team`);
    lines.push(ctx.hasTime ? `- Hours actually worked: an average of ${ctx.hours13} hours per week over the last 13 weeks, and ${ctx.hoursYtd.toLocaleString('en-CA')} hours so far this year (from Evergreen's timesheets)` : '- Hours actually worked: [no timesheet records yet]');
  }
  if (d.includePay) {
    lines.push(ctx.rate?.rate != null ? `- Pay: ${cad(ctx.rate.rate)} per ${ctx.rate.unit === 'year' ? 'year' : 'hour'}${ctx.yearly && ctx.rate.unit !== 'year' ? `, about ${cad(ctx.yearly)} a year at regular hours` : ''}, paid every two weeks by direct deposit` : '- Pay: [pay – HR to confirm]');
  }
  if (purpose === 'immigration') {
    lines.push(`- Occupation (NOC 2021): ${ctx.noc ?? '[NOC code – HR to confirm]'}`);
  }
  const duties = purpose === 'immigration'
    ? `\n\nThe main duties of the position are set out in the role charter${ctx.charter ? ` (${ctx.charter})` : ''}, attached as Schedule A. In summary, ${['cyw', 'csw', 'team_leader'].includes(ctx.positionKey) || !ctx.positionKey ? 'the employee provides direct care and support to the children, youth or adults living in our homes, keeps daily records and reports, follows care plans and safety procedures, and works as part of a shift team.' : 'the employee leads and supervises care staff and oversees resident care, records, safety and funder requirements in Evergreen\'s homes.'}`
    : '';
  const bankLine = purpose === 'bank' ? '\n\nThis employment is continuing. Evergreen has no plan to end it.' : '';
  return [`Employment verification – ${name}`, `To whom it may concern,

This letter confirms that ${name} ${current ? 'is' : 'was'} employed by Evergreen Community Care Inc.

${lines.filter(Boolean).join('\n')}${duties}${bankLine}

This letter is given at the employee's request${d.includePay || d.includeHours ? ', and with their consent to share their pay and hours' : ''}. To confirm any of this information, please contact ${d.contactName ?? '[HR contact name]'}, ${d.contactTitle ?? 'Human Resources'}, at ${d.contactEmail ?? '[email]'}${d.contactPhone ? ` or ${d.contactPhone}` : ''}.`];
}

// Default title and body (plain text: blank line = new paragraph, "- " = bullet). HR edits before sending.
export function draftLetter(kind, ctx, details = {}) {
  const name = ctx.person?.full_name ?? '[name]';
  const first = name.split(/\s+/)[0];
  const prog = ctx.sd.program === 'MCFD' ? 'MCFD (children and youth)' : ctx.sd.program === 'CLBC' ? 'CLBC (adults)' : 'MCFD and CLBC programs';
  const eff = long(details.effective);
  const charterLine = ctx.charter ? `Your role charter (${ctx.charter}) sets out your duties, who you report to and how your work is measured, and is your job description.` : '';
  const T = {
    probation_confirm: [`Confirmation of employment – ${name}`, `Dear ${first},

I am pleased to confirm that you have successfully completed your probationary period as ${ctx.position} in our ${prog}${ctx.home ? ` at ${ctx.home}` : ''}. Your employment is confirmed effective ${long(details.effective || ctx.prob.confirmed_on)}.

All other terms of your offer letter continue to apply. ${charterLine}

Thank you for the care and commitment you have shown in your first months with Evergreen. Your Program Coordinator will continue to meet with you for supervision, and your Impact Score and training plan are always available on My week and My Impact Score.

Please sign below to confirm you have received this letter.`],
    position_change: [`Change of position – ${name}`, `Dear ${first},

I am pleased to confirm your change of position from ${ctx.oldPosition ?? '[current position]'} to ${ctx.position}, effective ${eff}.

- Position: ${ctx.position}
- Program: ${prog}${ctx.home ? `, ${ctx.home}` : ''}
- Pay: ${ctx.payText}
- Reports to: ${details.reportsTo || '[reports to]'}

The role charter for your new position (${ctx.charter ?? '[role charter]'}) is attached as Schedule A. It is your job description and forms part of this letter. All other terms of your employment stay the same.

Congratulations on this step in your career at Evergreen. Please sign below to accept the new position.`],
    pay_change: [`Change in pay – ${name}`, `Dear ${first},

This letter confirms a change in your pay as ${ctx.position}, effective ${eff}.

- New pay: ${ctx.payText}
- Reason: ${details.reason || '[for example: annual step increase, wage grid update, change of position]'}

All other terms of your employment stay the same. Please sign below to confirm you have received this letter.`],
    verification: verificationLetter(ctx, details, name),
    end_of_employment: [`End of employment – ${name}`, `Dear ${first},

This letter confirms that your employment with Evergreen Community Care as ${ctx.position} ends on ${long(details.effective || ctx.sd.last_day)}${details.reason ? ` (${details.reason})` : ''}.

- Final pay, including any vacation pay owing, will be paid on or before the date required by the Employment Standards Act.
- Your Record of Employment will be filed with Service Canada within 5 days of your last pay period.
- Please return all Evergreen property by your last day: keys, ID badge, phone or other devices, and any records.
- Your duty of confidentiality about the youth, adults, families and staff you worked with continues after your employment ends.
- Your access to the Evergreen CRM ends on your last day.

Thank you for your work with Evergreen. Please sign below to confirm you have received this letter.`],
    board_appointment: [`Appointment to the Board of Directors – ${name}`, `Dear ${first},

On behalf of Evergreen Community Care Inc., I am pleased to confirm your appointment to the Board of Directors, effective ${eff}${details.termYears ? `, for a term of ${details.termYears} year(s)` : ''}.

The Board of Directors charter (ECC-ROLE-2026-013) is attached as Schedule A and sets out the Board's role, meetings and duties.

Declarations – by signing below you confirm that:
- Conflict of interest: you will declare any personal, family or financial interest in a matter before the Board, renew this declaration every year, and not take part in a decision where you have a conflict.
- Confidentiality: you will keep confidential all information about the youth, adults, families, staff and business of Evergreen that you learn as a director, during and after your term.
- Screening: you consent to a Criminal Record Check (vulnerable sector) as required for directors of an agency serving children, youth and vulnerable adults.

Please sign below to accept the appointment and the declarations.`],
  };
  const [title, body] = T[kind];
  return { title, body };
}

const GREEN = rgb(0.18, 0.37, 0.31);
const INK = rgb(0.1, 0.12, 0.11);

function wrapLines(font, text, size, maxW) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}
const clean = (s) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E\n]/g, '');

// Makes the letter PDF. Returns { bytes, fields } – fields are the signature and date boxes for the employee.
export async function letterPdf({ title, body, kind, personName, issuerName, issuerTitle, date, charterBytes, profileId }) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 72, size = 10.5, lh = 15;
  // The Evergreen logo with "Supporting Growth. Building Futures." – the same logo as the policy manuals.
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_BASE64, 'base64'));
  const TAG = 'Evergreen Community Care Inc.  |  Supporting Growth. Building Futures.';
  let page, y;
  const newPage = () => {
    const first = doc.getPageCount() === 0;
    page = doc.addPage([W, H]);
    if (first) {
      const lw = 130, lhgt = lw * logo.height / logo.width;
      page.drawImage(logo, { x: (W - lw) / 2, y: H - 36 - lhgt, width: lw, height: lhgt });
      page.drawLine({ start: { x: M, y: H - 48 - lhgt }, end: { x: W - M, y: H - 48 - lhgt }, thickness: 1.2, color: GREEN });
      y = H - 74 - lhgt;
    } else {
      const lw = 58, lhgt = lw * logo.height / logo.width;
      page.drawImage(logo, { x: M, y: H - 30 - lhgt, width: lw, height: lhgt });
      page.drawLine({ start: { x: M, y: H - 38 - lhgt }, end: { x: W - M, y: H - 38 - lhgt }, thickness: 1, color: GREEN });
      y = H - 60 - lhgt;
    }
    const tw = font.widthOfTextAtSize(TAG, 8);
    page.drawLine({ start: { x: M, y: 58 }, end: { x: W - M, y: 58 }, thickness: 0.6, color: GREEN });
    page.drawText(TAG, { x: (W - tw) / 2, y: 45, size: 8, font, color: GREEN });
    const conf = clean(`${title} - Confidential`);
    page.drawText(conf, { x: (W - font.widthOfTextAtSize(conf, 7)) / 2, y: 33, size: 7, font, color: rgb(0.45, 0.48, 0.47) });
  };
  const need = (h) => { if (y - h < 80) newPage(); };
  newPage();
  page.drawText(clean(date), { x: M, y, size, font, color: INK }); y -= lh * 2;
  if (kind !== 'verification') { page.drawText(clean(personName), { x: M, y, size, font: bold, color: INK }); y -= lh * 1.6; }
  for (const l of wrapLines(bold, clean(`Re: ${title}`), 11.5, W - 2 * M)) { page.drawText(l, { x: M, y, size: 11.5, font: bold, color: GREEN }); y -= lh + 1; }
  y -= lh * 0.6;
  for (const para of clean(body).split(/\n{2,}/)) {
    for (const lineRaw of para.split('\n')) {
      const bullet = /^\s*-\s+/.test(lineRaw);
      const text = bullet ? lineRaw.replace(/^\s*-\s+/, '') : lineRaw;
      const x = bullet ? M + 16 : M;
      const lines = wrapLines(font, text, size, W - M - x);
      lines.forEach((l, i) => {
        need(lh);
        if (bullet && i === 0) page.drawText('•', { x: M + 4, y, size, font, color: INK });
        page.drawText(l, { x, y, size, font, color: INK }); y -= lh;
      });
    }
    y -= lh * 0.6;
  }
  need(lh * 5);
  y -= lh * 0.4;
  page.drawText('Sincerely,', { x: M, y, size, font, color: INK }); y -= lh * 2.6;
  page.drawText(clean(issuerName ?? 'Human Resources'), { x: M, y, size, font: bold, color: INK }); y -= lh;
  page.drawText(clean(`${issuerTitle ?? 'Human Resources'}, Evergreen Community Care Inc.`), { x: M, y, size, font, color: INK }); y -= lh * 2;

  const fields = [];
  if (LETTER_KINDS[kind]?.sign) {
    need(130);
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: rgb(0.7, 0.75, 0.72) });
    y -= lh;
    page.drawText('ACKNOWLEDGEMENT', { x: M, y, size: 10, font: bold, color: GREEN }); y -= lh * 1.3;
    for (const l of wrapLines(font, clean(`I, ${personName}, have read this letter${LETTER_KINDS[kind].charter ? ' and Schedule A' : ''} and I accept it.`), size, W - 2 * M)) { page.drawText(l, { x: M, y, size, font, color: INK }); y -= lh; }
    y -= lh * 2.6;
    const pageIndex = doc.getPageCount() - 1;
    page.drawLine({ start: { x: M, y }, end: { x: M + 220, y }, thickness: 0.6, color: INK });
    page.drawLine({ start: { x: M + 300, y }, end: { x: M + 420, y }, thickness: 0.6, color: INK });
    page.drawText('Signature', { x: M, y: y - 11, size: 8, font, color: rgb(0.4, 0.43, 0.42) });
    page.drawText('Date', { x: M + 300, y: y - 11, size: 8, font, color: rgb(0.4, 0.43, 0.42) });
    fields.push({ id: 'sig', type: 'signature', who: `p:${profileId}`, page: pageIndex, rect: [M, y + 1, M + 220, y + 37], label: null, required: true });
    fields.push({ id: 'date', type: 'date', who: `p:${profileId}`, page: pageIndex, rect: [M + 300, y + 1, M + 420, y + 19], label: null, required: true });
  }

  if (charterBytes) {
    try {
      const src = await PDFDocument.load(charterBytes, { ignoreEncryption: true });
      const sep = doc.addPage([W, H]);
      sep.drawText('SCHEDULE A', { x: M, y: H - 120, size: 20, font: bold, color: GREEN });
      sep.drawText('Role charter (job description) for this position', { x: M, y: H - 145, size: 12, font, color: INK });
      const pages = await doc.copyPages(src, src.getPageIndices());
      for (const pg of pages) doc.addPage(pg);
    } catch { /* charter could not be read: the letter still names it */ }
  }
  return { bytes: await doc.save(), fields };
}

// Charter PDF for the position (current version in the Policy Library), for Schedule A.
async function charterBytes(supabase, code) {
  if (!code) return null;
  const { data: pol } = await supabase.from('policies').select('current_version_id').eq('code', code).maybeSingle();
  if (!pol?.current_version_id) return null;
  const { data: v } = await supabase.from('policy_versions').select('file_path, file_type').eq('id', pol.current_version_id).maybeSingle();
  if (!v?.file_path || !/pdf/i.test(v.file_type ?? v.file_path)) return null;
  const { data: blob } = await supabase.storage.from('policies').download(v.file_path);
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

export async function buildLetterPdf(supabase, l, issuer) {
  const ctx = await letterContext(supabase, l.profile_id, l.details ?? {});
  const kind = LETTER_KINDS[l.kind];
  return letterPdf({
    title: l.title, body: l.body, kind: l.kind, personName: ctx.person?.full_name ?? '', profileId: l.profile_id,
    issuerName: issuer?.full_name ?? 'Human Resources', issuerTitle: issuer ? personLabel(issuer) : 'Human Resources',
    date: new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Vancouver' }),
    charterBytes: kind?.charter || (l.kind === 'verification' && l.details?.purpose === 'immigration') ? await charterBytes(supabase, ctx.charter) : null,
  }).then((r) => ({ ...r, ctx }));
}


// Automatic drafts (Roles plan C2), run by the nightly job: probation confirmed, promotion approved, last day entered.
// One draft per event (source_key). HR is told; nothing is sent until a person checks and sends it.
export async function runLetterTriggers(admin, { notifyHR } = {}) {
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [{ data: probs }, { data: promos }, { data: leaving }, { data: ladder }] = await Promise.all([
    admin.from('staff_probation').select('staff_id, confirmed_on').eq('status', 'Confirmed full-time').gte('confirmed_on', since),
    admin.from('staff_promotions').select('id, staff_id, to_step, decided_on').eq('status', 'Approved').gte('decided_on', since),
    admin.from('staff_details').select('profile_id, last_day, separation_reason').not('last_day', 'is', null).gte('last_day', since),
    admin.from('career_ladder').select('step, title, pay_positions'),
  ]);
  const events = [
    ...(probs ?? []).map((p) => ({ key: `probation:${p.staff_id}`, pid: p.staff_id, kind: 'probation_confirm', details: { effective: p.confirmed_on } })),
    ...(promos ?? []).map((p) => {
      const st = (ladder ?? []).find((s) => s.step === p.to_step);
      return { key: `promotion:${p.id}`, pid: p.staff_id, kind: 'position_change', details: { effective: p.decided_on, newPosition: st?.pay_positions?.[0] ?? st?.title } };
    }),
    ...(leaving ?? []).map((p) => ({ key: `end:${p.profile_id}:${p.last_day}`, pid: p.profile_id, kind: 'end_of_employment', details: { effective: p.last_day, reason: p.separation_reason ?? undefined } })),
  ];
  if (!events.length) return { made: 0 };
  const { data: have } = await admin.from('staff_letters').select('source_key').in('source_key', events.map((e) => e.key));
  const done = new Set((have ?? []).map((h) => h.source_key));
  let made = 0;
  for (const e of events.filter((x) => !done.has(x.key))) {
    const details = Object.fromEntries(Object.entries(e.details).filter(([, v]) => v != null));
    const ctx = await letterContext(admin, e.pid, details);
    if (!ctx.person) continue;
    const { title, body } = draftLetter(e.kind, ctx, details);
    const { error } = await admin.from('staff_letters').insert({ profile_id: e.pid, kind: e.kind, title, body, details, status: 'Draft', source_key: e.key });
    if (error) continue;
    made++;
    if (notifyHR) await notifyHR(`✉️ Letter ready to check: ${LETTER_KINDS[e.kind].label}`, `A ${LETTER_KINDS[e.kind].label.toLowerCase()} letter for ${ctx.person.full_name} was drafted from the staff record. Check it and send it for signature.`, '/letters', `letter:${e.key}`);
  }
  return { made };
}
