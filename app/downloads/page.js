// ⬇ Excel downloads: pick the dates (and a house), download an Excel file. Each file has only what you can see.
import { requireUser } from '@/lib/auth';
import { todayISO, addDaysISO } from '@/lib/options';
import { KINDS } from '@/lib/excelDownloads';

export const metadata = { title: 'Excel downloads · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function Downloads() {
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const { data: homes } = await supabase.from('homes').select('id, name').order('name');
  const mine = Object.entries(KINDS).filter(([, k]) => k.who(profile));
  return (
    <main>
      <h1>⬇ Excel downloads</h1>
      <p className="muted">Choose the dates and, if you like, one house. The file opens in Excel with a filter on every column. It holds only what you can already see in the CRM. Keep downloaded files private — they contain youth and staff information — and delete them when you’re done.</p>
      {mine.length === 0 ? <p className="card muted">No downloads for your role.</p> : mine.map(([key, k]) => (
        <section key={key} className="card">
          <h2 style={{ marginTop: 0 }}>{k.icon} {k.label}</h2>
          <p className="small muted" style={{ marginTop: 0 }}>{k.blurb}</p>
          <form method="get" action={`/downloads/${key}`} className="row small" style={{ gap: 8, alignItems: 'flex-end' }}>
            <label>From<input type="date" name="from" defaultValue={`${today.slice(0, 7)}-01`} max={today} required /></label>
            <label>To<input type="date" name="to" defaultValue={today} max={addDaysISO(today, 0)} required /></label>
            <label>House<select name="house" defaultValue=""><option value="">All houses I can see</option>{(homes ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
            <button className="small">⬇ Download Excel</button>
            <button className="small secondary" name="preview" value="1">👁 Preview</button>
          </form>
        </section>
      ))}
    </main>
  );
}
