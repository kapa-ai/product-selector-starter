# Starter repo to launch a Product Selector Agent

**An embeddable AI agent you can put on your website to help your customers find the right product by
describing what they need, in their own words.** This repo will get this agent live quickly, and take your website visitors from wondering if you can solve their need to knowing which exact product of yours fit their use case and why. All built on the [Kapa Agent SDK](https://docs.kapa.ai/dev/agent/).

**Want to start setting it up?** [`SETUP.md`](SETUP.md) is the step-by-step path from cloning the repo to deploying it on your website, whether your site runs on a CMS (WordPress, Sitecore, Adobe Experience Manager) or is one you code yourself. [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) has the per-platform details of what it requires to deploy it.

## Why it exists

Companies with large technical product catalogues lose people at the very first step. A
visitor shows up with a need in their own words. For someone visiting a semiconductor website, that could be: *"I'm building a
battery-powered smart-home sensor that needs to speak Matter"*. But the website offers no immediate answer, instead the visitor has to go through tables, apply the right filters (without knowing the right terminology) or manually review data sheets.
The problem is that users don't know which filters matter
for *your* products, can't find a tool to turn their need into "your language", and leave
thinking you don't make what they need. You, meanwhile, wonder why buyers aren't
finding the products that would have been a perfect fit.

This creates a translation gap between how a
customer describes their need and how your product data is organized.

## What it does

The Product Selector Agent closes that gap. It's a conversational agent that
understands both the visitor's intent and your catalogue, and maps everyday
language onto the filters that actually matter for your products. It searches
your real data (it never invents specs), walks the visitor to the product that
fits, and contacts sales for them when they're ready.

It is fully customizable, and you can make it as advanced as your imagination allows. 
Out of the box, we have included five tools for inspiration:
- Search your catalogue with precise filters and return every real match
- Get all details related to a specific product
- Put two products side by side in a comparison card
- Guide unsure visitors through a few clickable questions
- Book a sales call and route the lead to your inbox, a webhook, or your CRM

All these tools can be modified, deleted, or replaced with others, as you prefer. 

## You're most of the way there when you clone it

Clone it and you have the full backbone of an AI Agent: reasoning capabilites powered by Kapa, the chat UI, the five tools, the embed, and the
lead-capture backend skeleton. What's left is configuration: pointing it at your product
catalogue, handing off leads to your CRM, and tailoring the prompt, filters, and branding to your company.

To make it more understandable, it ships with three example domains — wireless chips,
water pumps, and espresso machines — all running on the *same* Product Selector Agent framework. They're
starting points and inspiration, so you can see how it works in different situations and get a feel for the variations in data types and custom instructions.
Pick the one closest to your business, see how it's wired, then swap in your own data and copy. If you ever need something more than
the five built-in tools, you can always edit / remove them and add others in `src/agent/tools.tsx`.

## What's in this README

Roughly in the order you'll want it:

1. **What it is** — the problem and the solution (above).
2. **[Run it locally](#quick-start)** — a working version in three commands.
3. **[Make it yours](#make-it-yours)** — the configuration that points it at your company.
   - **[Your products](#your-products)** — connect a PIM/database (recommended) or a spreadsheet.
4. **[What it does out of the box](#what-the-agent-does-out-of-the-box)** — the five built-in tools, with room to add your own.

Reference for later: [add it to your site](#build--add-it-to-your-site) ·
[the example domains](#try-the-other-examples) · [how it works](#how-it-works) ·
[project layout](#project-layout).

## Quick start

```bash
npm install
cp .env.example .env        # add your Kapa + Resend keys
npm run dev                 # open the local playground (index.html)
```
Follow the steps in [`SETUP.md`](SETUP.md) as the step-by-step path from cloning the repo to deploying it on your website.

The playground renders the widget over a deliberately ugly host page, to prove
the styling stays fully isolated (see "How it works").

The dev server is self-contained: `npm run dev` also serves the `/server`
handlers at `/api/agent-session` and `/api/book-lead` through Vite middleware, so
a real conversation works locally with no separate backend. You'll need a valid
`KAPA_API_KEY` (server-side, in `.env`) plus `PROJECT_ID` and `INTEGRATION_ID`
(read by the playground's `init()`). Without them the bubble still renders, but a
sent message stalls because the token can't be minted. The same handlers deploy
to production separately, and the secret key never enters the browser bundle.

To get the IDs and create the API key, go to https://app.kapa.ai/. 
- Go to API Keys to create a new one and note down the details. 
- Copy Project ID from Settings>Projects
- Copy Integration ID from Integrations page in main navigation menu


## Make it yours

Cloning gets you the working app; this is the part you configure. Three things to
set for your company.

### Your products

All catalogue lookups (`search` / `specs` / `compare`) go through one place —
`src/catalogue/lookup.ts` — so you decide where the data lives:

- **Recommended: connect your PIM or product database.** Most companies already
  keep their catalogue in one. Wiring the selector to it gives you a single
  source of truth that's always current: price changes, new SKUs, and
  availability show up with no rebuilds. The lookup functions are the integration
  seam — back them with a call to your own `/api/catalogue` endpoint, or run the
  query directly. See the swap-in note at the top of `src/catalogue/lookup.ts`.
  Your declared `search.filters` stay the same; only the data source changes.
- **No PIM or database? Use a spreadsheet.** Drop your `.xlsx`/`.csv` in
  `catalogue/source/` and run `npm run generate:catalogue` to bake it into a
  single typed data file (this is what the examples ship with). It's the quickest
  way to get live — just re-run the generator whenever the catalogue changes.

### Branding, prompt & filters

Edit your example's `config.ts`: brand color and logo, the welcome copy, the
system prompt (`customInstructions`), the search **filters**, guided-path
questions, the compare spec-rows, and booking. This is the main file you'll
touch; see [docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md) for every field.

### Backend

Deploy the two endpoints in [`/server`](server/README.md) — token and lead
capture — and set your env vars.

## What the agent does out of the box

Every Product Selector comes with **five tools already wired in** — no setup
required. Each one exists to answer a question the visitor is already asking, and
the agent reaches for the right one as the conversation unfolds, rendering
its own UI in the chat. (Need more? Add your own; see [docs/CUSTOM-TOOLS.md](docs/CUSTOM-TOOLS.md).)

- **"Which products match what I need?"** When a visitor describes their
  requirements, `search_products` queries your catalogue with exact filters
  (e.g. "BLE 6.0 + Matter + ≥ 2 MB flash") and returns every match,
  deterministically. Results render as a ranked, capped list with "Show all", so
  they see the real, complete set rather than the model's paraphrase.
- **"Tell me everything about this one."** When a visitor wants to dig into a
  single product, `get_product_specs` returns its full detail — the equivalent of
  opening the data sheet, without leaving the conversation.
- **"I'm torn between these two."** `compare_products` renders a comparison card
  across the same parameters, so a visitor weighing two products that both seem to
  fit can see the real differences and decide.
- **"I don't even know where to start."** For visitors who can't yet put their
  need into words, `discover_requirements` asks a few guiding questions — what
  they're building, the requirements that matter, price sensitivity — and turns
  the answers into a targeted search.
- **"I'd like to talk to someone."** Once a visitor has the help they came for,
  `book_meeting` connects them to your Sales team with the full conversation
  attached as context, routing the lead to your inbox, a webhook, or your CRM.

The screenshots below are from the shipped **Acme** semiconductor example. (The
grey line under each reply — e.g. `discover_requirements (user_context: …)` — is
the built-in, collapsible tool-call disclosure showing exactly what the agent
called.)

**Guided discovery** — when a visitor is unsure, the agent launches clickable
questions and turns the answers into a search:

<img src="docs/img/acme-guided-discovery.png" alt="Guided discovery: clickable questions" width="420" />

**Side-by-side comparison** — `compare_products` renders a visual spec card; the
agent adds a one-line takeaway instead of re-typing the table:

<img src="docs/img/acme-compare.png" alt="Side-by-side product comparison card" width="420" />

**Book a call** — `book_meeting` shows the contact form immediately; the lead is
routed to your inbox, a webhook, or your CRM:

<img src="docs/img/acme-contact-sales.png" alt="Book-a-call contact form" width="420" />

## Build & add it to your site

```bash
npm run build               # → dist/product-selector.js (single self-contained file)
```

How you add it depends on your site, and both paths are covered in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md):

- **CMS or no-code site** (WordPress, Sitecore, Adobe Experience Manager, Webflow):
  host the built file and paste the two-line `<script>` snippet below. The
  deployment guide has per-platform notes.
- **A coded site you build yourself** (React): skip the standalone file and import
  the widget into your own app.

The script-tag version:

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

You host two things: the built bundle file, served from your site like any other
static asset, and the small token endpoint in [`/server`](server/README.md) that
keeps your Kapa key off the browser. If your prompt or catalogue is sensitive, read
[What's exposed & choosing a topology](docs/DEPLOYMENT.md#whats-exposed--choosing-a-topology)
first, since it may change how you deploy. See
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for every `init()` option.

## Try the other examples

Each example is a `data.ts` (catalogue) plus a `config.ts` (branding, prompt,
filters, compare rows, booking) under `src/examples/`. Switch the active one by
editing the two imports in `src/selector.config.ts`:

```ts
export { catalogue } from "./examples/water-pumps/data";
export { config as selectorConfig } from "./examples/water-pumps/config";
```

Options: `semiconductors` · `water-pumps` · `espresso-machines`.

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
touch it and vice-versa. Catalogue lookups run client-side against the single
data file: the agent only picks filter parameters, and never invents specs.

## Project layout

```
src/
  embed.tsx            init() entry → window.ProductSelector
  mount.tsx            Shadow DOM + Emotion + Chakra + SDK CSS injection
  Widget.tsx           AgentProvider + FAB bubble + AgentPanel
  selector.config.ts   ◄── picks the active example (one-line switch)
  config/types.ts      config + runtime types
  examples/            three domains, same engine:
    semiconductors/    data.ts (catalogue) + config.ts (branding/prompt/filters)
    water-pumps/       data.ts + config.ts
    espresso-machines/ data.ts + config.ts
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
  CUSTOMIZATION.md · CUSTOM-TOOLS.md · DEPLOYMENT.md
```

Built with the [Kapa Agent SDK](https://docs.kapa.ai/dev/agent/) · Vite · Chakra UI.
