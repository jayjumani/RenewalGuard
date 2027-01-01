# RenewalGuard

**Track software subscriptions, keep recurring costs visible, and stay ahead of renewals.**

<p align="center">
  <a href="https://renewalguard-gamma.vercel.app/"><strong>Live Dashboard</strong></a>
  &nbsp; · &nbsp;
  <a href="https://renewalguard-gamma.vercel.app/api/mcp"><strong>MCP Server</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/jayjumani/RenewalGuard"><strong>Source Code</strong></a>
</p>

## The problem

Businesses rely on multiple software subscriptions, but their prices, owners and renewal dates are often scattered across different tools and spreadsheets. It is easy to miss a renewal or lose track of recurring spend.

## The solution

RenewalGuard brings subscriptions into one dashboard. You can monitor spending, upcoming renewals and decisions, then manage subscription records either in the dashboard or by asking an AI assistant connected through MCP.

The MCP server lets Codex or Claude work with the dashboard data using the AI access you already have through your assistant subscription. **RenewalGuard does not need a separate OpenAI or Anthropic API key, and you do not need to pay for an additional model API integration to use these MCP actions.** The assistant handles the language understanding; MCP securely connects it to RenewalGuard's tools and database. Your normal assistant plan's usage limits still apply.

## How it works

```
You → Codex / Claude
          │
          │  MCP (Streamable HTTP)
          ▼
   RenewalGuard API
          │
          ▼
    Supabase Database
          │
          ▼
    Live Dashboard
```

The dashboard and MCP server use the same database, so changes made through an MCP client appear in the dashboard.

## Open the project

- **Dashboard:** https://renewalguard-gamma.vercel.app/
- **MCP endpoint:** https://renewalguard-gamma.vercel.app/api/mcp

## Connect from Codex or Claude

Create a new remote/custom MCP server with these details:

| Field | Value |
| --- | --- |
| Name | `renewalguard` (or any name you prefer) |
| Connection type | `Streamable HTTP` |
| URL | `https://renewalguard-gamma.vercel.app/api/mcp` |

For a manual header-based setup, add:

| Header field | Enter |
| --- | --- |
| Key | `Authorization` |
| Value | `Bearer YOUR_MCP_TOKEN` |

Replace `YOUR_MCP_TOKEN` with the private token supplied by the project owner. There must be one space between `Bearer` and the token. **Do not include the token in this README, commit it to GitHub, or share it publicly.**

If your MCP client provides a **Bearer token env var** field instead of a Headers section, enter the name of an environment variable that contains the token (not the token itself). Follow that client's instructions for setting the environment variable.

## Try it

After connecting and enabling the server, try these prompts:

```text
Show me the subscription overview and upcoming renewals.
```

```text
Add a test subscription named "MCP Demo Test" with a monthly
amount of 25 USD and a renewal date of 15 February 2027.
```

```text
Find "MCP Demo Test" and update its amount to 30 USD.
```

Then refresh the dashboard to see the shared data. Use a clearly labelled test record when trying write actions.

## What you can do

- View dashboard totals and upcoming renewals.
- Search and inspect subscription records.
- Create and update subscriptions through MCP.
- Create, edit and delete subscriptions directly in the dashboard.
- Review subscription activity in the dashboard.

**Note:** MCP currently provides read, create and update tools. Deletion is available directly from the dashboard.

---

*The MCP access token is private and is shared separately by the project owner.*
