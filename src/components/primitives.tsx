import { type ReactNode, useState } from 'react';
import { formatMoney, formatPct, type MoneyFormatOptions } from '@/lib/format';
import type { Pence } from '@/lib/finance/money';

/** A monetary value, coloured by sign, in tabular monospace. */
export function Money({
  value,
  className = '',
  colour = false,
  ...opts
}: { value: Pence; className?: string; colour?: boolean } & MoneyFormatOptions) {
  const cls = colour ? (value > 0 ? 'text-income' : value < 0 ? 'text-essential' : '') : '';
  return <span className={`num ${cls} ${className}`}>{formatMoney(value, opts)}</span>;
}

/** A percentage, coloured by sign. */
export function Pct({ value, showSign = true, decimals = 1, colour = true }: { value: number; showSign?: boolean; decimals?: number; colour?: boolean }) {
  const cls = colour ? (value > 0 ? 'text-income' : value < 0 ? 'text-essential' : 'text-dim') : '';
  return <span className={`num ${cls}`}>{formatPct(value, { showSign, decimals })}</span>;
}

/**
 * Wraps a DERIVED figure (§5.0). Shows a subtle ƒ indicator; tap/hover reveals
 * a plain-English explanation of the calculation so any number is auditable.
 */
export function Derived({ children, explain }: { children: ReactNode; explain: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center gap-1">
      {children}
      <button
        type="button"
        aria-label={`How this is calculated: ${explain}`}
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="text-faint text-[0.65rem] leading-none align-super"
        style={{ cursor: 'help' }}
      >
        ƒ
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute z-30 bottom-full left-0 mb-1 w-64 p-2 text-xs rounded-lg card card-elev2 text-dim shadow-lg"
        >
          {explain}
        </span>
      )}
    </span>
  );
}

export function Card({ children, className = '', title, right }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <section className={`card p-4 ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between mb-3">
          {title && <h2 className="text-sm font-semibold text-dim uppercase tracking-wide">{title}</h2>}
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Delta({ absolute, pct }: { absolute: Pence; pct?: number }) {
  const positive = absolute > 0;
  const neutral = absolute === 0;
  const cls = neutral ? 'text-dim' : positive ? 'text-income' : 'text-essential';
  return (
    <span className={`num text-sm ${cls}`}>
      {formatMoney(absolute, { showSign: true })}
      {pct !== undefined && ` (${formatPct(pct, { showSign: true })})`}
    </span>
  );
}

export function Progress({ pct, colour = '#2fb67c', className = '' }: { pct: number; colour?: string; className?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className={`h-2 rounded-full overflow-hidden ${className}`} style={{ background: 'var(--bg-elev2)' }}>
      <div className="h-full rounded-full" style={{ width: `${clamped}%`, background: colour, transition: 'width 300ms ease' }} />
    </div>
  );
}

/** Tiny inline sparkline from a numeric series. */
export function Sparkline({ values, colour = '#3b82f6', width = 96, height = 28 }: { values: number[]; colour?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = values[values.length - 1];
  const first = values[0];
  const trendUp = last >= first;
  return (
    <svg width={width} height={height} aria-hidden>
      <polyline points={pts} fill="none" stroke={trendUp ? colour : '#e5484d'} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex rounded-lg p-0.5" style={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)' }}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md ${size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'} transition`}
          style={value === o.value ? { background: 'var(--accent)', color: '#04120c', fontWeight: 600 } : { color: 'var(--text-dim)' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Pill({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'good' | 'bad' | 'warn' | 'info' }) {
  const map: Record<string, string> = {
    default: 'text-dim',
    good: 'text-income',
    bad: 'text-essential',
    warn: 'text-discretionary',
    info: 'text-savings',
  };
  return <span className={`tag ${map[tone]}`} style={{ borderColor: 'currentColor' }}>{children}</span>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="text-center py-10 text-dim">
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-faint mt-1">{hint}</p>}
    </div>
  );
}

export function StatTile({ label, children, sub, accent }: { label: string; children: ReactNode; sub?: ReactNode; accent?: string }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-dim uppercase tracking-wide">{label}</div>
      <div className="num text-xl mt-1" style={accent ? { color: accent } : undefined}>{children}</div>
      {sub && <div className="text-xs text-faint mt-0.5">{sub}</div>}
    </div>
  );
}
