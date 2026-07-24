/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep ink navy base — not pure black (see §8 design direction).
        ink: {
          950: '#070b14',
          900: '#0b1220',
          850: '#0f1729',
          800: '#141d33',
          700: '#1c2942',
          600: '#273756',
          500: '#3a4d6f',
        },
        // Semantic colours. Once assigned, a category keeps its colour everywhere.
        income: { DEFAULT: '#2fb67c', soft: '#1f7a54', bg: 'rgba(47,182,124,0.12)' },
        essential: { DEFAULT: '#e5484d', soft: '#a3363a', bg: 'rgba(229,72,77,0.12)' },
        savings: { DEFAULT: '#3b82f6', soft: '#2b5fb3', bg: 'rgba(59,130,246,0.12)' },
        pension: { DEFAULT: '#8b5cf6', soft: '#6a41bd', bg: 'rgba(139,92,246,0.12)' },
        discretionary: { DEFAULT: '#f5a524', soft: '#b97c1a', bg: 'rgba(245,165,36,0.12)' },
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      fontFeatureSettings: {
        tnum: '"tnum" 1, "cv01" 1',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
    },
  },
  plugins: [],
};
