import { useMemo, useRef, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Card, Money, Pill, EmptyState, Segmented } from '@/components/primitives';
import { Modal } from '@/components/Modal';
import { QuickAdd } from './QuickAdd';
import { accountsById } from '@/lib/derive';
import { formatDate } from '@/lib/format';
import type { Bucket, Transaction, TransactionType } from '@/types';
import { toPence, toPounds } from '@/lib/finance/money';

const ROW_H = 60;
const WINDOW = 40;

export default function Transactions() {
  const data = useStore((s) => s.data)!;
  const { upsert, remove } = useStore();
  const byId = useMemo(() => accountsById(data), [data]);
  const [search, setSearch] = useState('');
  const [bucket, setBucket] = useState<Bucket | 'All'>('All');
  const [type, setType] = useState<TransactionType | 'All'>('All');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [adding, setAdding] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return data.transactions
      .filter((t) => (bucket === 'All' || t.bucket === bucket))
      .filter((t) => (type === 'All' || t.type === type))
      .filter((t) => !q || `${t.merchant} ${t.description} ${t.category} ${t.notes}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [data.transactions, search, bucket, type]);

  const totalSpend = filtered.filter((t) => t.type === 'Spend').reduce((a, t) => a + Math.abs(t.amount) - (t.isReimbursable ? t.reimbursedAmount : 0), 0);

  // Simple windowing for 10k+ rows (§2 performance).
  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 5);
  const visible = filtered.slice(start, start + WINDOW);
  const padTop = start * ROW_H;
  const padBottom = Math.max(0, (filtered.length - start - visible.length) * ROW_H);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-lg font-semibold">Transactions <span className="text-sm text-faint num">({filtered.length})</span></h1>
        <div className="flex gap-2">
          <button className="btn" onClick={() => exportCSV(filtered, byId)}>Export CSV</button>
          <CSVImport />
          <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Add</button>
        </div>
      </div>

      <Card>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <input className="field flex-1" placeholder="Search merchant, category, note…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Segmented value={bucket} onChange={setBucket} size="sm" options={[{ value: 'All', label: 'All' }, { value: 'Mandatory', label: 'Mandatory' }, { value: 'Savings', label: 'Savings' }, { value: 'Free', label: 'Free' }]} />
          <Segmented value={type} onChange={setType} size="sm" options={[{ value: 'All', label: 'Any' }, { value: 'Spend', label: 'Spend' }, { value: 'Income', label: 'Income' }, { value: 'Transfer', label: 'Transfer' }]} />
        </div>
        <div className="text-xs text-dim mt-2">Net spend shown (reimbursements deducted): <Money value={totalSpend} className="text-xs" /></div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState title="No transactions match" hint="Adjust filters or add one." />
      ) : (
        <div ref={scrollRef} onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)} className="card overflow-y-auto" style={{ maxHeight: '65vh' }}>
          <div style={{ paddingTop: padTop, paddingBottom: padBottom }}>
            {visible.map((t) => (
              <button key={t.id} onClick={() => setEditing(t)} className="w-full flex items-center gap-3 px-3 text-left border-b border-app" style={{ height: ROW_H }}>
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.type === 'Transfer' ? '#3b82f6' : t.amount >= 0 ? '#2fb67c' : bucketColour(t.bucket) }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{t.merchant || t.category || t.type}</span>
                    {t.type === 'Transfer' && <Pill tone="info">transfer</Pill>}
                    {t.isReimbursable && !t.reimbursedDate && <Pill tone="warn">owed {Math.round(toPounds(t.reimbursedAmount))}</Pill>}
                  </div>
                  <div className="text-xs text-faint truncate">{formatDate(t.date)} · {t.category}{t.description ? ` · ${t.description}` : ''}</div>
                </div>
                <Money value={t.amount} colour className="shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {adding && <QuickAdd onClose={() => setAdding(false)} />}
      {editing && <TxnEditor txn={editing} onClose={() => setEditing(null)} onSave={(t) => { void upsert('transactions', t); setEditing(null); }} onDelete={(id) => { void remove('transactions', id); setEditing(null); }} />}
    </div>
  );
}

function bucketColour(b: Bucket): string {
  return b === 'Mandatory' ? '#e5484d' : b === 'Savings' ? '#3b82f6' : '#f5a524';
}

function TxnEditor({ txn, onClose, onSave, onDelete }: { txn: Transaction; onClose: () => void; onSave: (t: Transaction) => void; onDelete: (id: string) => void }) {
  const [t, setT] = useState(txn);
  const set = <K extends keyof Transaction>(k: K, v: Transaction[K]) => setT((p) => ({ ...p, [k]: v }));
  return (
    <Modal title="Edit transaction" onClose={onClose} footer={<><button className="btn btn-danger mr-auto" onClick={() => onDelete(t.id)}>Delete</button><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onSave(t)}>Save</button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-xs text-dim">Amount (£)</span><input className="field num mt-1" defaultValue={(t.amount / 100).toString()} onChange={(e) => set('amount', toPence(e.target.value || '0'))} /></label>
          <label className="block"><span className="text-xs text-dim">Date</span><input type="date" className="field mt-1" value={t.date.slice(0, 10)} onChange={(e) => set('date', e.target.value)} /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-xs text-dim">Merchant</span><input className="field mt-1" value={t.merchant} onChange={(e) => set('merchant', e.target.value)} /></label>
          <label className="block"><span className="text-xs text-dim">Category</span><input className="field mt-1" value={t.category} onChange={(e) => set('category', e.target.value)} /></label>
        </div>
        <label className="block"><span className="text-xs text-dim">Note</span><input className="field mt-1" value={t.description} onChange={(e) => set('description', e.target.value)} /></label>
        {t.isReimbursable && (
          <div className="card card-elev2 p-3 space-y-2">
            <div className="text-xs text-dim">Reimbursement</div>
            <label className="flex items-center justify-between text-sm">Owed back (£)<input className="field num w-28" defaultValue={(t.reimbursedAmount / 100).toString()} onChange={(e) => set('reimbursedAmount', toPence(e.target.value || '0'))} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!t.reimbursedDate} onChange={(e) => set('reimbursedDate', e.target.checked ? new Date().toISOString() : null)} /> Received</label>
          </div>
        )}
      </div>
    </Modal>
  );
}

function exportCSV(txns: Transaction[], byId: Map<string, { name: string }>) {
  const header = ['date', 'amount', 'type', 'bucket', 'category', 'merchant', 'description', 'from', 'to', 'reimbursable', 'reimbursedAmount'];
  const rows = txns.map((t) => [
    t.date, (t.amount / 100).toFixed(2), t.type, t.bucket, t.category, t.merchant, t.description,
    t.fromAccountId ? byId.get(t.fromAccountId)?.name ?? '' : '', t.toAccountId ? byId.get(t.toAccountId)?.name ?? '' : '',
    t.isReimbursable ? 'yes' : '', (t.reimbursedAmount / 100).toFixed(2),
  ]);
  const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'transactions.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CSVImport() {
  const { data, upsert } = useStore();
  const [rows, setRows] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});

  function parse(text: string) {
    const lines = text.split(/\r?\n/).filter(Boolean).map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"')));
    setRows(lines);
    const header = lines[0].map((h) => h.toLowerCase());
    const auto: Record<string, number> = {};
    ['date', 'amount', 'category', 'merchant', 'description'].forEach((f) => {
      const i = header.findIndex((h) => h.includes(f));
      if (i >= 0) auto[f] = i;
    });
    setMapping(auto);
  }

  function doImport() {
    if (!rows) return;
    const dataRows = rows.slice(1);
    const seen = new Set(data!.transactions.map((t) => `${t.date}|${t.amount}|${t.merchant}`));
    for (const r of dataRows) {
      const amount = toPence(r[mapping.amount] ?? '0');
      const date = (r[mapping.date] ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
      const merchant = r[mapping.merchant] ?? '';
      const key = `${date}|${amount < 0 ? amount : -Math.abs(amount)}|${merchant}`;
      if (seen.has(key)) continue; // duplicate detection (§9)
      const now = new Date().toISOString();
      void upsert('transactions', {
        id: crypto.randomUUID(), createdAt: now, updatedAt: now, date,
        amount: amount < 0 ? amount : -Math.abs(amount), type: amount >= 0 ? 'Income' : 'Spend',
        fromAccountId: null, toAccountId: null, category: r[mapping.category] ?? 'Other', subcategory: '',
        merchant, description: r[mapping.description] ?? '', bucket: 'Free', isReimbursable: false,
        reimbursedAmount: 0, reimbursedDate: null, linkedTransactionId: null, tags: [], isRecurring: false,
        recurringTemplateId: null, notes: 'imported',
      });
    }
    setRows(null);
  }

  return (
    <>
      <label className="btn cursor-pointer">Import CSV
        <input type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then(parse); }} />
      </label>
      {rows && (
        <Modal title="Map CSV columns" onClose={() => setRows(null)} footer={<><button className="btn" onClick={() => setRows(null)}>Cancel</button><button className="btn btn-primary" onClick={doImport}>Import {rows.length - 1} rows</button></>}>
          <p className="text-sm text-dim mb-3">Match each field to a column. Duplicates (same date, amount, merchant) are skipped.</p>
          {['date', 'amount', 'category', 'merchant', 'description'].map((f) => (
            <label key={f} className="flex items-center justify-between gap-3 mb-2 text-sm"><span className="capitalize">{f}</span>
              <select className="field w-40" value={mapping[f] ?? -1} onChange={(e) => setMapping((m) => ({ ...m, [f]: Number(e.target.value) }))}>
                <option value={-1}>—</option>
                {rows[0].map((h, i) => <option key={i} value={i}>{h}</option>)}
              </select>
            </label>
          ))}
        </Modal>
      )}
    </>
  );
}
