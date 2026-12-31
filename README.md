# RenewalGuard

Take control of every recurring business expense.

RenewalGuard is a single-workspace Next.js App Router application. It uses TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Recharts, and PostgreSQL.

## Run the local demo

Use Node 20.20 or newer and npm. From the repository root, run the following commands.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [RenewalGuard](http://127.0.0.1:3000). Press Command-K or Ctrl-K to search across subscriptions. Use the subscription name or the row menu to view, edit, or delete a record.

When `DATABASE_URL` is unset, the server starts PGlite, an embedded PostgreSQL engine. The first request creates the schema and loads 34 sample subscriptions. The database persists in the ignored `.renewalguard/` directory. Run one server process per local data directory. Set `RENEWALGUARD_DATA_DIR` to a new empty directory to create another demo without changing the existing one.

## Connect Supabase PostgreSQL

1. Run [the migration](supabase/migrations/001_renewalguard.sql) once in a new Supabase project's SQL editor. It creates the four tables, the audit trigger, five departments, and the initial workspace profile.
2. If you want sample subscriptions in that new workspace, run [the seed](supabase/seed.sql) once. It generates dates relative to the time it runs.
3. Copy [.env.example](.env.example) to `.env.local`. Set the server-only `DATABASE_URL` to your project's PostgreSQL connection string. The server supports direct connections and transaction pooling. Use the database credentials for the trusted backend and percent-encode special characters in the password.
4. Restart the application and update the example workspace and administrator in Settings. Local records stay in the local database.

**Access model.** This first version has one shared profile and no sign-in or tenant isolation. Keep it private. Anyone who can reach the application can read and change the workspace. Row-level security is enabled with no public client policies. The trusted database role used by the server needs access to the tables. Add authentication and workspace authorization before sharing a deployment.

## Implementation

- [Subscription service](src/server/subscriptions.ts) exposes create, list, get, update, delete, and renewal summary functions without a Next.js dependency. The service uses parameterized SQL and shared input validation.
- [Database adapter](src/server/database.ts) selects postgres.js for Supabase or PGlite for the local demo.
- [Server Actions](src/app/actions.ts) call the service and refresh the interface after mutations.
- [Metrics](src/lib/metrics.ts) calculates recurring cost, department totals, historical trends, and renewal windows. The chart replays activity records so later edits and deletions preserve prior months.

Only active subscriptions contribute to recurring spend. Quarterly and annual charges are divided by 3 and 12 for monthly comparisons. Annual spend projects the current monthly amount over 12 months. Reports lists the fixed USD planning rates used for estimates. Each charge retains its original currency.

Renewals includes active plans and trials due from today through day 30, using UTC calendar dates. The period selector also shows overdue items or all dates. Decisions record intent. A cancellation decision or deleted record does not contact a vendor or stop billing. Update the status and next renewal date when the vendor confirms a change.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Tests use a fresh, temporary PostgreSQL directory and ignore the configured database URL. They check the seed, persistence across database restarts, CRUD, activity history, currency and cycle normalization, and date boundaries.

Vendor marks are from [SVG Logos](https://github.com/gilbarbara/logos) via Iconify. Inter is served locally through Fontsource.
