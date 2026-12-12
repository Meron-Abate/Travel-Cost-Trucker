/**
 * Guided tours: a few short steps per page, shown the first time the page opens.
 * A step points at an element marked `data-tour="<target>"`; steps whose element is not on
 * screen (e.g. the coach when it is off) are skipped. A step without a target is a centred card.
 */
export interface TourStep {
  target?: string
  title: string
  body: string
}

export interface Tour {
  id: string
  /** Route name the tour belongs to. */
  route: string
  /** Starts with the welcome card (take the tour / skip / no tours). */
  welcome?: boolean
  steps: TourStep[]
}

export const TOURS: Tour[] = [
  {
    id: 'dashboard',
    route: 'dashboard',
    welcome: true,
    steps: [
      {
        title: 'Welcome to Travel Ledger 👋',
        body: 'Here is a one-minute tour of the main features. Every page also has its own short tour the first time you open it.',
      },
      {
        target: 'quick-add',
        title: 'Add an expense in one line',
        body: 'Type what you bought and the price, like “taxi 35 aed card” or “water 5, coffee 18”. It understands the currency and how you paid, converts it and saves it.',
      },
      {
        target: 'voice',
        title: 'Or just say it',
        body: 'Tap the mic and say “mentos 20 dirhams and taxi 35”. You get 3 seconds to fix anything before it saves.',
      },
      {
        target: 'today-plan',
        title: 'Plan today’s spending',
        body: 'Write what you will buy today with a budget, like “perfume 300, pc 1000”. When you buy it, the expense is matched to the plan and you see if you went over.',
      },
      {
        target: 'trip-pass',
        title: 'Your trip at a glance',
        body: 'Dates, currencies, which day of the trip it is, and shortcuts to add an expense, open plans or convert money.',
      },
      {
        target: 'coach',
        title: 'Your budget coach',
        body: 'Tips from your own numbers: your daily pace, what you can still spend per day, and a warning before you run over.',
      },
      {
        target: 'budget',
        title: 'What is left',
        body: 'The budget left, what you can spend per day for the rest of the trip, and how much of the budget is used.',
      },
      {
        target: 'trip-switcher',
        title: 'Switch trips',
        body: 'Each trip keeps its own budget and expenses. Pick another trip or create a new one here.',
      },
      {
        target: 'add-expense',
        title: 'The full expense form',
        body: 'For more detail, like the time, notes, a receipt photo or the rate you really got, use Add expense.',
      },
      {
        target: 'nav',
        title: 'Find your way around',
        body: 'Plans, Converter, Expenses, Reports and Settings. Each one shows a short tour the first time you open it.',
      },
      {
        target: 'help',
        title: 'Need it again?',
        body: 'Tap ? at any time to replay the tour of the page you are on. You can turn tours off in Settings.',
      },
    ],
  },
  {
    id: 'plans',
    route: 'plans',
    steps: [
      {
        target: 'plans-add',
        title: 'Add plans fast',
        body: 'Type things to buy or places to visit, with a price if you know it, like “perfume 300 aed, Burj Khalifa”. Buy or visit is guessed for you.',
      },
      {
        target: 'plans-progress',
        title: 'Track your progress',
        body: 'How much is checked off, what is left to buy or visit, and what it should cost.',
      },
      {
        target: 'plans-list',
        title: 'Check things off',
        body: 'Tick an item when it is done. Tap it to change its priority, date or price.',
      },
    ],
  },
  {
    id: 'convert',
    route: 'convert',
    steps: [
      {
        target: 'conv-amount',
        title: 'Convert instantly',
        body: 'Type an amount and pick the currencies. It keeps working offline with the last saved rates.',
      },
      {
        target: 'conv-source',
        title: 'Online rate or yours',
        body: 'Use the day’s online rate, or the rate you actually got at the exchange office (a custom rate).',
      },
      {
        target: 'conv-actions',
        title: 'Save and record',
        body: 'Save pairs you use often as shortcuts, or record the amount as an expense straight away.',
      },
    ],
  },
  {
    id: 'expenses',
    route: 'expenses',
    steps: [
      {
        target: 'exp-list',
        title: 'All your expenses',
        body: 'Grouped by day with daily totals. Tap one to edit it, change its rate or add a receipt photo.',
      },
      {
        target: 'exp-filters',
        title: 'Search and filter',
        body: 'Find expenses by text, date, category, payment method or currency.',
      },
      {
        target: 'quick-add',
        title: 'Add from here too',
        body: 'The same one-line quick add as on Home, with the mic for voice.',
      },
      {
        target: 'exp-export',
        title: 'Export',
        body: 'Download the list as a CSV file for Excel, Google Sheets or Numbers.',
      },
    ],
  },
  {
    id: 'reports',
    route: 'reports',
    steps: [
      {
        target: 'rep-filters',
        title: 'Pick a period',
        body: 'The whole trip, the last 7 days, today or your own dates, and any categories.',
      },
      {
        target: 'rep-charts',
        title: 'See where it goes',
        body: 'Daily spending, the running total against your budget and the split by category.',
      },
      {
        target: 'rep-export',
        title: 'Share a report',
        body: 'PDF report makes a clean summary to save, send or print. Export CSV gives the raw data.',
      },
    ],
  },
  {
    id: 'settings',
    route: 'settings',
    steps: [
      {
        target: 'set-backup',
        title: 'Back up your data',
        body: 'Your data lives only on this phone. Save a backup file now and then, and restore it on a new phone.',
      },
      {
        target: 'set-offline',
        title: 'Get ready for offline',
        body: 'Before you fly, check that rates, the receipt scanner and the voice model are downloaded.',
      },
      {
        target: 'set-tours',
        title: 'Tours',
        body: 'Turn these tours off, or replay them all, here.',
      },
      {
        target: 'set-trips',
        title: 'Manage trips',
        body: 'Edit, switch or delete trips, or start a new one.',
      },
    ],
  },
]

export function tourForRoute(route: string | null | undefined): Tour | null {
  return TOURS.find((t) => t.route === route) ?? null
}
