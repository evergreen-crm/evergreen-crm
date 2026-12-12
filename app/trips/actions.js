'use server';
// Trips and mileage (supabase/vehicles.sql): log a trip, approve / reject mileage, finance marks it paid and sets the rate.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const num = (fd, k) => { const v = text(fd, k); const n = v == null ? null : Number(v); return Number.isFinite(n) ? n : null; };

export async function logTrip(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const vehicle = text(fd, 'vehicle_id');
  const own = !vehicle || vehicle === 'own';
  const { error } = await supabase.rpc('log_trip', {
    p_vehicle: own ? null : vehicle, p_home: text(fd, 'home_id'), p_date: text(fd, 'trip_date'),
    p_start: own ? null : num(fd, 'start_km'), p_end: own ? null : num(fd, 'end_km'), p_km: own ? num(fd, 'km') : null,
    p_purpose: text(fd, 'purpose'),
  });
  if (error) await fail(error.message);
  revalidatePath('/trips');
  redirect('/trips?logged=' + (own ? 'claim' : 'trip'));
}

export async function decideTrip(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.rpc('decide_trip', { p_id: text(fd, 'id'), p_decision: text(fd, 'decision'), p_note: text(fd, 'note') });
  if (error) await fail(error.message);
  revalidatePath('/trips');
  redirect('/trips');
}

export async function markPaid(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { data, error } = await supabase.rpc('mark_mileage_paid', { p_to: text(fd, 'to') });
  if (error) await fail(error.message);
  revalidatePath('/trips');
  redirect('/trips?paid=' + (data ?? 0));
}

export async function setRates(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const first = num(fd, 'rate_first'), after = num(fd, 'rate_after'), tier = num(fd, 'tier_km');
  if (first == null || after == null || tier == null || first < 0 || after < 0 || tier < 0) await fail('Enter both rates (in cents) and the km limit.');
  const { error } = await supabase.from('fleet_settings').update({ rate_first: first / 100, rate_after: after / 100, tier_km: Math.round(tier), updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', 1).select('id').single();
  if (error) await fail('Only finance changes the mileage rate.');
  revalidatePath('/trips');
  redirect('/trips?rates=1');
}
