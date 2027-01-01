# RenewalGuard

Take control of every recurring business expense.

RenewalGuard is a single-workspace subscription and recurring-expense management dashboard. It helps a team see what it spends, what renews next, and which subscriptions need a decision. It combines a live web dashboard with an authenticated Model Context Protocol (MCP) server, so an AI client such as Codex or Claude can read and update the same PostgreSQL-backed records.

## Live demo

| Resource | Link |
| --- | --- |
| **Dashboard** | [Open RenewalGuard](https://renewalguard-gamma.vercel.app/) |
| **Remote MCP endpoint** | `https://renewalguard-gamma.vercel.app/api/mcp` |
| **Remote MCP setup guide** | [docs/remote-mcp.md](docs/remote-mcp.md) |

The dashboard and remote MCP endpoint use the same Supabase PostgreSQL database. The MCP endpoint is an authenticated protocol endpoint, not a normal webpage: opening it directly in a browser without credentials is expected to return `401 Unauthorized`; an authenticated browser GET may return `405 Method Not Allowed` because MCP requests use POST. These responses do not, by themselves, indicate that the service is down.

> **Security — never publish the bearer token.** The MCP token grants access to the hosted MCP tools and can authorize changes to shared demo data. Do not put its value in this README, screenshots, GitHub issues, source code, URLs, logs, or public chat messages. Share it only privately with trusted evaluators, or issue a separate token per evaluator if the deployment is extended to support that. The public repository contains the endpoint URL and setup instructions, not credentials. If a token has been exposed, rotate it in Vercel and update every authorized client.

## Problem statement

Businesses accumulate recurring subscriptions across productivity, design, engineering, sales, cloud and other tools. Subscription information becomes scattered across invoices, vendor portals, spreadsheets and messages. This makes it difficult to answer basic operational questions:

- How much are we spending each month and year?
- Which renewals are coming up, and what will they cost?
- Which subscriptions should be kept, reviewed or cancelled?
- Who owns a subscription and which department pays for it?
- What changed, when did it change, and what was the previous state?

A static spreadsheet or a chatbot that only gives advice does not solve the operational problem. Teams need a shared source of truth, a usable dashboard, validated record changes and an activity trail.

## Solution

RenewalGuard provides a shared subscription workspace with:

- A dashboard for recurring spend, subscription status, upcoming renewals and review workload.
- Searchable subscription records with vendor, owner, department, billing cycle, currency, amount, renewal date, status and decision.
- Department-level spending and reporting views.
- Activity history for tracking record changes.
- An authenticated remote MCP interface that lets supported AI clients retrieve data and submit validated create/update operations against the same database.
- Human approval for MCP writes, with the proposed record and changes shown to the user before they are committed.

The web dashboard also supports direct record management, including deletion. The current MCP toolset supports reading, creating and updating subscriptions; **it does not currently expose a delete tool**. Do not describe MCP deletion as supported until a delete tool is implemented and tested.

## Architecture and AI API costs

The hosted architecture has three main parts:

1. **Dashboard:** the Next.js application deployed on Vercel.
2. **MCP server:** the Streamable HTTP endpoint at `/api/mcp`, deployed with the same Next.js application.
3. **Database:** Supabase PostgreSQL, reached by the server through the transaction pooler.

Codex or Claude connects to the remote MCP endpoint over HTTPS. The AI client discovers the MCP tools and calls them to read or change RenewalGuard records. The MCP server validates requests and uses the application's server-side data services; it does not need an OpenAI API key or a separate model API call to perform these database operations.

This means an evaluator can use a supported Codex or Claude plan as their AI client rather than configuring a separate OpenAI/Anthropic API key for RenewalGuard. **The AI client's subscription and usage limits still apply**, and MCP access itself does not provide a free AI model. Database hosting and Vercel usage may also have their own limits or costs. RenewalGuard does not promise unlimited AI usage.

The local STDIO MCP integration is a separate development path. The hosted MCP endpoint does not call the localhost bridge and does not require the evaluator to clone the repository, install Node.js, or run a local server.

## Connect to the hosted MCP

You need:
- The dashboard URL above, if you also want to view the records in a browser.
- The remote MCP endpoint above.
- A valid bearer token supplied privately by the project owner.

Do not use the local `renewalguard` STDIO configuration when testing the hosted service. Register a separate remote server such as `renewalguard-live`.

### ChatGPT desktop custom MCP

1. Open **Settings → Plugins → MCPs → Add → Connect to a custom MCP**.
2. Set the name to `renewalguard-live`.
3. Select **Streamable HTTP**.
4. Set the URL to `https://renewalguard-gamma.vercel.app/api/mcp`.
5. Put the privately supplied token in the **Bearer token env var** field only if you have configured that environment variable in the ChatGPT app's process environment. Otherwise leave that field empty and add a header:
   - Key: `Authorization`
   - Value: `Bearer <YOUR_PRIVATE_TOKEN>`
6. Save and enable the connection. Confirm that the eight tools are discovered.

Never include the literal token in a public README or screenshot. If the client UI stores the header value, protect access to that client profile and rotate the token if it is exposed.

### Codex CLI

Set `RENEWALGUARD_MCP_TOKEN` in the environment that launches Codex, then register the remote endpoint:

```sh
codex mcp add renewalguard_remote --url https://renewalguard-gamma.vercel.app/api/mcp --bearer-token-env-var RENEWALGUARD_MCP_TOKEN
codex mcp get renewalguard_remote
```

Start Codex from a shell where the variable is available. For a desktop client, ensure the app process inherits the variable. In Codex, use `/mcp` to verify discovery.

### Claude Code

Set `RENEWALGUARD_MCP_TOKEN` in the environment that launches Claude Code, then add this entry to the trusted project's `.mcp.json`:

```json
{
  "mcpServers": {
    "renewalguard_remote": {
      "type": "http",
      "url": "https://renewalguard-gamma.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer ${RENEWALGUARD_MCP_TOKEN}"
      }
    }
  }
}
```

Approve the connection and use `/mcp` to verify the server and tools. For detailed deployment, approval and troubleshooting notes, see [the remote MCP guide](docs/remote-mcp.md).

### Verify the connection safely

Start with a read-only prompt:

```text
Use renewalguard-live only. Call get_dashboard_summary and list_subscriptions.
Do not use a local MCP server and do not create, update or delete records.
Report whether the calls succeeded and summarize the returned data.
```

Then compare the result with the live dashboard. The server should expose these eight tools:

| Tool | Purpose |
| --- | --- |
| `get_dashboard_summary` | Spending, 30-day renewal charges and review counts |
| `list_subscriptions` | Search, filter and paginate subscriptions |
| `get_subscription` | Retrieve full details for one subscription UUID |
| `get_upcoming_renewals` | Retrieve dated charges for a requested window |
| `get_departments` | Department IDs, active counts and spending |
| `get_activity_history` | Retrieve timestamped activity snapshots |
| `create_subscription` | Create a subscription after explicit approval |
| `update_subscription` | Update selected fields after explicit approval |

For a write test, use a clearly labelled test record, inspect the approval proposal, and verify the result on the dashboard. The MCP server does not currently provide a delete tool; delete a test record from the dashboard if cleanup is needed. Do not enable automatic approval.

## Demo screenshots

Screenshots of the live dashboard can be added here as the project is documented. Before committing screenshots, check that they do not reveal bearer tokens, database credentials, private customer data or other secrets.

---

RenewalGuard is a single-workspace Next.js App Router application. It uses TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Recharts, and PostgreSQL.

The hosted dashboard and authenticated remote MCP endpoint are documented above. The local STDIO integration below remains available independently for development.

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
