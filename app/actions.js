'use server';
import { fail } from '@/lib/fail';
// Everything that SAVES data. Each action runs on the server.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { roleForLevel, levelName, needsHome, parseAccess, groupName } from '@/lib/levels';

const text = (formData, key) => {
  const v = formData.get(key);
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
};

function cleanPhone(value) {
  if (!value) return null;
  const digits = value.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return '+1' + digits;
  return '+' + digits;
}

// ---------------- Shift notes ----------------

export async function addShiftNote(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const residentId = text(formData, 'resident_id');
  const signNow = formData.get('sign') === 'yes';

  const { error } = await supabase.from('shift_notes').insert({
    resident_id: residentId,
    author_id: user.id,
    shift: text(formData, 'shift'),
    mood: text(formData, 'mood'),
    meals: text(formData, 'meals'),
    activities: text(formData, 'activities'),
    note: text(formData, 'note'),
    share_with_family: formData.get('share_with_family') === 'on',
    signed_at: signNow ? new Date().toISOString() : null,
  });
  if (error) await fail('Could not save note: ' + error.message);
  revalidatePath(`/residents/${residentId}`);
}

export async function signShiftNote(formData) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const noteId = text(formData, 'note_id');
  const residentId = text(formData, 'resident_id');
  const { error } = await supabase
    .from('shift_notes')
    .update({ signed_at: new Date().toISOString() })
    .eq('id', noteId);
  if (error) await fail('Could not sign note: ' + error.message);
  revalidatePath(`/residents/${residentId}`);
}

// ---------------- Admin: homes & residents ----------------

export async function addHome(formData) {
  const { supabase } = await requireUser(['admin']);
  const { error } = await supabase.from('homes').insert({
    name: text(formData, 'name'),
    address: text(formData, 'address'),
    licence_number: text(formData, 'licence_number'),
  });
  if (error) await fail(error.message);
  revalidatePath('/admin');
}

export async function addResident(formData) {
  const { supabase } = await requireUser(['admin', 'manager']);
  const { error } = await supabase.from('residents').insert({
    home_id: text(formData, 'home_id'),
    first_name: text(formData, 'first_name'),
    last_name: text(formData, 'last_name'),
    date_of_birth: text(formData, 'date_of_birth'),
    admission_date: text(formData, 'admission_date'),
    allergies: text(formData, 'allergies'),
  });
  if (error) await fail(error.message);
  revalidatePath('/admin');
  revalidatePath('/');
}

// ---------------- Admin: give each person access ----------------

