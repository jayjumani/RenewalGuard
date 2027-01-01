# RenewalGuard

Take control of every recurring business expense.

RenewalGuard is a single-workspace Next.js App Router application. It uses TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Recharts, and PostgreSQL.

The [hosted dashboard](https://renewalguard-gamma.vercel.app/) and authenticated Streamable HTTP endpoint at `https://renewalguard-gamma.vercel.app/api/mcp` share the same Supabase database. See the [remote MCP guide](docs/remote-mcp.md) for deployment, Claude Code and Codex. The local STDIO integration below remains available independently.

## Run the local demo

Use Node 20.20 or newer and npm. Configure [Supabase](#connect-supabase-postgresql) in the ignored `.env.local` file before starting. If the database is already populated, skip provisioning and seeding. From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

Open [RenewalGuard](http://127.0.0.1:3000). Press Command-K or Ctrl-K to search across subscriptions. Use the subscription name or the row menu to view, edit, or delete a record.

The default demo uses `DATABASE_URL`. A missing or invalid connection stops database requests. To opt into PGlite, omit `DATABASE_URL` entirely and explicitly set `RENEWALGUARD_DATA_DIR` to a local directory. Use one server per directory. A new directory gets the schema and 34 sample subscriptions on first use.

## Local HTTP bridge and Codex

Only the Next.js application opens `.renewalguard/`. The [local MCP server](mcp-server/index.ts) runs as a separate stdio process. It shares Zod validation contracts with the project. All data comes from the authenticated HTTP bridge. It has no database driver, persistent record cache or additional network listener.

`npm run dev` listens on `127.0.0.1`. Keep it on loopback without a proxy or tunnel. The bridge rejects requests outside development and requires a dedicated server-side `RENEWALGUARD_BRIDGE_TOKEN`. For a fresh checkout, run this once before starting Next.js. It creates a private, Git-ignored file and refuses to overwrite an existing one.

```sh
node -e 'require("node:fs").writeFileSync(".env.development.local", "RENEWALGUARD_BRIDGE_TOKEN=" + require("node:crypto").randomBytes(32).toString("hex") + "\n", { flag: "wx", mode: 0o600 })'
```

If the file already exists, keep the existing token or add the missing variable with the output of `openssl rand -hex 32`. Keep the token out of URLs, logs, browser code and Codex configuration. The server reads only `RENEWALGUARD_BRIDGE_TOKEN` from the environment or the ignored project file. Restart both processes after rotating it.

### Configure and run

From the repository root with the main npm dependencies installed, run these commands for a fresh installation. The MCP project uses the repository's TypeScript compiler and test runner.

```sh
npm --prefix mcp-server ci
npm --prefix mcp-server run build
codex mcp add renewalguard -- "$(command -v node)" "$PWD/mcp-server/dist/mcp-server/index.js"
codex mcp get renewalguard
```

For daily use, start `npm run dev` once in the repository root and leave it running at `http://127.0.0.1:3000`. Start a fresh Codex session. Restart the desktop app if the tools are missing. Codex launches the MCP server automatically. Use `codex mcp get renewalguard` to check the saved paths, then ask Codex to use `get_dashboard_summary` to verify live access. For a manual stdio launch, use `npm --prefix mcp-server run --silent start`. It waits for MCP protocol messages. Rebuild after editing MCP or shared schema files and restart the client to load the changes. If the project or Node binary moves, update the absolute paths in the registration.

### Tools and approvals

| Tool | Purpose |
| --- | --- |
| `get_dashboard_summary` | Spending, 30-day renewal charges, review counts for all subscriptions and upcoming renewals |
| `list_subscriptions` | Search, filter and paginate subscriptions with department names |
| `get_subscription` | Full details for a UUID from the list |
| `get_upcoming_renewals` | Dated charges and the review count for the requested window |
| `get_departments` | Department IDs, active counts and spending |
| `get_activity_history` | Timestamped snapshots and the actor recorded by the app |
| `create_subscription` | Submit all subscription fields, including the department UUID, owner, currency, billing cycle and renewal date |
| `update_subscription` | Supply a subscription UUID and a nonempty `changes` object with only the intended fields |

Review the confirmation form before approving a write. Clarify missing details before calling either tool. Approval applies to one exact proposal for at most two minutes. The server rejects changes to the proposal, concurrent edits and reused approvals. Clients without confirmation support cannot complete a write. On success, the tool reads the record back and compares every field. If a request times out, look up the record and activity before trying again. Visible dashboard tabs refresh automatically. The activity log uses the existing workspace profile.

### Local bridge HTTP contract

The MCP process sends the `Authorization: Bearer <token>` header. To check the connection from another terminal in the project directory, run the following command.

```sh
node --env-file=.env.development.local -e 'fetch("http://127.0.0.1:3000/api/internal/dashboard", { headers: { Authorization: "Bearer " + process.env.RENEWALGUARD_BRIDGE_TOKEN } }).then(r => r.json()).then(console.log)'
```

| GET path | Returned data and optional query parameters |
| --- | --- |
| `/api/internal/dashboard` | Active count, monthly and annual USD spend, upcoming renewal count, changes and 12 months of trends |
| `/api/internal/subscriptions` | `items`, `total`, `page` and `pageSize` with the filters below |
| `/api/internal/subscriptions/{id}` | One subscription by UUID |
| `/api/internal/renewals` | Upcoming subscriptions, count, amount due in USD and review count. `days` ranges from 0 to 365 and defaults to 30, inclusive of today and the last day |
| `/api/internal/departments` | Department IDs and names, active counts, monthly and annual USD spend and percentage shares |
| `/api/internal/activity` | Newest snapshots first with name, action, actor, UTC timestamp, status, decision and charge details. Optional `subscriptionId` UUID and `limit` from 1 to 100, default 20 |

Subscription filters combine using AND. Use `search` for case-insensitive literal matches in either name or vendor, or `name` and `vendor` to narrow each field. Use `department` for the exact department name ignoring case, or `departmentId` for its UUID. Valid `status` values are `Active`, `Trial`, `Paused` and `Cancelled`. Valid `decision` values are `Keep`, `Review` and `Cancel`. Set `sortBy` to `name` (default) or `renewalDate` and `sortOrder` to `asc` (default) or `desc`. Pages start at 1. The default `pageSize` is 25 with a maximum of 100.

The only write routes are `POST /api/internal/subscriptions` for new records and `PATCH /api/internal/subscriptions/{id}` for partial changes with the expected original values. The MCP client supplies JSON and a confirmation header after approval. The bridge trusts authenticated local callers to collect consent. Anyone with the token could call these routes directly, so keep the token private. There is no delete route or delete tool.

Responses use `{"ok":true,"data":...}` for success and `{"ok":false,"error":{"code":"...","message":"..."}}` for errors. Invalid parameters return 400. Invalid credentials return 401. Missing write confirmation returns 403. Disabled or missing resources return 404. Unsupported methods return 405. Stale updates return 409. Internal failures return a generic 500.

## Connect Supabase PostgreSQL

1. Run [the migration](supabase/migrations/001_renewalguard.sql) once in a new Supabase project's SQL editor. It creates the four tables, the audit trigger, five departments, and the initial workspace profile.
2. If you want sample subscriptions in that new workspace, run [the seed](supabase/seed.sql) once. It generates dates relative to the time it runs.
3. Copy [.env.example](.env.example) to `.env.local`. Set the server-only `DATABASE_URL` to your project's PostgreSQL connection string. The server supports direct connections and transaction pooling. Use the database credentials for the trusted backend and percent-encode special characters in the password.
4. Restart the application. The server bundles the [public Supabase CA](src/server/supabase-ca.ts) and verifies the certificate and hostname. For another PostgreSQL host with a custom CA, set `NODE_EXTRA_CA_CERTS` to the path of its trusted PEM file.

## Vercel dashboard and remote MCP

- Use the repository root and the Next.js preset. Follow [deployment steps](docs/remote-mcp.md#deploy-on-vercel) for the one-time private approval table. Never rerun the original schema or seed against a populated project.
- Set `DATABASE_URL` and `RENEWALGUARD_MCP_TOKEN` as server-side Production secrets. Use the Supabase transaction pooler on port 6543 with `?sslmode=verify-full`. Never prefix either secret with `NEXT_PUBLIC_`. Use a separate database for previews if needed.
- Leave `NODE_EXTRA_CA_CERTS`, `RENEWALGUARD_DATA_DIR` and `RENEWALGUARD_BRIDGE_TOKEN` unset on Vercel. The internal MCP bridge is disabled in production.
- Use only demo data on public deployments. Before handling private data, protect the dashboard and Server Actions. If using [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection) on the entire deployment, account for MCP clients needing to pass that check as well.

**Access model.** The dashboard has one shared profile and no user sessions. The sidebar cookie stores a display preference. Anyone with dashboard access can read the workspace and invoke Server Actions to create, edit or delete subscriptions and change the profile. Database RLS and the local MCP token do not authorize dashboard users.

## Implementation

- [Subscription service](src/server/subscriptions.ts) exposes create, list, get, update, delete, and renewal summary functions without a Next.js dependency. The service uses parameterized SQL and shared input validation.
- [Reporting services](src/server/reports.ts) share dashboard calculations and activity queries with the application. [Filters](src/server/filters.ts) validate inputs with Zod. The [HTTP guard](src/server/internal-http.ts) checks access before invoking a service.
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
npm --prefix mcp-server run typecheck
npm --prefix mcp-server test
npm --prefix mcp-server run build
```

Tests use temporary directories or in-memory PGlite instances and ignore the configured database URL. They check the seed, persistence across database restarts, CRUD, reporting, filtering, date boundaries and authenticated HTTP access.

Vendor marks are from [SVG Logos](https://github.com/gilbarbara/logos) via Iconify. Inter is served locally through Fontsource.
