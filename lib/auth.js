// Who is logged in, and what is their role?
import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';
import { canHR, canPayroll } from './levels';
import { mfaRequired, MFA_DEADLINE } from './mfa';

export async function getCurrentUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };

  let { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, level, staff_group, home_id, active')
    .eq('id', user.id)
    .maybeSingle();

  // Before supabase/staff-groups.sql is run there is no `staff_group` column.
  if (profileError) {
    ({ data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, role, level, home_id, active')
      .eq('id', user.id)
      .maybeSingle());
  }
  // Before supabase/access-levels.sql is run there is no `level` column yet.
  if (profileError) {
    ({ data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, role, home_id, active')
      .eq('id', user.id)
      .maybeSingle());
  }

  // Two-step sign-in: someone with an authenticator app who has not entered its code yet this session is
  // treated as not signed in (pages send them to /mfa; downloads refuse) until they do.
  let mfa = { current: null, next: null };
  try {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    mfa = { current: data?.currentLevel ?? null, next: data?.nextLevel ?? null };
  } catch { /* keep going: no MFA information */ }
  if (mfa.next === 'aal2' && mfa.current !== 'aal2') return { supabase, user, profile: null, mfaPending: true, mfa };

  return { supabase, user, profile, mfa };
}

// Use at the top of a page: sends people to /login if not allowed.
export async function requireUser(allowedRoles) {
  const result = await getCurrentUser();
  if (!result.user) redirect('/login');
  if (result.mfaPending) redirect('/mfa');
  // Must use two-step sign-in and still haven't set it up after the deadline: set it up first.
  if (result.profile && mfaRequired(result.profile) && result.mfa?.next !== 'aal2' && new Date().toISOString().slice(0, 10) >= MFA_DEADLINE) redirect('/mfa/setup');
  if (!result.profile || !result.profile.active) redirect('/login?error=inactive');
  if (allowedRoles && !allowedRoles.includes(result.profile.role)) redirect('/');
  return result;
}

// HR pages: admins, managers and the HR group.
export async function requireHR() {
  const result = await requireUser(['admin', 'manager', 'staff']);
  if (!canHR(result.profile)) redirect('/');
  return result;
}
// Payroll pages: admins, managers and the Payroll group.
export async function requirePayroll() {
  const result = await requireUser(['admin', 'manager', 'staff']);
  if (!canPayroll(result.profile)) redirect('/');
  return result;
}
