'use server';
// One-time import of Evergreen's policy manuals (PDFs bundled in /policy-import) into the Policy library.
import fs from 'fs/promises';
import path from 'path';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

const DIR = path.join(process.cwd(), 'policy-import');

export async function loadManifest() {
  await requireUser(['admin']);
  return JSON.parse(await fs.readFile(path.join(DIR, 'manifest.json'), 'utf8'));
}

export async function importOne(index) {
  const { supabase, user } = await requireUser(['admin']);
  const list = JSON.parse(await fs.readFile(path.join(DIR, 'manifest.json'), 'utf8'));
  const m = list[index];
  if (!m) return { error: 'Not found' };

  // Find the policy by document code (or title when there is no code)
  let q = supabase.from('policies').select('id, current_version_id, current:current_version_id(version_label)');
  q = m.code ? q.eq('code', m.code) : q.eq('title', m.title);
  const { data: existing } = await q.maybeSingle();
  let policyId = existing?.id;
  if (policyId) {
    const { data: v } = await supabase.from('policy_versions').select('id').eq('policy_id', policyId).eq('version_label', m.version).maybeSingle();
    if (v) return { skipped: true, message: `${m.title} v${m.version} is already in the library` };
  }

  const bytes = await fs.readFile(path.join(DIR, m.file));
  const storagePath = `import/${m.file}`;
  const { error: upErr } = await supabase.storage.from('policies').upload(storagePath, bytes, { contentType: 'application/pdf' });
  if (upErr && !/exists|duplicate/i.test(upErr.message)) return { error: `Upload failed: ${upErr.message}` };

  if (!policyId) {
    const { data: pol, error } = await supabase.from('policies').insert({
      title: m.title, code: m.code || null, category: m.category, description: m.description,
      applies_to: m.applies_to, require_signature: m.require_signature, created_by: user.id,
    }).select('id').single();
    if (error) return { error: error.message };
    policyId = pol.id;
  }
  const { data: ver, error: vErr } = await supabase.from('policy_versions').insert({
    policy_id: policyId, version_label: m.version, file_path: storagePath, file_name: m.file, file_type: 'application/pdf',
    change_note: m.description, effective_date: m.effective, published_by: user.id,
  }).select('id').single();
  if (vErr) return { error: vErr.message };

  // The higher version number becomes current (so v3.0 then v4.0 leaves v4.0 current, v3.0 in history).
  const cur = existing?.current?.version_label;
  const newer = !cur || Number(m.version) >= Number(cur);
  if (newer) await supabase.from('policies').update({ current_version_id: ver.id }).eq('id', policyId);
  revalidatePath('/policies');
  return { ok: true, message: `${m.title} v${m.version}${newer ? '' : ' (kept in history)'}` };
}

// Swap each imported manual for its compressed copy (same version, smaller file). Safe to run again.
export async function compressOne(index) {
  const { supabase } = await requireUser(['admin']);
  const list = JSON.parse(await fs.readFile(path.join(DIR, 'manifest.json'), 'utf8'));
  const m = list[index];
  if (!m) return { error: 'Not found' };
  let q = supabase.from('policies').select('id');
  q = m.code ? q.eq('code', m.code) : q.eq('title', m.title);
  const { data: pol } = await q.maybeSingle();
  if (!pol) return { error: 'Not imported yet' };
  const { data: v } = await supabase.from('policy_versions').select('id, file_path')
    .eq('policy_id', pol.id).eq('version_label', m.version).maybeSingle();
  if (!v) return { error: `Version ${m.version} not found` };
  const newPath = `import/c/${m.file}`;
  if (v.file_path === newPath) return { skipped: true, message: 'already compressed' };
  const bytes = await fs.readFile(path.join(DIR, m.file));
  const { error: upErr } = await supabase.storage.from('policies').upload(newPath, bytes, { contentType: 'application/pdf' });
  if (upErr && !/exists|duplicate/i.test(upErr.message)) return { error: `Upload failed: ${upErr.message}` };
  const { error } = await supabase.from('policy_versions').update({ file_path: newPath, file_name: m.file }).eq('id', v.id);
  if (error) return { error: error.message };
  if (v.file_path && v.file_path !== newPath) await supabase.storage.from('policies').remove([v.file_path]);
  revalidatePath('/policies');
  return { ok: true, message: `compressed to ${Math.round(bytes.length / 1024)} KB` };
}

// Folder upload: after a new version is published, set the program (MCFD / CLBC / Both) and title to match the file.
export async function updatePolicyMeta({ policy_id, title, applies_to }) {
  const { supabase } = await requireUser(['admin']);
  if (!['MCFD', 'CLBC', 'Both'].includes(applies_to)) return { error: 'Unknown program' };
  const t = typeof title === 'string' && title.trim() ? title.trim() : null;
  const patch = { applies_to };
  if (t) patch.title = t;
  const { error } = await supabase.from('policies').update(patch).eq('id', policy_id);
  if (error) return { error: error.message };
  revalidatePath('/policies');
  return { ok: true };
}

// Opening Edition (January 2027): put the 67 v1.0 PDFs into storage at opening/<file>. The policy records
// (new numbers, versions, archive of retired documents) are set by supabase/policy-opening-edition.sql.
const OPEN_DIR = path.join(DIR, 'opening');
export async function loadOpening() {
  await requireUser(['admin']);
  return JSON.parse(await fs.readFile(path.join(OPEN_DIR, 'manifest.json'), 'utf8'));
}
export async function uploadOpening(index) {
  const { supabase } = await requireUser(['admin']);
  const list = JSON.parse(await fs.readFile(path.join(OPEN_DIR, 'manifest.json'), 'utf8'));
  const m = list[index];
  if (!m) return { error: 'Not found' };
  const bytes = await fs.readFile(path.join(OPEN_DIR, m.file));
  const { error } = await supabase.storage.from('policies').upload(`opening/${m.file}`, bytes, { contentType: 'application/pdf', upsert: true });
  if (error) return { error: `Upload failed: ${error.message}` };
  return { ok: true, message: `uploaded (${Math.round(bytes.length / 1024)} KB)` };
}
