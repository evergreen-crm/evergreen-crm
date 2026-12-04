// 🧭 Where do I go? Real situations, step by step, each step a link to the page (lib/howto.js).
// Opens on the person's own role; "All roles" shows everything. ?print=1 prints the whole guide for the binder.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { ROLES, guidesFor, roleOf } from '@/lib/howto';
import FindGuide from './FindGuide';
import PrintButton from '@/app/PrintButton';

export const metadata = { title: 'Where do I go? · Evergreen' };

export default async function WhereDoIGo({ searchParams }) {
  const sp = await searchParams;
  const { profile } = await requireUser(['admin', 'manager', 'staff']);
  const mine = roleOf(profile, levelOf(profile), groupOf(profile));
  const guides = guidesFor(profile.home_id);

  if (sp.print) {
    const role = ROLES.find((r) => r.key === sp.role);
    const list = role ? guides.filter((g) => g.roles.includes(role.key)) : guides;
    return (
      <main className="howto-print">
        <h1>🧭 Where do I go? {role ? `· ${role.label}` : '· All roles'}</h1>
        <p className="muted small no-print"><Link href="/help/find">← Back</Link> · <PrintButton /></p>
        <p className="small">Evergreen Community Care portal · {list.length} situations. Each step names the page: {`Home → tile → page`}.</p>
        {[...new Set(list.map((g) => g.group))].map((grp) => (
          <section key={grp}>
            <h2>{grp}</h2>
            {list.filter((g) => g.group === grp).map((g) => (
              <div key={g.id} style={{ breakInside: 'avoid', marginBottom: 12 }}>
                <h3 style={{ margin: '8px 0 4px' }}>{g.icon} {g.title} <span className="muted small">({g.roles.map((k) => ROLES.find((r) => r.key === k)?.short).join(', ')})</span></h3>
                <ol className="small" style={{ margin: 0 }}>{g.steps.map((s, i) => <li key={i}>{s.text}{s.where && <> — <strong>{s.where}</strong></>}</li>)}</ol>
                {g.tip && <p className="small muted" style={{ margin: '2px 0 0' }}>💡 {g.tip}</p>}
              </div>
            ))}
          </section>
        ))}
      </main>
    );
  }

  return (
    <main>
      <p className="small no-print"><Link href="/help">← Help</Link></p>
      <h1>🧭 Where do I go?</h1>
      <p className="muted">Pick what is happening. Each step opens the right page. Search, or switch roles to see what others do.</p>
      <FindGuide guides={guides} roles={ROLES} mine={mine} />
    </main>
  );
}
