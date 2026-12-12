'use server';
// Vehicles (supabase/vehicles.sql): fleet managers add and update vehicles; drivers record the pre-trip check.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { CHECK_ITEMS, VEHICLE_STATUS } from '@/lib/fleet';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const int = (fd, k) => { const v = text(fd, k); const n = v == null ? null : Math.round(Number(v)); return Number.isFinite(n) ? n : null; };
const date = (fd, k) => { const v = text(fd, k); return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };

export async function saveVehicle(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = text(fd, 'id');
  const row = {
    name: text(fd, 'name'), plate: text(fd, 'plate')?.toUpperCase() ?? null, make_model: text(fd, 'make_model'), year: int(fd, 'year'), seats: int(fd, 'seats'),
    home_id: text(fd, 'home_id'), insurance_expiry: date(fd, 'insurance_expiry'), service_due_date: date(fd, 'service_due_date'),
    service_due_km: int(fd, 'service_due_km'), last_service_date: date(fd, 'last_service_date'), notes: text(fd, 'notes'),
  };
  if (!row.name) await fail('Give the vehicle a name (e.g. "Cedar van").');
  const odo = int(fd, 'odometer');
  if (odo != null) row.odometer = odo;
  const status = text(fd, 'status');
  if (status && VEHICLE_STATUS.includes(status)) { row.status = status; row.status_note = text(fd, 'status_note'); }
  const { error } = id ? await supabase.from('vehicles').update(row).eq('id', id).select('id').single() : await supabase.from('vehicles').insert(row);
  if (error) await fail(/row-level|permission|0 rows|single/i.test(error.message) ? 'Only Program Managers, directors and finance manage vehicles.' : 'Could not save: ' + error.message);
  revalidatePath('/vehicles');
  redirect('/vehicles?saved=1');
}

export async function recordCheck(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const failed = CHECK_ITEMS.filter((c, i) => fd.get('item' + i) === 'problem');
  const { error } = await supabase.rpc('record_vehicle_check', {
    p_vehicle: text(fd, 'vehicle_id'), p_odometer: int(fd, 'odometer'), p_failed: failed, p_unsafe: fd.get('unsafe') === 'on', p_note: text(fd, 'note'),
  });
  if (error) await fail(error.message);
  revalidatePath('/vehicles');
  redirect('/vehicles?checked=' + (failed.length || fd.get('unsafe') === 'on' ? 'problem' : 'ok'));
}
