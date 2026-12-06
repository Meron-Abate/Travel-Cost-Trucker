# Travel Ledger

A local-first, offline-capable travel currency converter and expense tracker (Vue 3 + TypeScript + Tailwind CSS + IndexedDB, installable as a PWA).

```bash
npm install
npm run dev        # development server
npm test           # calculation unit tests (Vitest)
npm run build      # type-check + production build with service worker
npm run preview    # serve the production build (needed to test offline/PWA)
```

## How it behaves

- **First visit** opens trip creation. After that, opening or refreshing the app goes straight to the dashboard of the selected trip. State is loaded from IndexedDB *before* routing, so the setup screen never flashes.
- **Trips**: each trip has its own budget, budget currency, and expenses. One trip is selected at a time (top-bar switcher). Status is either derived from the dates (`auto`) or set manually.
- **Rates**: two independent sources.
  - *Online*: [ExchangeRate-API](https://www.exchangerate-api.com) open endpoint (keyless, daily). The latest successful download is saved in IndexedDB. It is labelled **Live** if downloaded in this session, **Cached** if loaded from storage, and **Outdated** if older than 24 hours. The app refreshes it silently on start-up when it is older than 6 hours and you are online.
  - *Custom*: rates you enter per currency pair. A direct pair takes priority, and the reverse pair is used as `1/rate`. These are stored separately, so an online refresh can never overwrite them.
- **Expenses are immutable financial records.** Each one stores the original amount and currency, the rate applied, the rate source, the rate's timestamp, and the converted amount. Totals always sum those stored converted amounts, so changing or refreshing rates never alters history. Editing an expense keeps its saved rate unless you explicitly choose "Use current rate". The trip currency is locked once expenses exist.
- **Converter → expense**: "Add as expense" opens the expense form pre-filled with the amount, currency, and chosen rate source.
- **Sample data** (Settings → Sample data) is flagged `isSample`, carries a **Sample** badge everywhere, and can be removed in one click.

## Architecture

```
src/
  types/          data model (Trip, Expense, CustomRate, OnlineRateSnapshot, Settings)
  constants/      currencies, categories, payment methods, navigation
  services/       pure business logic, no Vue:
    money.ts        rounding, parsing, formatting
    conversion.ts   cross rates, custom-rate lookup, rate resolution
    expenses.ts     validation + building the immutable record
    reports.ts      totals, category/day/currency breakdowns, budget summary
    rateProvider.ts online rate API client
    csv.ts          CSV export
    sampleData.ts   preview data
  db/             IndexedDB schema (idb) + repositories
  stores/         Pinia stores: settings, trips, expenses, rates, ui
  composables/    online status, current trip, element width
  components/     ui/, layout/, trips/, expenses/, converter/, charts/, dashboard/, settings/
  views/          Dashboard, Converter, Expenses, Reports, Settings, TripSetup
  sync/           SyncAdapter contract for future cloud sync
supabase/schema.sql  planned PostgreSQL schema with row-level security
```

### Offline

`vite-plugin-pwa` precaches the app shell, fonts, and icons. All data lives in IndexedDB, so trips, expenses, custom rates, and the last online rates all work offline. The rate API is deliberately *not* cached by the service worker: the app records the timestamp itself, so a stale HTTP response can never be shown as "Live".

### Cloud sync (future)

Records use UUIDs and `updatedAt` timestamps so they can be merged. `src/sync/SyncAdapter.ts` defines the push/pull contract, and `supabase/schema.sql` sketches the tables. No sync is wired in yet; IndexedDB remains the source of truth for the UI.
