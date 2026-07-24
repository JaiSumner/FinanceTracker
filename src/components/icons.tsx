import type { SVGProps } from 'react';

/** Minimal line icons (§8: no emoji as iconography). 24x24, currentColor. */
const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export const Icon = {
  dashboard: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></svg>),
  calendar: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /></svg>),
  ledger: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M4 4h16v16H4z" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>),
  wallet: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M3 7h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /><path d="M3 7l2-3h11l1 3M16 13h2" /></svg>),
  chart: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M4 20V4M4 20h16" /><path d="M8 16l3-4 3 2 4-6" /></svg>),
  trend: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M21 7v5h-5" /></svg>),
  home: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></svg>),
  pension: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>),
  bell: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>),
  bulb: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 1 4 10c-1 1-1 2-1 3H9c0-1 0-2-1-3a6 6 0 0 1 4-10z" /></svg>),
  gear: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>),
  plus: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>),
  undo: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10H9" /></svg>),
  sun: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></svg>),
  moon: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M21 12.8A8 8 0 1 1 11.2 3a6 6 0 0 0 9.8 9.8z" /></svg>),
  download: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M12 3v12M7 10l5 5 5-5" /><path d="M4 21h16" /></svg>),
  upload: (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M12 21V9M7 14l5-5 5 5" /><path d="M4 3h16" /></svg>),
};
