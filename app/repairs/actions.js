'use server';
// Repair requests (supabase/repairs.sql): report with a photo → an action item for the house PC; record the cost.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };

export async function reportRepair(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.rpc('report_repair', {
    p_home: text(fd, 'home_id'), p_title: text(fd, 'title'), p_details: text(fd, 'details'), p_urgency: text(fd, 'urgency'),
    p_location: text(fd, 'location'), p_photo: text(fd, 'photo_path'),
  });
  if (error) await fail(error.message);
  revalidatePath('/repairs');
  redirect('/repairs?sent=1');
}

export async function setRepairCost(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const cost = Number(text(fd, 'cost'));
  if (!Number.isFinite(cost) || cost < 0) await fail('Enter the cost (0 if it was free).');
  const { error } = await supabase.rpc('set_repair_cost', { p_id: text(fd, 'id'), p_cost: cost, p_vendor: text(fd, 'vendor') });
  if (error) await fail(error.message);
  revalidatePath('/repairs');
  redirect('/repairs');
}
