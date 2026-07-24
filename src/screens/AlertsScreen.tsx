import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Card, Money, EmptyState } from '@/components/primitives';
import { Modal } from '@/components/Modal';
import { buildAlerts, safeToSpendModel, transactionsInMonth } from '@/lib/derive';
import { formatDate } from '@/lib/format';
import { monthKey } from '@/lib/finance';
import type { CustomReminder } from '@/types';

export default function AlertsScreen() {
  const data = useStore((s) => s.data)!;
  const { upsert, remove } = useStore();
  const today = new Date();
  const alerts = useMemo(() => buildAlerts(data, today), [data]);
  const sts = useMemo(() => safeToSpendModel(data, today), [data]);
  const [addReminder, setAddReminder] = useState(false);

  // Simple cash-flow forecast to the next payday from recurring monthly bills.
  const thisMonth = monthKey(today);
  const spentThisMonth = transactionsInMonth(data, thisMonth).filter((t) => t.type === 'Spend').reduce((a, t) => a + Math.abs(t.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Alerts &amp; calendar</h1>
        <button className="btn btn-primary" onClick={() => setAddReminder(true)}>+ Reminder</button>
      </div>

      <Card title="Cash-flow to payday">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="text-xs text-dim">Safe to spend</div><Money value={sts.safeToSpend} colour className="text-xl" /></div>
          <div><div className="text-xs text-dim">Days to payday</div><div className="num text-xl">{sts.daysUntilPayday}</div></div>
          <div><div className="text-xs text-dim">Spent this month</div><Money value={spentThisMonth} className="text-xl" /></div>
        </div>
        {sts.isNegative && <p className="text-sm text-essential mt-3">You are projected to dip below zero before payday. Ease off discretionary spend.</p>}
      </Card>

      {alerts.length === 0 ? (
        <EmptyState title="Nothing needs attention" hint="Rate expiries, ISA deadlines and due dates will show here." />
      ) : (
        <Card title="Upcoming">
          <ul className="space-y-3">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-start gap-3">
                <SeverityBadge severity={a.severity} />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{a.title}</span>
                    <span className="num text-xs text-faint">{a.date ? formatDate(a.date) : ''}{a.daysUntil !== null && ` · ${a.daysUntil}d`}</span>
                  </div>
                  <p className="text-sm text-dim">{a.detail}</p>
                </div>
                {a.id.startsWith('rem-') && (
                  <button className="text-faint" onClick={() => void remove('reminders', a.id.replace('rem-', ''))}>×</button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {addReminder && (
        <ReminderModal onClose={() => setAddReminder(false)} onSave={(r) => { void upsert('reminders', r); setAddReminder(false); }} />
      )}
    </div>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, [string, string]> = {
    critical: ['#e5484d', 'Now'],
    warning: ['#f5a524', 'Soon'],
    opportunity: ['#2fb67c', 'Opportunity'],
    info: ['#3b82f6', 'Info'],
  };
  const [c, label] = map[severity] ?? map.info;
  return <span className="tag shrink-0" style={{ color: c, borderColor: c }}>{label}</span>;
}

function ReminderModal({ onClose, onSave }: { onClose: () => void; onSave: (r: CustomReminder) => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [detail, setDetail] = useState('');
  return (
    <Modal title="Custom reminder" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => { const now = new Date().toISOString(); onSave({ id: crypto.randomUUID(), createdAt: now, updatedAt: now, title, date, detail, recurring: false }); }}>Save</button></>}>
      <div className="space-y-3">
        <label className="block"><span className="text-xs text-dim">Title</span><input className="field mt-1" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="block"><span className="text-xs text-dim">Date</span><input type="date" className="field mt-1" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="block"><span className="text-xs text-dim">Detail</span><input className="field mt-1" value={detail} onChange={(e) => setDetail(e.target.value)} /></label>
      </div>
    </Modal>
  );
}