export async function inviteUser(formData) {
  // 1. Only an admin may do this (checked with THEIR login, not the secret key).
  const { supabase: mine, user: me } = await requireUser(['admin']);

  const fullName = text(formData, 'full_name');
  const email = text(formData, 'email')?.toLowerCase() ?? null;
  const phone = cleanPhone(text(formData, 'phone'));
  // "level" is 1-8 (staff levels) or "family". Older forms may still send "role".
  const levelChoice = text(formData, 'level') ?? text(formData, 'role');
  const isFamily = levelChoice === 'family';
  const legacy = { admin: 8, manager: 3, staff: 1 };
  const access = isFamily ? null : parseAccess(String(legacy[levelChoice] ?? levelChoice));
  const level = access?.level ?? null;
  const group = access?.group ?? null;
  const role = isFamily ? 'family' : roleForLevel(level);
  const homeId = text(formData, 'home_id');
  const residentId = text(formData, 'resident_id');

  if (!fullName || (!email && !phone)) {
    redirect('/admin?error=' + encodeURIComponent('Name and an email or cell number are required.'));
  }
  if (!isFamily && !access) {
    redirect('/admin?error=' + encodeURIComponent('Choose an access level.'));
  }
  if (!isFamily && needsHome(level, group) && !homeId) {
    redirect('/admin?error=' + encodeURIComponent(`Pick a home for ${levelName(level)} staff.`));
  }
  if (role === 'family' && !residentId) {
    redirect('/admin?error=' + encodeURIComponent('Pick the resident this family member may see.'));
  }

  const admin = createAdminClient();

  // 2. Create the login account. They prove they own the email/phone
  //    every time they sign in, by entering the code we send there.
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: email ?? undefined,
    phone: phone ?? undefined,
    email_confirm: !!email,
    phone_confirm: !!phone,
    user_metadata: { full_name: fullName },
  });
  if (createError) {
    redirect('/admin?error=' + encodeURIComponent('Could not add user: ' + createError.message));
  }

  const userId = created.user.id;

  // 3. Their profile = role + home.
  const profileRow = {
    id: userId,
    full_name: fullName,
    email,
    phone,
    role,
    level,
    home_id: !group && (role === 'staff' || role === 'manager') ? homeId : null,
    ...(group ? { staff_group: group } : {}),
    added_by: me.id,   // who added them: late policy alerts also go to this person
  };
  let { error: profileError } = await admin.from('profiles').insert(profileRow);
  if (profileError && /added_by/.test(profileError.message)) {
    delete profileRow.added_by;   // supabase/profiles-added-by.sql not run yet
    ({ error: profileError } = await admin.from('profiles').insert(profileRow));
  }
  if (profileError && /level/.test(profileError.message)) {
    // supabase/access-levels.sql not run yet: save without the level.
    delete profileRow.level;
    ({ error: profileError } = await admin.from('profiles').insert(profileRow));
  }
  if (profileError) {
    await admin.auth.admin.deleteUser(userId); // undo half-made account
    redirect('/admin?error=' + encodeURIComponent('Could not save profile: ' + profileError.message));
  }

  // 4. Family: link to their one resident.
  if (role === 'family') {
    await admin.from('family_links').insert({
      family_id: userId,
      resident_id: residentId,
      relationship: text(formData, 'relationship'),
    });
  }

  // 5. Staff with a position, full-time / part-time and a joining date: save the job and let the database write
  //    and send the offer letter (supabase/auto-offer.sql). The wage comes from the pay rate table.
  let offerNote = '';
  if (role !== 'family') {
    const position = text(formData, 'position');
    const type = text(formData, 'employment_type');
    const hireDate = text(formData, 'hire_date');
    const hrs = Number(text(formData, 'hours_per_week'));
    if (position && ['Full-time', 'Part-time'].includes(type) && /^\d{4}-\d{2}-\d{2}$/.test(hireDate ?? '')) {
      const { error: jobError } = await admin.from('staff_details').upsert({
        profile_id: userId, position, employment_type: type, hire_date: hireDate,
        hours_per_week: hrs > 0 && hrs <= 60 ? hrs : null, home_address: (text(formData, 'home_address') ?? '').slice(0, 200) || null, updated_at: new Date().toISOString(),
      });
      if (jobError) offerNote = ' The job details could not be saved, so no offer letter was made: open HR & People → the person → Job.';
      else {
        const { data: offer, error: offerError } = await mine.rpc('auto_offer', { p_profile: userId });
        if (offerError) offerNote = ' The job was saved, but the offer letter could not be made: open HR & People → the person → Job and press Save.';
        else if (offer?.status === 'sent') {
          const { emailOfferLink } = await import('@/lib/offerEmail');
          const mailed = email ? await emailOfferLink(offer.id) : false;
          offerNote = ` Their offer letter was written and sent to them to sign${mailed ? ', with an email link' : ' (they will see it in the portal)'}.`;
        } else if (offer?.status === 'ready_for_hr') offerNote = ' Their offer letter is written and waiting for HR to check and send it (HR has been told).';
        else if (offer?.status === 'waiting_rate') offerNote = ` Their offer letter is ready but “${position}” has no pay rate yet. Set it on Pay rates and the letter is sent automatically.`;
        else offerNote = ' No offer letter was made. Open HR & People → the person → Job to check.';
      }
    } else if (position || type || hireDate) {
      offerNote = ' No offer letter yet: it needs the position, full-time or part-time, and the joining date. Add them on HR & People → the person → Job.';
    }
  }

  // 7. Hired from a pre-screening file (Nov 20): link the file, copy the certificates they ticked "I have it"
  //    (with their photos) into the staff file to verify, and start onboarding: checklist, training plan with
  //    due dates, and with it the 6-day orientation. Their job application, if any, is marked hired.
  const fromPs = text(formData, 'from_ps');
  if (fromPs && /^[0-9a-f-]{36}$/i.test(fromPs) && role !== 'family') {
    const { hireFromPrescreen } = await import('@/lib/hireFromPrescreen');
    offerNote += await hireFromPrescreen(admin, { psId: fromPs, userId, hiredBy: me.id, hireDate: text(formData, 'hire_date') });
  }

  // 6. Hired from an online job application (plan B5): link it, and copy their certificates into the staff file
  //    (not verified yet: HR verifies them against the originals), so expiry reminders start right away.
  const fromApp = fromPs ? null : text(formData, 'from_app');
  if (fromApp && /^[0-9a-f-]{36}$/i.test(fromApp) && role !== 'family') {
    const { data: app } = await admin.from('job_applications').select('id, answers, profile_id, status').eq('id', fromApp).maybeSingle();
    if (app && !app.profile_id) {
      await admin.from('job_applications').update({ profile_id: userId, status: 'Hired' }).eq('id', app.id);
      // Work permit: its expiry goes into the staff file so the 90 / 60 / 30 / 7-day reminders start.
      const pq = app.answers?.prequal ?? {};
      if (pq.work_canada_expiry && pq.status && !['Canadian citizen', 'Permanent resident'].includes(pq.status)) {
        await admin.from('certifications').insert({ profile_id: userId, cert_type: 'Work permit', expires_on: pq.work_canada_expiry,
          notes: `${pq.status}. From the online job application (proof in the application file) — check the original and verify.` });
        offerNote += ' Work permit expiry added to the staff file (reminders on).';
      }
      const certs = (app.answers?.certs ?? []).filter((c) => c?.name && (c.issued || c.expires));
      if (certs.length) {
        await admin.from('trainings').insert(certs.map((c) => ({
          profile_id: userId, title: (c.name === 'Other' ? c.other || 'Certificate' : c.name).slice(0, 200),
          completed_on: c.issued || new Date().toISOString().slice(0, 10), expires_on: c.expires || null,
          certificate_no: c.number ? String(c.number).slice(0, 60) : null,
          notes: 'From the online job application — check the original and verify.',
        })));
        offerNote += ` ${certs.length} certificate${certs.length === 1 ? '' : 's'} from the application copied into the staff file (to verify).`;
      }
    }
  }

  // 8. Hired directly, without a pre-screening file (dry run, Nov 29 2026): start the same onboarding checklist,
  //    training plan, 6-day orientation and probation reviews, once – only for a new hire with a position and start date.
  const directHire = text(formData, 'hire_date');
  if (!fromPs && role !== 'family' && text(formData, 'position') && /^\d{4}-\d{2}-\d{2}$/.test(directHire ?? '')) {
    const [{ data: hasOnb }, { data: hasProb }, { data: home }] = await Promise.all([
      admin.from('onboardings').select('profile_id').eq('profile_id', userId).maybeSingle(),
      admin.from('staff_probation').select('staff_id').eq('staff_id', userId).maybeSingle(),
      text(formData, 'home_id') ? admin.from('homes').select('program').eq('id', text(formData, 'home_id')).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (!hasOnb) {
      const { createOnboarding } = await import('@/lib/onboardingStart');
      const program = ['MCFD', 'CLBC'].includes(home?.program) ? home.program : 'Both';
      const onb = await createOnboarding(admin, { profileId: userId, hire: directHire, program, sentBy: me.id });
      offerNote += onb.error ? ` Onboarding could not be started (${onb.error}).` : ' Onboarding checklist, training plan and 6-day orientation started.';
    }
    if (!hasProb) {
      const { error: pe } = await admin.from('staff_probation').insert({ staff_id: userId, hire_date: directHire, position: text(formData, 'position') });
      if (!pe) offerNote += ' Probation reviews booked.';
    }
  }

  revalidatePath('/admin');
  revalidatePath('/hr');
  redirect('/admin?ok=' + encodeURIComponent(`${fullName} can now sign in with a code.${offerNote}`));
}

// Turn access off (or back on) instantly. Accounts are never deleted,
// so the audit trail stays complete.
export async function setUserActive(formData) {
  const { user } = await requireUser(['admin']);
  const userId = text(formData, 'user_id');
  const active = formData.get('active') === 'true';
  if (userId === user.id) {
    redirect('/admin?error=' + encodeURIComponent("You can't turn off your own account."));
  }

  const admin = createAdminClient();
  await admin.from('profiles').update({ active }).eq('id', userId);
  // Ban = they are logged out and can't get new codes. ~100 years.
  await admin.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });

  revalidatePath('/admin');
}

