# Money Map

A living version of a paper budget diagram. **One screen shows money flowing
from your salary, through your bills, into your savings pots, leaving fun money
at the bottom.** You fill it in once a month on payday and it tells you whether
you're on track.

It's built around one idea other budgeting apps get wrong: **the difference
between _spending_ money and _moving_ it.** Transferring £1,000 into savings is
not spending £1,000. Here, moving and spending are never confused, and all your
balances live on one screen instead of six banking apps.

Local-first, offline, single-user. No backend, no open banking, no sign-in. All
data stays on your devices and is portable as a single JSON file you keep in
OneDrive.

---

## The four screens

1. **The Map** — a live, vertical flow diagram. Gross pay → pension + tax → net
   salary + PIP → total income → essentials → Master's fund → left over →
   savings → fun money, with net worth at the bottom. Every box is tappable to
   see the lines that make it up. The bottom three boxes show **plan vs actual**
   side by side, colour-coded. A **"What if I lose PIP?"** toggle recalculates
   the whole map in one tap.
2. **This Month** — the payday input. One scrollable form, pre-filled from last
   month, so entry takes under three minutes. Defaults to the month that just
   finished (you get paid on the 24th and enter last month). Fill any month in
   any order; gaps don't break anything.
3. **Accounts** — every account and pot on one screen, grouped, with balance,
   rate, rate-expiry countdown, and change since last month. Net worth at the
   top with **include pension / include property / liquid only** toggles and a
   line chart. Settings, the plan, and backup/sync live here too.
4. **Future** — simple projections. "If I keep saving £X/month, I'll have £Y
   in…" for 6 months to 10 years, in today's money and inflation-adjusted;
   three rate lines (3/7/10%, cash uses its own AER); a contributions-vs-growth
   chart; a per-pot projection that **steps each boosted rate down on its expiry
   date** rather than assuming it forever; and one what-if slider.

### Plan vs actual — the one bit of complexity kept
You set a plan (essentials / savings / fun money). Everywhere a plan number
appears, the **actual** sits next to it with the variance, green if under, red
if over — plus a rolling 3-month average so one bad month doesn't panic you but
a pattern is unmissable. When fun-money spending overshoots, the Map says so in
plain English: *"You planned £468 fun money. You've entered £1,340. That £872
came from somewhere — check your savings and Amex."*

---

## Quick start

Requires Node 20+.

```bash
npm install
npm run dev      # http://localhost:5173
npm run test     # the small calc module (net pay, projection, net worth, variance)
npm run build    # type-check + static bundle into dist/
npm run preview  # preview the production build
```

The app opens with seed data based on real figures — everything is editable, and
*Accounts → Settings & data → Reset to seed / Clear all data* wipes it.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds, tests, and deploys on every push to
`main`. Enable **Settings → Pages → Source → GitHub Actions** once. The bundle
is served from the repo subpath (`base` in `vite.config.ts`) and also works at
the root and fully offline.

## Sync (OneDrive)

- **Desktop Chrome/Edge:** *Accounts → Connect finance.json*, pick the file in
  your OneDrive folder once. Every change auto-writes it within 2 seconds — no
  save button.
- **iOS Safari:** use the **Export** / **Import** buttons and save into the
  OneDrive app via the share sheet.
- Every save is stamped with a `revision`, `lastModifiedISO`, and `deviceId`. A
  backwards import (older/lower revision) is **blocked behind a confirmation**
  showing both timestamps — newer data is never silently overwritten.
- The app calls `navigator.storage.persist()` and, if it's not an installed PWA,
  nudges you to add it to the Home Screen (iOS wipes uninstalled site data after
  ~7 days). The header shows **last-exported age**, amber at 3 days, red at 7.

## How it's built

Vite + React + TypeScript, Tailwind, Recharts, `decimal.js` (money is integer
pence — never raw floats), `idb` for IndexedDB, Zustand for state, Zod to
validate imports.

```
src/
  types.ts           Settings, Account, MonthEntry — the whole model
  lib/calc.ts        net pay, projection, net worth, plan-vs-actual variance (tested)
  lib/{db,sync}.ts   IndexedDB + JSON file sync / auto-save / conflict check
  lib/{derive,seed,dates,money,format}.ts
  screens/           MapScreen, ThisMonth, Accounts, Future
  components/ui.tsx  Money, VarianceChip, Toggle, Modal, Sparkline, Card
```

The net-pay calculation is validated by a unit test: **£41,200 gross with an 8%
net-pay pension yields £2,546/month net (±£5).**

## Scope

Anything not in the four screens above is intentionally left out and recorded in
[`FUTURE.md`](./FUTURE.md). Keeping it small is the point — it's the difference
between an app you use and one that dies in a month.
