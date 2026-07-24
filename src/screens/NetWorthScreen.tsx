import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceDot } from 'recharts';
import { useStore } from '@/store/useStore';
import { Card, Money, Delta } from '@/components/primitives';
import {
  currentBalances,
  netWorthAccounts,
  netWorthSeries,
  sortedSnapshots,
} from '@/lib/derive';
import { computeNetWorth, NET_WORTH_MILESTONES, DEFAULT_NET_WORTH_FILTERS, type NetWorthFilters } from '@/lib/finance';
import { formatMoney, formatMonthKeyShort } from '@/lib/format';
import { toPounds } from '@/lib/finance/money';

const FILTER_LABELS: { key: keyof NetWorthFilters; label: string }[] = [
  { key: 'includePension', label: 'Pension' },
  { key: 'includeProperty', label: 'Property' },
  { key: 'includeMortgage', label: 'Mortgage' },
  { key: 'includeCrypto', label: 'Crypto' },
  { key: 'liquidOnly', label: 'Liquid only' },
];

export default function NetWorthScreen() {
  const data = useStore((s) => s.data)!;
  const numbersMode = data.settings.displayMode === 'numbers';
  const [filters, setFilters] = useState<NetWorthFilters>(DEFAULT_NET_WORTH_FILTERS);

  const series = useMemo(() => netWorthSeries(data, filters), [data, filters]);
  const balances = useMemo(() => currentBalances(data), [data]);
  const current = useMemo(() => computeNetWorth(netWorthAccounts(data, balances), filters), [data, balances, filters]);

  const chartData = series.map((p) => ({ month: formatMonthKeyShort(p.month), value: toPounds(p.value), estimated: p.estimated }));
  const prev = series.length >= 2 ? series[series.length - 2].value : current.total;
  const yoy = series.length >= 13 ? series[series.length - 13].value : null;

  // Per-account contribution this month vs last (§5.6).
  const snaps = sortedSnapshots(data);
  const cur = snaps[snaps.length - 1];
  const prevSnap = snaps[snaps.length - 2];
  const contributions = data.accounts
    .filter((a) => !a.archived && a.includeInNetWorth)
    .map((a) => {
      const now = cur?.accountBalances.find((b) => b.accountId === a.id)?.balance ?? a.openingBalance;
      const before = prevSnap?.accountBalances.find((b) => b.accountId === a.id)?.balance ?? now;
      return { account: a, now, change: now - before };
    })
    .sort((x, y) => Math.abs(y.change) - Math.abs(x.change));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-lg font-semibold">Net worth</h1>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_LABELS.map((f) => (
            <button key={f.key} onClick={() => setFilters((prev) => ({ ...prev, [f.key]: !prev[f.key] }))}
              className="tag" style={filters[f.key] ? { background: 'var(--accent)', color: '#04120c', borderColor: 'var(--accent)' } : {}}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <Card>
        <div className="flex items-end justify-between">
          <div>
            <Money value={current.total} className="text-3xl" />
            <div className="mt-1 flex gap-4 text-sm">
              <span>MoM <Delta absolute={current.total - prev} pct={prev ? ((current.total - prev) / Math.abs(prev)) * 100 : 0} /></span>
              {yoy !== null && <span>YoY <Delta absolute={current.total - yoy} pct={yoy ? ((current.total - yoy) / Math.abs(yoy)) * 100 : 0} /></span>}
            </div>
          </div>
          <div className="text-right text-sm text-dim">
            <div>Assets <Money value={current.assets} className="text-sm text-income" /></div>
            <div>Liabilities <Money value={current.liabilities} className="text-sm text-essential" /></div>
          </div>
        </div>

        {!numbersMode && chartData.length >= 2 && (
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2fb67c" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#2fb67c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={44} />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100))} contentStyle={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' }} />
                <Area type="monotone" dataKey="value" stroke="#2fb67c" strokeWidth={2} fill="url(#nw)" />
                {NET_WORTH_MILESTONES.filter((m) => toPounds(m.value) <= Math.max(...chartData.map((d) => d.value)) && toPounds(m.value) >= Math.min(...chartData.map((d) => d.value))).map((m) => (
                  <ReferenceLine key={m.label} y={toPounds(m.value)} stroke="var(--border)" strokeDasharray="3 3" label={{ value: m.label, fontSize: 10, fill: 'var(--text-faint)', position: 'insideTopRight' }} />
                ))}
                {chartData.map((d, i) => d.estimated ? <ReferenceDot key={i} x={d.month} y={d.value} r={2} fill="#f5a524" /> : null)}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card title="Account contribution this month">
        <table className="w-full text-sm">
          <thead><tr className="text-faint text-xs text-left"><th className="pb-2">Account</th><th className="pb-2 text-right">Balance</th><th className="pb-2 text-right">Change</th></tr></thead>
          <tbody className="divide-border">
            {contributions.map(({ account, now, change }) => (
              <tr key={account.id}>
                <td className="py-1.5 flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: account.colour }} />{account.name}</td>
                <td className="py-1.5 text-right"><Money value={now} colour={account.isLiability} className="text-sm" /></td>
                <td className="py-1.5 text-right"><Money value={change} colour showSign className="text-sm" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Table equivalent for accessibility / numbers mode (§8) */}
      <Card title="Net worth history">
        <table className="w-full text-sm num">
          <thead><tr className="text-faint text-xs text-left"><th className="pb-2">Month</th><th className="pb-2 text-right">Net worth</th><th className="pb-2 text-right">Change</th></tr></thead>
          <tbody className="divide-border">
            {series.map((p, i) => (
              <tr key={p.month}>
                <td className="py-1.5">{formatMonthKeyShort(p.month)}{p.estimated && <span className="text-discretionary text-xs"> · est</span>}</td>
                <td className="py-1.5 text-right"><Money value={p.value} className="text-sm" /></td>
                <td className="py-1.5 text-right">{i > 0 ? <Money value={p.value - series[i - 1].value} colour showSign className="text-sm" /> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
