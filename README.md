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
- **Offline expenses**: with no internet (or Wi-Fi without real internet), a new expense using the online rate is saved as *rate pending*: it uses the last downloaded online rate as an estimate, or waits with no converted amount if none was ever downloaded. As soon as a live rate can be downloaded (on reconnect, on start-up, or every 5 minutes) it is re-converted at that rate and the flag is cleared. Untick "Update to the live online rate" in the form to keep the saved rate instead. Custom and manually entered rates are always final.
- **Receipt scanning**: "Scan receipt" / "From photos" in the expense form attaches a photo and reads it on the device with Tesseract.js (WebAssembly, English model). The amount paid is found from its label, in ranked order: final wording such as "amount paid", "balance due", "grand total", "montant TTC"; then general words such as "total", "amount", "balance", "betrag"; then the card payment line. Subtotal, VAT, cash and change are skipped, and an amount that adds up (cash − change, subtotal + tax) is preferred or used when no label is readable, the currency and shop name are detected when printed, and other amounts on the receipt can be picked with one tap. Always check the amount. A compressed copy of the photo (~150 to 300 KB) is stored with the expense in IndexedDB.
- **Quick add** (top of Home and Expenses): one line such as `mentos 20 aed`, `taxi 35dh card` or `water 5, coffee 18` is split into description, amount, currency (typos like `20eed` included), category (from keywords) and payment method, previewed with its conversion, and saved with Enter. Without a currency it uses the last one used, or the destination currency. "More details" opens the full form pre-filled.
- **Voice quick add**: tap the mic next to Quick add and say it, e.g. "I bought mentos for twenty dirhams, then taxi thirty five by card". It stops by itself when you pause, shows what it understood and saves after 3 seconds unless you tap "Wait, let me fix it". Number words, lead-ins ("I bought", "I paid for"), punctuation from the recognizer, misheard currencies right after a price ("20 daramps" → dirhams) and a currency said once for the whole line are handled. Two engines:
  - **On-device model (free, optional)**: Whisper tiny English (`onnx-community/whisper-tiny.en`, quantized) run by [transformers.js](https://github.com/huggingface/transformers.js) in a Web Worker. Downloaded once (about 60 MB: model from Hugging Face, the pinned transformers.js build and its WebAssembly runtime from jsDelivr), then works offline in any modern browser. Download it in Settings → Offline, or from the mic when the browser has no voice typing. The app records the microphone itself (16 kHz) and detects the pause; audio never leaves the phone.
  - **Phone's recognizer** (Web Speech API) when the model isn't downloaded: no download, but Chrome on Android needs internet. Safari's recognizer often never "finishes" a phrase, so the app stops it 1.4 s after the last word and uses everything heard.
  - The site is served cross-origin isolated (`Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy` in `vercel.json`) so the model can use several CPU threads: about twice as fast.
- **Today's plan** (Home, during the trip): add what you mean to buy or do today with a budget (`pc 1000, museum 149`). A new expense that matches a plan is linked to it and ticked off, with how it compared to the budget ("AED 50 under"). Buying something else while planned items are still open shows a "Not on today's plan" warning, and the coach shows the unplanned total.
- **Budget coach** (Settings → Budget coach, on by default): a dashboard card with advice worked out on the device from the trip's own numbers. There is no AI service, so it is free, private and works offline. It projects the end-of-trip total from the day-to-day pace (flights, hotel and purchases over 4× your typical expense count as one-offs), gives a daily limit in the budget and local currency, flags a day over the limit, names the category to cut with a concrete saving idea, sets money aside for open plans (with reminders for plans due today or tomorrow, and nice-to-have plans to skip), and suggests a tidy new budget that can be applied in one tap. Right after an expense that causes a new warning, a toast points to the coach. Rules live in `src/services/coach.ts` (unit-tested).
- **Sample data** (Settings → Sample data) is flagged `isSample`, carries a **Sample** badge everywhere, and can be removed in one click.

## Use it from an AI agent (MCP)

Travel Ledger has an optional [MCP](https://modelcontextprotocol.io) server at
`https://travel-ledger-beige.vercel.app/api/mcp` (Streamable HTTP, no login).
It stores nothing: your data stays in your browser, and the agent passes the trip and
expenses it needs in each call.

| Tool | What it does |
| --- | --- |
| `parse_expenses` | "mentos 20 dirhams and taxi 35 card" → expenses, exactly like Quick Add |
| `convert_currency` | Converts at the latest online rate (ExchangeRate-API) |
| `trip_report` | Spent, remaining, daily allowance, top categories and the budget coach tips |
| `expenses_csv` | The expenses as CSV, in the app's export columns |
| `add_link` | A link that opens the app with Quick Add filled in; you tap **Add** to save |

Connect it, for example in Claude Code:

```sh
claude mcp add --transport http travel-ledger https://travel-ledger-beige.vercel.app/api/mcp
```

The server lives in `src/mcp/` and is bundled into `api/mcp.js` (a Vercel Function) by
`npm run build:mcp`, which `npm run build` also runs. Commit the regenerated `api/mcp.js`.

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
    receiptParser.ts  pick the total/currency/shop from receipt text (pure, tested)
    receiptScanner.ts photo resize + on-device OCR (Tesseract.js)
    pendingRateSync.ts re-convert offline expenses once a live rate is downloaded
    quickEntry.ts   one-line expense/plan parsing and expense ↔ plan matching
    spokenEntry.ts  spoken words → quick-add line (number words, lead-ins, item splitting)
    voiceModel.ts   on-device Whisper model: download, cache check, transcription (worker in src/workers/)
    audioCapture.ts microphone recording with pause detection, resampled to 16 kHz
    coach.ts        budget coach rules: pace, daily limit, categories, plans, budget advice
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

`vite-plugin-pwa` precaches the app shell, fonts, and icons. The receipt scanner files (`public/ocr/`, copied from `node_modules` by `scripts/copy-ocr-assets.mjs` before `dev` and `build`; not committed) are cached on first use, in the background shortly after start-up, or from Settings → Offline (~7 MB: each device downloads only the one WebAssembly core it needs). Settings → Offline shows whether the app, rates and scanner are ready for a trip without internet. All data lives in IndexedDB, so trips, expenses, custom rates, and the last online rates all work offline. The rate API is deliberately *not* cached by the service worker: the app records the timestamp itself, so a stale HTTP response can never be shown as "Live".

### Cloud sync (future)

Records use UUIDs and `updatedAt` timestamps so they can be merged. `src/sync/SyncAdapter.ts` defines the push/pull contract, and `supabase/schema.sql` sketches the tables. No sync is wired in yet; IndexedDB remains the source of truth for the UI.
