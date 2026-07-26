import { type ReactNode, useEffect } from 'react';
import { fmt, fmtPct } from '@/lib/format';
import type { Pence } from '@/types';
import type { Variance } from '@/lib/calc';

export function Money({ value, sign, whole, className = '', colour }: { value: Pence; sign?: boolean; whole?: boolean; className?: string; colour?: boolean }) {
  const c = colour ? (value > 0 ? 'text-income' : value < 0 ? 'text-essential' : '') : '';
  return <span className={`num ${c} ${className}`}>{fmt(value, { sign, whole })}</span>;
}

/** Plan vs actual: green under, red over. The whole point of the app. */
export function VarianceChip({ v }: { v: Variance }) {
  const over = v.over;
  const c = over ? 'text-essential' : 'text-income';
  return (
    <span className={`num text-xs ${c}`}>
      {fmt(v.diff, { sign: true })} ({fmtPct(v.pct, true)})
    </span>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button onClick={() => onChange(!on)} className="inline-flex items-center gap-2 text-sm" role="switch" aria-checked={on}>
      <span className="w-9 h-5 rounded-full p-0.5 transition" style={{ background: on ? 'var(--accent)' : 'var(--bg-elev2)', border: '1px solid var(--border)' }}>
        <span className="block w-4 h-4 rounded-full bg-white transition" style={{ transform: on ? 'translateX(16px)' : 'none' }} />
      </span>
      {label}
    </button>
  );
}

export function Card({ children, className = '', title, right }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <section className={`card p-4 ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between mb-3">
          {title && <h2 className="text-xs font-semibold text-dim uppercase tracking-wide">{title}</h2>}
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label className="block"><span className="text-xs text-dim">{label}</span><div className="mt-1">{children}</div></label>;
}

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center sm:p-4" style={{ background: 'rgba(3,7,15,0.6)' }} onClick={onClose}>
      <div className={`card w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto rounded-b-none sm:rounded-2xl animate-in safe-b`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="sticky top-0 flex items-center justify-between p-4 border-b border-app" style={{ background: 'var(--bg-elev)' }}>
          <h2 className="font-semibold">{title}</h2>
          <button className="text-faint text-2xl leading-none" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="p-4">{children}</div>
        {footer && <footer className="sticky bottom-0 p-4 border-t border-app flex gap-2 justify-end safe-b" style={{ background: 'var(--bg-elev)' }}>{footer}</footer>}
      </div>
    </div>
  );
}

export function Sparkline({ values, colour = '#3b82f6', width = 90, height = 26 }: { values: number[]; colour?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - ((v - min) / range) * (height - 4) - 2).toFixed(1)}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  return <svg width={width} height={height} aria-hidden><polyline points={pts} fill="none" stroke={up ? colour : '#e5484d'} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
