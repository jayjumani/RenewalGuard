# Hosted RenewalGuard MCP

Use `https://renewalguard-gamma.vercel.app/api/mcp` for Streamable HTTP. The [dashboard](https://renewalguard-gamma.vercel.app/) is a separate browser entry point. No local server, database driver or database credentials are needed on the MCP client.

## Deploy on Vercel

1. Use the existing Supabase workspace. For a populated workspace, skip migration 001 and the seed. Check `select to_regclass('renewalguard_mcp.approvals')` in the SQL editor. If it returns null, run [migration 002](../supabase/migrations/002_mcp_approvals.sql) once as the trusted database owner in a transaction. It creates only a private schema, an RLS-enabled approval table and its index. Leave that schema outside the Supabase Data API.
2. In Vercel, select the existing `renewalguard` project linked to `jayjumani/RenewalGuard`, root directory `.`, Next.js preset, Node.js runtime, install command `npm ci`, build command `npm run build`. The application root includes the MCP SDK. The separate STDIO build is only for local clients.
3. In Settings → Environment Variables, set both secrets for Production. Keep private values out of the Git repository, build logs and browser bundles.

| Secret | Value |
| --- | --- |
| `DATABASE_URL` | Existing server-side Supabase transaction pooler URI on port 6543 with the database password percent-encoded and `?sslmode=verify-full` |
| `RENEWALGUARD_MCP_TOKEN` | Dedicated random secret, e.g. 32 random bytes encoded as 64 hex characters. Give only this secret to trusted MCP users through a private channel. |

4. Deploy the reviewed commit on `main`. Use Deployments → Redeploy on that commit after any environment change. Verify the production alias points at the Ready deployment. Keep previews isolated from live data and omit the production bearer there.
5. An unauthenticated request to `/api/mcp` should return 401. Connect an authorized client, list the eight [tools](../README.md#tools-and-approvals) and compare `get_dashboard_summary` and `list_subscriptions` with the dashboard. A plain authenticated GET returns 405 because this stateless endpoint serves requests over POST. Missing MCP configuration disables the endpoint with 503.

No `NEXT_PUBLIC_` variables, Supabase service key, local CA path, data directory or local bridge token are required. Postgres.js uses the bundled Supabase CA and verifies TLS. Each runtime shares a pool of up to three connections with a 15-second idle timeout and 10-second connection timeout. Prepared statements and pipelining are disabled on the transaction pooler. Multiple instances can use multiple pools. Monitor Supabase pooler usage as concurrency grows. Production fails closed if the PostgreSQL URL is missing.

## Connect a client

Set `RENEWALGUARD_MCP_TOKEN` in the environment that launches the trusted client. On the deployment machine, use the private, ignored file from the repository root if already provisioned. Never paste its contents into a prompt or use it as a URL parameter.

```sh
set -a
. ./.env.mcp.local
set +a
```

### Codex

Register the remote server separately from the local STDIO entry. Run this once, then start Codex in a shell with the secret available. For a desktop client, ensure its process inherits the variable.

```sh
codex mcp add renewalguard_remote --url https://renewalguard-gamma.vercel.app/api/mcp --bearer-token-env-var RENEWALGUARD_MCP_TOKEN
```

Use `/mcp` to check discovery. To allow more time for confirmations, set `tool_timeout_sec = 120` under `[mcp_servers.renewalguard_remote]` in the Codex configuration. See [Codex MCP configuration](https://developers.openai.com/codex/mcp/).

### Claude Code

Merge the entry below into the trusted project's `.mcp.json`. Keep the placeholder literal. Start Claude Code with the variable set, approve the server connection and check `/mcp`. See [Claude Code MCP configuration](https://code.claude.com/docs/en/mcp).

```json
{
  "mcpServers": {
    "renewalguard_remote": {
      "type": "http",
      "url": "https://renewalguard-gamma.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer ${RENEWALGUARD_MCP_TOKEN}" }
    }
  }
}
```

Other clients must support Streamable HTTP and a custom bearer header. OAuth-only connection screens cannot use this shared demo credential. Writes require interactive form elicitation or MCP input requests. Always confirm the exact record and changed values in the approval prompt. Do not configure automatic approval.

## Data flow and limits

Both paths call the same validated services in the Next.js Node runtime. The hosted route never invokes the localhost bridge. The local STDIO process continues to call the development bridge. A committed change is visible on the next read. Visible dashboard tabs refresh every three seconds and on return to the tab. Refresh pauses during edits, deletion confirmation and Settings to preserve input.

For writes the server binds a one-use request to the proposal and original values. It stores only the challenge ID, digest, kind, optional reply and expiry in PostgreSQL. Older clients receive a form over the response stream and have up to 90 seconds to answer in a second authenticated POST. Newer clients can resume a challenge within two minutes. Expired challenges are invalid and removed when a new challenge is issued. The server checks the original values when updating and independently reads back the saved record. If a result is uncertain, check the record and activity before making a new proposal. There is no automatic write retry or MCP delete tool.

This public demo has one shared workspace. A bearer holder can submit approval responses, so only give the token to trusted evaluators. This mechanism relies on a trusted client to collect human consent. Rotate the secret in Vercel and clients after the demo and revoke access to old deployments. The bearer protects the MCP route only. Anyone with dashboard access can use its existing create, edit and delete actions.
