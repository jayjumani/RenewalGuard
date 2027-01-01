# RenewalGuard

**A simple way to track subscriptions, control recurring expenses, and manage renewals.**

<p align="center">
  <a href="https://renewalguard-gamma.vercel.app/"><strong>Live Dashboard</strong></a>
  &nbsp; · &nbsp;
  <a href="https://renewalguard-gamma.vercel.app/api/mcp"><strong>MCP Endpoint</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/jayjumani/RenewalGuard"><strong>GitHub</strong></a>
</p>

## The problem

Businesses use many tools for work, but their subscriptions, renewal dates and costs are often scattered across spreadsheets, invoices and vendor accounts. It becomes difficult to know how much is being spent, what is renewing next, and which subscriptions need attention.

## The solution

RenewalGuard brings subscription information into one dashboard. It shows recurring spend, upcoming renewals and subscriptions that need review. Users can manage records directly on the dashboard or connect an AI assistant through MCP to read, create and update subscription information using natural language.

## Architecture

```
Codex / Claude
      │
      │  MCP (Streamable HTTP)
      ▼
RenewalGuard on Vercel
      │
      ▼
Supabase PostgreSQL
      │
      ▼
Live Dashboard
```

The dashboard and MCP server use the same database. The MCP connection does not require a separate OpenAI or Anthropic API key inside RenewalGuard. You use the AI assistant available through your Codex or Claude plan; its own usage limits still apply.

## Try it

**1. Open the dashboard**

[https://renewalguard-gamma.vercel.app/](https://renewalguard-gamma.vercel.app/)

**2. Connect the MCP server**

Use the following details in a supported MCP client:

- **Type:** Streamable HTTP
- **URL:** `https://renewalguard-gamma.vercel.app/api/mcp`
- **Authentication:** Bearer token (request the demo token from the project owner)

For Codex CLI, set the token as an environment variable and run:

```bash
codex mcp add renewalguard --url https://renewalguard-gamma.vercel.app/api/mcp --bearer-token-env-var RENEWALGUARD_MCP_TOKEN
```

For Claude Code, add the remote server URL and an `Authorization: Bearer <token>` header to your MCP configuration.

**3. Test it**

Try asking your AI assistant:

```text
Use the RenewalGuard MCP server to show me the subscription
overview and upcoming renewals. Do not make any changes.
```

Then try creating or updating a clearly labelled test subscription. Review and approve the proposed change when prompted, and open the dashboard to see the updated data.

## What works

- View dashboard metrics and upcoming renewals
- Search and inspect subscriptions
- Create subscriptions through MCP
- Update subscription details through MCP
- View activity history
- Create, edit and delete records directly from the dashboard

**Note:** MCP currently supports reading, creating and updating records. Deletion is available from the dashboard, not through an MCP tool.

## Access

- **Dashboard:** https://renewalguard-gamma.vercel.app/
- **MCP:** https://renewalguard-gamma.vercel.app/api/mcp

The MCP token is intentionally not published in this repository. Ask the project owner for access. Do not commit or publicly share bearer tokens.

