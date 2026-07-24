# Personal Finance Command Centre

A local-first, offline-capable, single-user personal finance app for a UK
household. **You enter everything manually — that is the feature, not a
limitation.** No backend, no open banking, no accounts to sign into. All data
lives on your devices and is portable as a single JSON file you move into
OneDrive yourself.

It answers the questions that matter: *how much can I actually spend today?*,
*did my net worth really grow or did the market just move?*, *how much of my
house do I own?*, and *am I on track to be financially independent?*

---

## Contents

- [Quick start](#quick-start)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [The sync workflow (OneDrive)](#the-sync-workflow-onedrive)
- [Data safety & backups](#data-safety--backups)
- [Architecture](#architecture)
- [Every formula, in plain English](#every-formula-in-plain-english)
- [The UK constants](#the-uk-constants)
- [Testing](#testing)

---

## Quick start

Requires Node 20+.

```bash
npm install
npm run dev        # start the dev server (http://localhost:5173)
npm run test       # run the calculation-engine unit tests (Vitest)
npm run build      # type-check + build the static bundle into dist/
npm run preview    # preview the production build locally
```

The app ships with **seed data based on real figures** so it's useful the moment
it opens. Everything is editable, and Settings → Data → *Clear all data* wipes it.

---

## Deploying to GitHub Pages

A workflow at `.github/workflows/deploy.yml` builds and deploys on every push to
`main`:

1. In your repo, go to **Settings → Pages → Build and deployment → Source** and
   choose **GitHub Actions**.
2. Push to `main`. The workflow runs the tests, builds with
   `BASE_PATH=/<repo-name>/`, and publishes `dist/` to Pages.
3. Your app is live at `https://<username>.github.io/<repo-name>/`.

The Vite `base` is set from `BASE_PATH` so the same bundle works **at a subpath,
at the root, and fully offline**. Routing uses `HashRouter`, so deep links work
without any server-side rewrites.

---

## The sync workflow (OneDrive)

There is no server — you own the data file and move it into OneDrive yourself.
Two paths, chosen automatically by capability:

### Desktop (Edge / Chrome) — true auto-save
1. Settings → *Connect file*, and pick (or create) `finance.json` **inside your
   OneDrive-synced folder**. You do this **once**.
2. The `FileSystemFileHandle` is stored in IndexedDB. From then on, **every
   mutation auto-writes that file within 2 seconds, debounced.** The header shows
   the live save status.
3. On a later visit, if the browser drops write permission, click *reconnect* in
   the header — it re-requests access gracefully.

### iOS Safari — Export / Import
The File System Access API isn't available on iOS, so use the big **Export to
Files** and **Import from Files** buttons in Settings. Export saves a
timestamped JSON you drop into the OneDrive app via the share sheet; Import reads
one back.

### Conflict safety
Because you'll edit on two devices, every save stamps the file with
`lastModifiedISO`, an incrementing `revision`, and a per-device `deviceId`. On
import, if the incoming file is **older** or has a **lower revision** than your
local data, the app **blocks behind a loud confirmation** showing both
timestamps, both device IDs, and a per-entity record-count diff. You choose
*keep local*, *take incoming*, or *back up local first*. Newer data is never
silently overwritten.

---

## Data safety & backups

- **iOS eviction guard.** Safari evicts IndexedDB for non-installed sites after
  ~7 days of inactivity. The app is an installable PWA, calls
  `navigator.storage.persist()` on load, and shows a recurring banner nudging you
  to *Add to Home Screen* and export a backup if persistence isn't granted. The
  header always shows **“last exported N days ago”**, turning amber at 3 days and
  red at 7.
- **Auto-backups.** The last 10 snapshots are kept in IndexedDB with one-click
  restore (Settings → Data). *Download full backup* produces a timestamped JSON.
- **Optional encryption.** A Settings toggle encrypts the exported JSON with
  WebCrypto **AES-GCM** and a **PBKDF2**-derived key from your passphrase. Off by
  default. **If you lose the passphrase the data is gone permanently.**

---

## Architecture

**Stack:** Vite + React + TypeScript, Tailwind, Recharts, `date-fns`,
`decimal.js` for money, Zod for import validation, `idb` for IndexedDB, Zustand
for state.

```
src/
  lib/finance/     Pure, fully unit-tested calculation engine (no UI, no I/O)
  lib/db/          IndexedDB persistence
  lib/sync/        Export/import, conflict detection, encryption, File System Access
  lib/derive.ts    Wires the engine to stored data for the screens
  lib/insights.ts  Plain-English observations
  lib/seed/        Seed data
  store/           Zustand store: revision stamping, auto-save, undo, backups
  components/      Shared UI primitives (Money, Derived, charts, Modal…)
  screens/         The eleven screens
  types/           The data model
```

**Money is stored as integer pence everywhere** and only formatted to pounds at
the render layer. All arithmetic that can produce fractional pence goes through
`decimal.js`, so binary-float error never accumulates. Category totals are
allocated with a largest-remainder method so parts always sum exactly to the
parent.

**Transfers are first-class** and never count as spending or income — they only
move balances. This is the single most important rule in the app.

---

## Every formula, in plain English

All of this lives in `src/lib/finance/`, is pure and dependency-light, and has
Vitest coverage. Every derived number in the UI carries a small **ƒ** you can
tap to see the calculation.

### Take-home pay — the three pension schemes (`payslip.ts`)
Take-home = the pay that reaches you − income tax − employee NI − student loan −
any pension leaving your net pay. The schemes differ in what's taxed:
- **Net pay arrangement** — contribution comes out of gross *before* income tax
  (reduces taxable pay) but **not** NI.
- **Relief at source** — contribution comes from net pay; the provider reclaims
  20%, so 80% of the gross contribution actually leaves your pocket.
- **Salary sacrifice** — gross salary is contractually reduced, cutting **both**
  income tax and NI (the most efficient).

Validated against a real payslip: **£41,200 gross, 8% net-pay pension, no student
loan → £2,545.57 net/month** (unit-tested to the penny).

### Income tax & NI (`tax.ts`)
- **Personal allowance** £12,570, tapered £1 for every £2 of income above
  £100,000, gone at £125,140.
- Tax bands run on income above the allowance: 20% on the first £37,700, 40% up
  to £125,140, 45% above. The additional-rate threshold is fixed on *total*
  income, so as the allowance tapers the 40%/45% boundary shifts — which is what
  produces the well-known **60% effective marginal band** between £100k and
  £125,140. Scottish bands are supported.
- **Employee NI** 8% between £12,570 and £50,270, then 2%. **Employer NI** 15%
  above £5,000 (shown only as total employment cost).

### Investment growth attribution (`investmentGrowth.ts`)
For any account where you enter a balance (pension, S&S ISA, GIA, crypto):
```
market gain = closing balance − opening balance − contributions
```
The percentage return uses the **Modified Dietz** method so a mid-period
contribution doesn't distort it:
```
return% = gain ÷ (opening + Σ(contribution × time-weight)) × 100
```
The weight is 0.5 when the date is unknown (mid-period), otherwise the fraction
of the period remaining after the contribution date. Monthly returns are
annualised as `(1 + r)¹² − 1`, and we show rolling 3/6/12-month figures plus
cumulative *you-put-in* vs *market* side by side — a rising balance can still
hide a falling market.

### Compound projections (`projections.ts`)
```
FV = P(1 + r/n)^(n·t) + PMT · [((1 + r/n)^(n·t) − 1) ÷ (r/n)]
```
`r = 0` falls back to `P + PMT × periods`. Contributions can sit at the start
(annuity-due) or end (ordinary) of each period. We run **pessimistic / expected
/ optimistic** together, show **nominal and real** (`real = nominal ÷
(1+inflation)^years`), **step the rate down on a known expiry date** (so a
boosted saver reverting isn't assumed to last forever), and mark the **crossover
month** where cumulative growth overtakes what you've paid in.

### Savings interest, PSA & ISA (`savings.ts`)
- **Personal Savings Allowance** £1,000 basic / £500 higher / £0 additional;
  ISA/pension interest is tax-free and never counts toward it. Rates default to
  20/40/45 with a toggle for the announced 22/42/47 (verify the date on GOV.UK).
- **ISA allowance** £20,000/year (6 Apr–5 Apr), with a countdown and “unused
  allowance you’ll permanently lose”. LISA sub-limit £4,000 with the 25% bonus.

### Property equity — shared ownership (`property.ts`)
```
gross equity   = owned-share% × current valuation
net equity     = gross equity − mortgage balance
if sold today  = net equity − selling costs on your share
LTV            = mortgage ÷ gross equity      (your share, NOT full value)
```
Equity growth is split into **capital repaid** (amortisation) vs **market
appreciation** (revaluation). The **staircasing calculator** prices an
additional share plus fees, reduces the rent proportionally
(`new rent = old rent × new-unowned% ÷ old-unowned%`), and returns a break-even
in months, constrained by your lease model (new-model 1%/yr for 15 years or min
5%; pre-2021 min 10% with a RICS valuation).

### Mortgage (`mortgage.ts`)
Standard amortisation `M = P·r(1+r)^n ÷ ((1+r)^n − 1)`, a full interest/capital
schedule, overpayment impact (interest saved and months shaved), an annual
overpayment-allowance / ERC check, and the projected payment jump when a fix
reverts to SVR.

### Safe to spend (`safeToSpend.ts`)
The headline number — the truth your current-account balance hides when you put
everything on an Amex you clear on the 25th:
```
safe to spend =
    current-account cleared balances
  − credit-card statement clearing next
  − card spend since the statement
  − mandatory outgoings still due before payday
  − planned savings not yet moved
  − emergency buffer
```
With days-to-payday and £/day remaining. If it goes negative, it says so
bluntly.

### Net worth & the honest savings rate (`netWorth.ts`, `savingsRate.ts`)
`net worth = assets − liabilities`, with combinable filters (pension, property,
mortgage, crypto, liquid-only). The month’s change is **attributed** to money
saved, market growth, property appreciation and debt repaid — so if the balance
rose £400 but £520 was the market, you see that you actually saved nothing.
```
true savings rate = (net-worth change excluding market growth) ÷ net income × 100
```
shown against the flattering naive `transfers ÷ income`. Money that goes into
savings and more than half comes back within 45 days is flagged as a **round
trip** — not real saving.

### FIRE & the bridge period (`fire.ts`)
```
FIRE number = annual essential spend × (100 ÷ safe-withdrawal-rate)
Coast FIRE  = FIRE number ÷ (1 + real return)^years
```
Because a pension can’t be touched until 57+, targeting independence at 40 needs
a separate accessible pot to fund the **17-year bridge** — modelled explicitly as
its own target. Years-to-FI is projected from your *actual* monthly saving, not
an assumption, and a what-if sandbox recomputes it live.

### Sinking funds (`sinkingFund.ts`)
Set a total and a date; get the required monthly contribution, whether you’re
behind schedule, and a combined monthly commitment across all funds.

---

## The UK constants

Every legislated figure lives in `src/lib/finance/constants.ts` with a
`LAST_VERIFIED` date and a **review-each-April** note, and every one is
**overridable in Settings**. They are 2026/27 values sourced from HMRC/GOV.UK.
Dated future changes (Cash ISA drop and S&S→Cash restriction from Apr 2027, LISA
replacement from Apr 2028, salary-sacrifice NI cap from Apr 2029, pension access
age rising) are surfaced as dated alerts. **Always re-check against GOV.UK before
relying on a figure** — tax law changes.

---

## Testing

```bash
npm run test        # 97 unit tests across the calculation engine
npm run coverage    # coverage for src/lib/finance
```

The engine is tested first and independently of the UI — the numbers are meant
to be trustworthy without re-checking, including the payslip validation, the 60%
marginal band, Modified Dietz returns, amortisation summing to zero, shared-
ownership LTV against your share (not full value), and round-trip detection.

---

*Built for accuracy and control, not automation. Your data, your devices,
your file.*
