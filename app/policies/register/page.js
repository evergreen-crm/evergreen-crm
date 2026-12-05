// Policy register (Opening Edition, Jan 2027): one page that shows how many policies Evergreen has, in which
// category, and who must read and sign each one (frontline, coordinators, managers, directors, HR, payroll).
// Built live from the Policy library, so it is always current. Leaders and office staff (role manager/admin).
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DOMAINS, domainOf } from '@/lib/policyDomains';
import { fmtDate } from '@/lib/options';
import ProgramBadge from '@/app/components/ProgramBadge';
import PrintButton from '@/app/PrintButton';

const COLS = [
  { key: 'frontline', label: 'Frontline (CYW / CSW)' },
  { key: 'pc', label: 'Program Coordinator' },
  { key: 'pm', label: 'Program Manager' },
  { key: 'dir', label: 'Directors / CEO', any: ['doo', 'ed', 'cso', 'ceo'] },
  { key: 'hr', label: 'HR' },
  { key: 'payroll', label: 'Payroll' },
];
const signs = (p, c) => p.require_signature && (!p.applies_roles?.length || (c.any ?? [c.key]).some((k) => p.applies_roles.includes(k)));
const isCharter = (code) => /^ECC-10-(1[1-9]|2\d)$/.test(code ?? '');
const previousOf = (note) => /renumbered from (ECC-[A-Z0-9-]+)/.exec(note ?? '')?.[1] ?? null;

export default async function PolicyRegister({ searchParams }) {
  const sp = await searchParams;
  const { supabase } = await requireUser(['admin', 'manager']);
  const { data } = await supabase.from('policies')
    .select('id, code, title, applies_to, applies_roles, require_signature, active, v:current_version_id(version_label, effective_date, change_note)')
    .eq('active', true);
  const all = (data ?? []).sort((a, b) => String(a.code ?? '~').localeCompare(String(b.code ?? '~')));
  const role = COLS.find((c) => c.key === sp.role) ?? null;
  const list = role ? all.filter((p) => signs(p, role)) : all;
  const toSign = all.filter((p) => p.require_signature).length;
  const byCat = DOMAINS.map((d) => ({ d, items: all.filter((p) => domainOf(p.code)?.key === d.key) }));
  const other = all.filter((p) => !domainOf(p.code));

  return (
    <main>
      <p className="small no-print"><Link href="/policies">← Policies</Link></p>
      <div className="div-banner" style={{ '--div': '#5a3d8a' }}>
        <span className="div-icon">📋</span>
        <div><h1>Policy register</h1><p>Every current Evergreen policy, its number and version, and who must read and sign it. This page is built from the Policy library, so it is always up to date.</p></div>
        <span className="no-print"><PrintButton label="Print" /></span>
      </div>

      <div className="stats">
        <div className="stat"><strong>{all.length}</strong><span>current documents</span></div>
        <div className="stat"><strong>{toSign}</strong><span>staff read and sign</span></div>
        <div className="stat"><strong>{all.filter((p) => isCharter(p.code)).length}</strong><span>role charters (signed with the offer letter)</span></div>
        <div className="stat"><strong>{all.length - toSign - all.filter((p) => isCharter(p.code) && !p.require_signature).length}</strong><span>for reference</span></div>
      </div>

      <h2>How many policies each role signs</h2>
      <table>
        <thead><tr><th>Role</th><th>Policies to read and sign</th><th></th></tr></thead>
        <tbody>
          {COLS.map((c) => (
            <tr key={c.key} className={role?.key === c.key ? 'on' : ''}>
              <td>{c.label}</td>
              <td><strong>{all.filter((p) => signs(p, c)).length}</strong> <span className="muted small">+ their own role charter</span></td>
              <td className="no-print"><Link href={role?.key === c.key ? '/policies/register' : `/policies/register?role=${c.key}`}>{role?.key === c.key ? 'Show all' : 'Show the list'}</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">A staff member signs only the policies for their program (MCFD, CLBC or both) and their job. Each policy must be signed within 14 days, with a Program Coordinator or Program Manager as witness.</p>

      <h2>Documents by category</h2>
      <table>
        <thead><tr><th>No.</th><th>Category</th><th>Documents</th></tr></thead>
        <tbody>
          {byCat.map(({ d, items }) => (
            <tr key={d.key}><td><strong>{d.prefix}</strong></td><td>{d.name}<div className="muted small">{d.covers}</div></td><td>{items.length}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>{role ? `What the ${role.label} signs (${list.length})` : `The full register (${list.length})`}</h2>
      {role && <p className="small no-print">Showing one role · <Link href="/policies/register">Show every document</Link></p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Number</th><th>Title</th><th>Program</th><th>Version</th>
              {COLS.map((c) => <th key={c.key} className="small" style={{ textAlign: 'center' }}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td className="small" style={{ whiteSpace: 'nowrap' }}><strong>{p.code ?? '—'}</strong>{previousOf(p.v?.change_note) && <div className="muted">was {previousOf(p.v?.change_note)}</div>}</td>
                <td><Link href={`/policies/${p.id}`}>{p.title}</Link>{!p.require_signature && <div className="muted small">{isCharter(p.code) ? 'Signed with the offer, appointment or promotion letter' : 'For reference'}</div>}</td>
                <td><ProgramBadge program={p.applies_to} /></td>
                <td className="small">{p.v ? `v${p.v.version_label}` : '—'}{p.v?.effective_date && <div className="muted">{fmtDate(p.v.effective_date)}</div>}</td>
                {COLS.map((c) => <td key={c.key} style={{ textAlign: 'center' }}>{signs(p, c) ? '✍️' : ''}</td>)}
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4 + COLS.length} className="muted">Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
      {other.length > 0 && <p className="small muted">{other.length} document(s) have no category number yet.</p>}
      <p className="small muted">✍️ = must read and sign in the portal. The full Master Policy Register (ECC-00-02) and the Library Guide (ECC-00-01) are in the library under category 00.</p>
    </main>
  );
}
