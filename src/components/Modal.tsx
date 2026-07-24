import { type ReactNode, useEffect } from 'react';

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(3,7,15,0.6)' }} onClick={onClose}>
      <div
        className={`card w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto rounded-b-none sm:rounded-2xl animate-in safe-area-bottom`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <header className="sticky top-0 flex items-center justify-between p-4 border-b border-app" style={{ background: 'var(--bg-elev)' }}>
          <h2 className="font-semibold">{title}</h2>
          <button className="text-faint text-2xl leading-none" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="p-4">{children}</div>
        {footer && <footer className="sticky bottom-0 p-4 border-t border-app flex gap-2 justify-end" style={{ background: 'var(--bg-elev)' }}>{footer}</footer>}
      </div>
    </div>
  );
}