// Move a person to another access level (their security level) and/or home.
export async function setUserLevel(formData) {
  const { supabase, user } = await requireUser(['admin']);
  const userId = text(formData, 'user_id');
  const access = parseAccess(text(formData, 'level'));
  if (!access) redirect('/admin?error=' + encodeURIComponent('Choose a level from 1 to 8, HR or Payroll.'));
  const { level, group } = access;
  const homeId = group ? null : text(formData, 'home_id');
  if (userId === user.id && level < 8) {
    redirect('/admin?error=' + encodeURIComponent("You can't lower your own level — ask another Administrator."));
  }
  if (needsHome(level, group) && !homeId) {
    redirect('/admin?error=' + encodeURIComponent(`Pick a home for ${levelName(level)} staff.`));
  }
  // Signed in as the admin: the database rules check this is allowed.
  const { error } = await supabase.from('profiles')
    .update({ level, role: roleForLevel(level), home_id: homeId, staff_group: group })
    .eq('id', userId);
  if (error) redirect('/admin?error=' + encodeURIComponent('Could not change level: ' + (/staff_group/.test(error.message) ? 'run supabase/staff-groups.sql in Supabase first.' : error.message)));
  revalidatePath('/admin');
  redirect('/admin?ok=' + encodeURIComponent(group ? `Moved to ${groupName(group)}.` : `Moved to level ${level} · ${levelName(level)}.`) + '#people');
}

