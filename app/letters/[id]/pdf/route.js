// The letter as a PDF. A sent letter returns the PDF that was sent; a draft is made fresh from the current text.
// The database decides who may read the letter (the staff member, HR, Program Manager and up).
import { requireUser } from '@/lib/auth';
import { buildLetterPdf } from '@/lib/letters';

export async function GET(_req, { params }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const { data: l } = await supabase.from('staff_letters').select('*').eq('id', id).maybeSingle();
  if (!l || l.status === 'Requested') return new Response('Not found', { status: 404 });
  let bytes = null;
  if (l.file_path) {
    const { data: blob } = await supabase.storage.from('sign-docs').download(l.file_path);
    if (blob) bytes = new Uint8Array(await blob.arrayBuffer());
  }
  if (!bytes) {
    const { data: issuer } = l.created_by ? await supabase.from('profiles').select('full_name, role, level, staff_group').eq('id', l.created_by).maybeSingle() : { data: null };
    bytes = (await buildLetterPdf(supabase, l, issuer ?? profile)).bytes;
  }
  const name = `${l.title.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_').slice(0, 80)}.pdf`;
  return new Response(bytes, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${name}"`, 'Cache-Control': 'private, no-store' } });
}
