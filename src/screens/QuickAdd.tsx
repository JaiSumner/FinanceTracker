import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { useStore } from '@/store/useStore';
import { toPence } from '@/lib/finance/money';
import type { Bucket, Transaction, TransactionType } from '@/types';
import { Segmented } from '@/components/primitives';

const CATEGORIES: Record<Bucket, string[]> = {
  Mandatory: ['Housing', 'Utilities', 'Food & groceries', 'Transport', 'Subscriptions', 'Insurance', 'Council tax', 'Debt', 'Other committed'],
  Free: ['Eating out', 'Shopping', 'Entertainment', 'Holidays', 'Personal care', 'Gifts', 'Hobbies', 'Other'],
  Savings: ['Savings', 'Investment', 'Pension', 'Crypto'],
};
const INCOME_CATEGORIES = ['Salary', 'Benefits', 'Side income', 'Refund', 'Gift', 'Interest'];

export function QuickAdd({ onClose, prefillType }: { onClose: () => void; prefillType?: TransactionType }) {
  const { data, upsert } = useStore();
  const accounts = data!.accounts.filter((a) => !a.archived);
  const [type, setType] = useState<TransactionType>(prefillType ?? 'Spend');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [bucket, setBucket] = useState<Bucket>('Free');
  const [category, setCategory] = useState('Eating out');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? '');
  const [reimbursable, setReimbursable] = useState(false);
  const [reimbursedAmount, setReimbursedAmount] = useState('');

  const isTransfer = type === 'Transfer';
  const isIncome = type === 'Income' || type === 'Refund';

  function save() {
    const pence = toPence(amount || '0');
    if (pence === 0) return;
    const now = new Date().toISOString();
    const signed = isIncome ? Math.abs(pence) : isTransfer ? Math.abs(pence) : -Math.abs(pence);
    const t: Transaction = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      date,
      amount: signed,
      type,
      fromAccountId: isIncome ? null : fromAccountId,
      toAccountId: isIncome || isTransfer ? toAccountId : null,
      category: isIncome ? category : isTransfer ? 'Transfer' : category,
      subcategory: '',
      merchant,
      description,
      // Transfers are NEVER counted as spend or income (§3).
      bucket: isTransfer ? 'Savings' : bucket,
      isReimbursable: reimbursable,
      reimbursedAmount: reimbursable ? toPence(reimbursedAmount || '0') : 0,
      reimbursedDate: null,
      linkedTransactionId: null,
      tags: [],
      isRecurring: false,
      recurringTemplateId: null,
      notes: '',
    };
    void upsert('transactions', t);
    onClose();
  }

  const cats = isIncome ? INCOME_CATEGORIES : CATEGORIES[bucket];

  return (
    <Modal
      title="Add transaction"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>Save</button>
        </>
      }
    >
      <div className="space-y-3">
        <Segmented
          value={type}
          onChange={(v) => setType(v)}
          options={[
            { value: 'Spend', label: 'Spend' },
            { value: 'Income', label: 'Income' },
            { value: 'Transfer', label: 'Transfer' },
            { value: 'Refund', label: 'Refund' },
          ]}
        />
        {isTransfer && (
          <p className="text-xs text-savings">Transfers move money between your accounts and never count as spending or income.</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-dim">Amount (£)</span>
            <input className="field num mt-1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoFocus />
          </label>
          <label className="block">
            <span className="text-xs text-dim">Date</span>
            <input type="date" className="field mt-1" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        {isTransfer ? (
          <div className="grid grid-cols-2 gap-3">
            <AccountSelect label="From" value={fromAccountId} onChange={setFromAccountId} accounts={accounts} />
            <AccountSelect label="To" value={toAccountId} onChange={setToAccountId} accounts={accounts} />
          </div>
        ) : (
          <>
            <AccountSelect label={isIncome ? 'Into account' : 'From account'} value={isIncome ? toAccountId : fromAccountId} onChange={isIncome ? setToAccountId : setFromAccountId} accounts={accounts} />
            {!isIncome && (
              <div>
                <span className="text-xs text-dim">Bucket</span>
                <div className="mt-1">
                  <Segmented value={bucket} onChange={(v) => { setBucket(v); setCategory(CATEGORIES[v][0]); }} options={[
                    { value: 'Mandatory', label: 'Mandatory' },
                    { value: 'Savings', label: 'Savings' },
                    { value: 'Free', label: 'Free' },
                  ]} />
                </div>
              </div>
            )}
            <label className="block">
              <span className="text-xs text-dim">Category</span>
              <select className="field mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>
                {cats.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-dim">Merchant</span>
            <input className="field mt-1" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-xs text-dim">Note</span>
            <input className="field mt-1" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
        </div>

        {!isTransfer && !isIncome && (
          <div className="card card-elev2 p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={reimbursable} onChange={(e) => setReimbursable(e.target.checked)} />
              Expecting money back (reimbursement)
            </label>
            {reimbursable && (
              <label className="block">
                <span className="text-xs text-dim">Amount owed back (£)</span>
                <input className="field num mt-1" inputMode="decimal" value={reimbursedAmount} onChange={(e) => setReimbursedAmount(e.target.value)} placeholder="0.00" />
              </label>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function AccountSelect({ label, value, onChange, accounts }: { label: string; value: string; onChange: (v: string) => void; accounts: { id: string; name: string }[] }) {
  return (
    <label className="block">
      <span className="text-xs text-dim">{label}</span>
      <select className="field mt-1" value={value} onChange={(e) => onChange(e.target.value)}>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>
  );
}
