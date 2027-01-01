# RenewalGuard

**A simple way to track software subscriptions, recurring spend and upcoming renewals — with an AI assistant that can manage the data through MCP.**

<p align="center">
  <a href="https://renewalguard-gamma.vercel.app/"><strong>Live Dashboard</strong></a>
  &nbsp; · &nbsp;
  <a href="https://renewalguard-gamma.vercel.app/api/mcp"><strong>MCP Endpoint</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/jayjumani/RenewalGuard"><strong>GitHub Repository</strong></a>
</p>

## The problem

Software subscriptions are easy to lose track of. Their costs, owners and renewal dates often sit in different places, making it difficult to see total spend or act before a renewal.

## The solution

RenewalGuard puts subscription details, spending and renewal decisions in one dashboard. You can manage records directly in the UI or ask Codex or Claude to read and change them through the MCP server.

The MCP approach avoids adding a separate OpenAI or Anthropic API integration just to interpret requests and operate the dashboard. Your AI assistant uses the subscription you already have with Codex or Claude; MCP provides the connection to RenewalGuard's tools and shared database. This avoids a separate model API key and its additional per-call billing for these assistant interactions (your assistant plan's own limits still apply).

## Architecture

```
You → Codex / Claude
          │
          ▼
  RenewalGuard MCP (HTTP)
          │
          ▼
    RenewalGuard API
          │
          ▼
   Shared Supabase DB
       ↙       ↘
 Dashboard   MCP actions
```

Changes made through MCP are stored in the same database used by the dashboard, so the UI reflects those changes.

## Dashboard

### Overview

![RenewalGuard dashboard overview](screenshots/dashboard.webp)

### Add a subscription

The form includes the subscription name, vendor, category, department, owner, amount, currency, billing cycle, renewal date, status, decision and optional notes.

![Add subscription form](screenshots/add-subscription.webp)

### All subscriptions

![RenewalGuard subscriptions table](screenshots/subscriptions.webp)

## Connect Codex or Claude

Add a new remote/custom MCP server using:

| Setting | Value |
| --- | --- |
| Name | `renewalguard` |
| Type | `Streamable HTTP` |
| URL | `https://renewalguard-gamma.vercel.app/api/mcp` |

Authenticate using the private MCP token provided by the project owner. If your client has a **Bearer token env var** field, enter the environment-variable name configured in your client. If it asks for a header instead, use:

| Header field | Value |
| --- | --- |
| Key | `Authorization` |
| Value | `Bearer YOUR_MCP_TOKEN` |

Replace `YOUR_MCP_TOKEN` with the token you were given. Keep the word `Bearer`, add one space, then paste the token. Do not include quotation marks. The token is intentionally not published in this repository.

## Try it

After enabling the MCP server, try these prompts in Codex or Claude:

- “Show me the subscription overview and upcoming renewals.”
- “Find the Slack subscription and show its details.”
- “Create a test subscription named MCP Demo with a monthly cost of 25 USD and a renewal date of 15 February 2027.”
- “Find MCP Demo and update its monthly cost to 30 USD.”

Refresh the dashboard to see the shared data. Use test records when trying write actions.

---

**Note:** MCP supports reading, creating and updating subscription records. Deletion can be performed from the dashboard.
