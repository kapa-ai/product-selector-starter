# Product Selector Agent — starter repo

**An embeddable AI agent for your website that helps customers find the right
product by describing what they need, in their own words.** It searches your real
catalogue (never invents specs), walks the visitor to the product that fits, and
hands qualified leads to your team. Built on the
[Kapa Agent SDK](https://docs.kapa.ai/dev/agent/).

New here? [`docs/OVERVIEW.md`](docs/OVERVIEW.md) explains the problem it solves and
why it works. To go from clone to deployed, follow [`SETUP.md`](SETUP.md).

## What's in it

Cloning gives you the full backbone of a working agent — the rest is
configuration (your catalogue, your branding, your CRM).

- **Reasoning + chat UI** — the Kapa-powered agent and its conversation panel.
- **Five built-in tools** — search, specs, compare, guided discovery, book-a-call
  (see [what users see](#what-users-see)).
- **The embed** — a Shadow-DOM widget that drops onto any site as a bubble and
  stays visually isolated from the host page (and vice-versa).
- **A worked example** — a fictional **Acme** wireless-chip catalogue
  (`src/examples/semiconductors/`) that drives the demo. Swap it for your own.
- **Lead-capture backend skeleton** — token + booking endpoints in
  [`/server`](server/README.md), routing leads to email, a webhook, or a CRM.

```
src/
  embed.tsx            init() entry → window.ProductSelector
  mount.tsx            Shadow DOM + Emotion + Chakra + SDK CSS injection
  Widget.tsx           AgentProvider + FAB bubble + AgentPanel
  selector.config.ts   ◄── picks the active example (one-line switch)
  config/types.ts      config + runtime types
  examples/
    semiconductors/    data.ts (catalogue) + config.ts (branding/prompt/filters)
  catalogue/
    schema.ts          generic family/part model
    lookup.ts          precise, config-driven search / specs / compare
  agent/
    tools.tsx          the 5 example tools (extend with your own here)
    palette.ts         derives colors from the SDK's resolved theme
    components/        CompareCard · QuestionForm · BookingForm
scripts/
  generate-catalogue.ts  spreadsheet → an example's data.ts
server/
  agent-session.ts     Kapa token endpoint (required)
  book-lead.ts         booking delivery: email / webhook / HubSpot / Salesforce
docs/
  OVERVIEW.md · CUSTOMIZATION.md · CUSTOM-TOOLS.md · DEPLOYMENT.md
```

## Requirements to run

- **Node.js 18+** and npm.
- **A Kapa account** ([app.kapa.ai](https://app.kapa.ai/)) for three values:
  - `KAPA_API_KEY` — server-side secret (API Keys). Never ships to the browser.
  - `PROJECT_ID` — Settings › Projects.
  - `INTEGRATION_ID` — Integrations page.
- **Optional:** a [Resend](https://resend.com) key (or webhook / CRM creds) if you
  want the book-a-call tool to actually deliver leads.

Put these in `.env` (copy `.env.example`). Without the Kapa values the widget
still renders, but a sent message stalls because the session token can't be minted.

## Run it locally

```bash
npm install
cp .env.example .env        # add your Kapa (+ optional Resend) keys
npm run dev                 # open the local playground (index.html)
```

`npm run dev` is a complete environment: Vite serves the `index.html` playground —
a realistic Acme host page with the widget mounted as a bubble — and also runs the
`/server` handlers at `/api/agent-session` and `/api/book-lead` via middleware, so
a real conversation works locally with no separate backend. In production those
handlers deploy separately and the secret key never enters the browser bundle.

## What users see

Every Product Selector ships with **five tools already wired in**. Each answers a
question the visitor is already asking, and the agent reaches for the right one as
the conversation unfolds, rendering its own UI in the chat. (Need more? See
[docs/CUSTOM-TOOLS.md](docs/CUSTOM-TOOLS.md).)

- **"Which products match what I need?"** — `search_products` queries your
  catalogue with exact filters (e.g. "Matter + Thread + ≥ 2 MB flash") and returns
  every match, deterministically, as a ranked, capped list with "Show all".
- **"Tell me everything about this one."** — `get_product_specs` returns a single
  product's full detail, like opening the data sheet without leaving the chat.
- **"I'm torn between these two."** — `compare_products` renders a side-by-side
  comparison card so the visitor can see the real differences.
- **"I don't even know where to start."** — `discover_requirements` asks a few
  clickable guiding questions and turns the answers into a targeted search.
- **"I'd like to talk to someone."** — `book_meeting` shows a contact form and
  routes the lead — with the conversation attached — to your inbox, a webhook, or
  your CRM.

Under each reply, a collapsible tool-call disclosure (e.g.
`discover_requirements (user_context: …)`) shows exactly what the agent called.

The screenshots below are from the shipped **Acme** semiconductor example.

**Guided discovery** — when a visitor is unsure, the agent launches clickable
questions and turns the answers into a search:

<img src="docs/img/acme-guided-discovery.png" alt="Guided discovery: clickable questions" width="420" />

**Side-by-side comparison** — `compare_products` renders a visual spec card; the
agent adds a one-line takeaway instead of re-typing the table:

<img src="docs/img/acme-compare.png" alt="Side-by-side product comparison card" width="420" />

**Book a call** — `book_meeting` shows the contact form immediately; the lead is
routed to your inbox, a webhook, or your CRM:

<img src="docs/img/acme-contact-sales.png" alt="Book-a-call contact form" width="420" />

## Make it yours

The configuration that points it at your company lives in a few files — full
detail in [docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md):

- **Your products** — all catalogue lookups go through `src/catalogue/lookup.ts`,
  the integration seam. Back it with your PIM/database (recommended, single source
  of truth), or drop an `.xlsx`/`.csv` in `catalogue/source/` and run
  `npm run generate:catalogue` to bake it into a typed data file.
- **Branding, prompt & filters** — edit your example's `config.ts`: brand color and
  logo, welcome copy, system prompt, search filters, guided-path questions, compare
  rows, and booking.
- **Backend** — deploy the two endpoints in [`/server`](server/README.md) and set
  your env vars.

## Build & add it to your site

```bash
npm run build               # → dist/product-selector.js (single self-contained file)
```

```html
<script src="/product-selector.js" defer></script>
<script>
  ProductSelector.init({
    projectId: "your-kapa-project-id",
    integrationId: "your-kapa-integration-id",
    sessionEndpoint: "/api/agent-session",   // your token endpoint (see /server)
    bookEndpoint: "/api/book-lead",
    accentColor: "#0D2B73",
    logo: "/logo.svg",
    title: "Product Selector",
  });
</script>
```

You host two things: the built bundle (served like any static asset) and the small
token endpoint in [`/server`](server/README.md) that keeps your Kapa key off the
browser. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) has per-platform notes (WordPress,
Sitecore, Adobe Experience Manager, Webflow, or your own React app), every
`init()` option, and [what's exposed & choosing a topology](docs/DEPLOYMENT.md#whats-exposed--choosing-a-topology).

## How it works

```
ProductSelector.init(config)
        │
        ▼
  src/embed.tsx ──► src/mount.tsx ──► Shadow DOM root
                          │             • Emotion cache → shadow root
                          │             • Chakra cssVarsRoot=":host"
                          │             • Kapa stylesheet injected inline
                          ▼
                    src/Widget.tsx
                          │  AgentProvider (Kapa) + FAB + AgentPanel
                          ▼
                  src/agent/tools.tsx ──► precise lookups over the active
                          │               example's data.ts
                          ▼
        compare / guided-questions / booking render components
        (styled from the SDK's resolved theme — no hardcoded palette)
```

The widget mounts inside a **Shadow DOM** root, so the host page's CSS can never
touch it and vice-versa. Catalogue lookups run client-side against the single data
file: the agent only picks filter parameters, and never invents specs.

Built with the [Kapa Agent SDK](https://docs.kapa.ai/dev/agent/) · Vite · Chakra UI.
