'use server';
// Driver records (supabase/vehicles.sql): HR and directors record each driver's licence, abstract and own-car insurance.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const date = (fd, k) => { const v = text(fd, k); return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };

export async function saveDriver(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const row = {
    profile_id: text(fd, 'profile_id'), licence_class: text(fd, 'licence_class'), licence_expiry: date(fd, 'licence_expiry'), abstract_date: date(fd, 'abstract_date'),
    may_drive_company: fd.get('may_drive_company') === 'on', may_use_own_car: fd.get('may_use_own_car') === 'on', own_insurance_expiry: date(fd, 'own_insurance_expiry'),
    notes: text(fd, 'notes'), verified_by: user.id, verified_at: new Date().toISOString(),
  };
  if (!row.profile_id) await fail('Choose the staff member.');
  if (!row.licence_expiry || !row.abstract_date) await fail('Enter the licence expiry date and the date on the driving abstract.');
  if (row.may_use_own_car && !row.own_insurance_expiry) await fail('For own-car use, enter when their business-use insurance runs out.');
  const { error } = await supabase.from('driver_clearances').upsert(row);
  if (error) await fail(/row-level|permission/i.test(error.message) ? 'Only HR and directors update driver records.' : 'Could not save: ' + error.message);
  revalidatePath('/drivers');
  redirect('/drivers?saved=1');
}