// Which level opens each portal division (view + add) and lets people edit everyone's records.
export async function setDivisionLevels(formData) {
  const { supabase } = await requireUser(['admin']);
  const rows = [];
  for (const [k, v] of formData.entries()) {
    const m = /^view_(.+)$/.exec(k);
    if (!m) continue;
    const view = Number(v), edit = Math.max(view, Number(formData.get('edit_' + m[1]) || view));
    if (view >= 1 && view <= 8) rows.push({ division: m[1], view_level: view, edit_level: Math.min(edit, 8), updated_at: new Date().toISOString() });
  }
  const { error } = await supabase.from('division_levels').upsert(rows);
  if (error) redirect('/admin?error=' + encodeURIComponent('Could not save division levels: ' + error.message + ' (run supabase/access-levels.sql first)'));
  revalidatePath('/admin');
  revalidatePath('/portal');
  redirect('/admin?ok=' + encodeURIComponent('Division access by level saved.') + '#divisions');
}

// Program Coordinators (level 2) and Program Managers (level 3) can see their own home plus up to one more
// (two homes in all). Ticking a house here gives access to it. The database enforces the same limit
// (supabase/home-scope-two-homes.sql).
export async function setPersonHomes(formData) {
  const { user } = await requireUser(['admin']);
  const userId = text(formData, 'user_id');
  if (!userId) redirect('/admin?error=' + encodeURIComponent('Could not find that person.'));
  const admin = createAdminClient();
  const { data: person } = await admin.from('profiles').select('id, level, home_id').eq('id', userId).maybeSingle();
  if (!person || ![2, 3].includes(Number(person.level))) {
    redirect('/admin?error=' + encodeURIComponent('Houses are chosen for Program Coordinators and Program Managers only.') + '#people');
  }
  const picked = [...new Set(formData.getAll('home').map(String).filter(Boolean))];
  const extra = picked.filter((h) => h !== person.home_id);
  if (extra.length + (person.home_id ? 1 : 0) > 2) {
    redirect('/admin?error=' + encodeURIComponent('Two homes at most: their own home and one more. Untick a house first.') + '#people');
  }
  const { error: delErr } = await admin.from('manager_homes').delete().eq('profile_id', userId);
  if (delErr) redirect('/admin?error=' + encodeURIComponent('Could not update houses: ' + delErr.message) + '#people');
  if (extra.length) {
    const { error } = await admin.from('manager_homes').insert(extra.map((home_id) => ({ profile_id: userId, home_id })));
    if (error) redirect('/admin?error=' + encodeURIComponent('Could not add that house: ' + error.message) + '#people');
  }
  revalidatePath('/admin');
  redirect('/admin?ok=' + encodeURIComponent('Houses saved.') + '#people');
}
