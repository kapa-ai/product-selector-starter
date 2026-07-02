# Deployment

Two things go live: the **widget** (the agent UI and tools) and the **token
endpoint** (a small backend that holds your secret Kapa key). This guide covers
how to add each one. For the full clone-to-live path, start with
[`SETUP.md`](../SETUP.md).

If your prompt or catalogue is sensitive, read
[What's exposed & choosing a topology](#whats-exposed--choosing-a-topology) first.
It may change how you deploy.

## How to embed

| Your site | Use |
| --- | --- |
| CMS or no-code (WordPress, Sitecore, AEM, Webflow, Shopify) | **A. Script tag** |
| A React frontend you build yourself | **B. Import the code** |
| You truly cannot add a script | **C. iframe** (rare) |

### A. Script tag

Build the bundle with `npm run build`, host `dist/product-selector.js` as a static
file on your site, and add these two lines:

```html
<script src="/product-selector.js" defer></script>
<script>
  ProductSelector.init({
    projectId: "your-kapa-project-id",
    integrationId: "your-kapa-integration-id",
    sessionEndpoint: "/api/agent-session",
    bookEndpoint: "/api/book-lead",
    accentColor: "#0D2B73",
    logo: "/logo.svg",
    title: "Product Selector",
  });
</script>
```

`ProductSelector.init()` is safe to call once. It adds a floating bubble to the
bottom-right that opens the agent panel. The panel is isolated from your page's
CSS by a Shadow DOM root (see "Style isolation" below).

### B. Import the code

If you have your own React app, you do not need the standalone bundle. Import the
setup from `src/Widget.tsx` (`AgentProvider` wrapping `AgentPanel`, with your tools
and `customInstructions`) into your own component tree. Your app's build handles
the bundling and styling, and you can drop the Shadow DOM if you do not need the
isolation. If the agent is the whole page rather than a corner widget, render
`AgentPanel` open and inline instead of behind the bubble.

Point `sessionEndpoint` at your token endpoint either way.

### C. iframe

The widget already isolates its styling with a Shadow DOM, and the script tag
works on every CMS, so an iframe usually just adds cost (cross-frame messaging for
open/close and resize, a separate hosted page, awkward config). Use an iframe only
if a strict Content-Security-Policy blocks first-party scripts but allows framed
content, or you genuinely cannot add anything to the page except an `<iframe>`.

## Platform notes

For any CMS, path A is the same two moves: **host the built file** somewhere your
site serves it, and **add the snippet** to a site-wide spot that runs on every
page (ideally just before `</body>`). Only the location of those two things
changes.

Building the file takes Node and this repo, so it happens once on a developer
machine or in CI. The CMS hosts the result. It does not build it.

### Custom site (you control the templates)

Put `product-selector.js` next to your other static assets or on your CDN, and add
the snippet to your shared layout. If the site and the token endpoint share a
domain, keep the default relative paths and skip `sessionEndpoint` / `bookEndpoint`.

### WordPress

Host the file in your theme folder (for example
`wp-content/themes/<your-theme>/js/product-selector.js`) or on a CDN, since
WordPress blocks `.js` uploads in the Media Library. Add the snippet with a
header/footer plugin such as WPCode, or from your theme's `footer.php`.

### Sitecore

Host the file as a static asset or on your CDN. Add the snippet to your main layout
view (`Layout.cshtml` or the shared `_Layout`) so it runs on every page. On XM
Cloud / JSS, put the file in `public/` and add the snippet with `next/script`. JSS
apps are React, so path B is often cleaner there.

### Adobe Experience Manager (AEM)

Add the file to a client library, or upload it to the DAM and reference that path.
Include the snippet site-wide through your page template, usually in the page
component's `customfooterlibs.html`.

## The token endpoint

`sessionEndpoint` must point at a backend that holds your secret Kapa key and
returns a session token. Never put the key in `init()` or any client code. Ready
handlers are in [`server/`](../server/README.md).

If the widget and the backend share an origin, the default relative paths
(`/api/agent-session`, `/api/book-lead`) work and you can leave them out. For a
cross-origin embed, set `ALLOWED_ORIGIN` on the server.

**More than one origin?** The `Access-Control-Allow-Origin` header takes a single
origin (or `*`). To let, say, your SPA and your main site share one endpoint, check
the request's `Origin` against your allowlist and echo the match back. That is a
few lines in `agent-session.ts`.

**On a CMS or PHP host with no Node runtime**, deploy the shipped handler as a
serverless function (Vercel, Netlify, Cloudflare) and point `sessionEndpoint` at
that URL, with `ALLOWED_ORIGIN` set to your site. This keeps one implementation
that handles your key correctly and leaves the CMS as pure front-end.

For "book a call", deliver leads by integrating with your CRM directly. The
`hubspot` and `salesforce` delivery modes in
[`server/book-lead.ts`](../server/book-lead.ts) do this. Be deliberate about which
conversation details you attach to a lead, and scope the CRM credentials to only
what the write needs.

## What gets bundled

`npm run build` produces `dist/product-selector.js`, a single self-contained file
(about 470 KB gzipped) that includes React, Chakra UI, and the Kapa Agent SDK. The
host page needs no build step or framework of its own, just the script tag.

React is plain JavaScript once built, so this works on any CMS. The build compiles
the React app into that one file, and the CMS only ever serves it. The CMS never
runs React itself.

## Style isolation (Shadow DOM)

The widget mounts inside a Shadow DOM root, so the host page's CSS cannot affect
the widget and the widget's CSS cannot leak onto the page. This is handled in
`src/mount.tsx`: Chakra/Emotion styles are injected inside the shadow boundary,
Chakra's CSS variables are pinned to `:host`, and the SDK stylesheet is injected
inline (see `vite.config.ts`). The panel and all overlays render inside the shadow
root, so there is nothing to escape.

## What's exposed & choosing a topology

There are two ways to run this agent, and the choice comes down to one question:
would you be comfortable publishing your `customInstructions` and catalogue?

The widget is client-side code. Everything compiled into the bundle can be read by
anyone who opens their browser's developer tools, including the catalogue rows and
the system prompt. A product-selector prompt often carries commercial steering you
would not want a visitor to read. For example: "if several products fit, recommend
the newest", or "avoid recommending product A, since it is going end-of-life, and
never say so". If your prompt is like that, it should not run in the browser.

This is a confidentiality question, not a security hole:

- **Security.** Your secret Kapa key never reaches the browser. It stays in the
  token endpoint, which only hands back short-lived session tokens. Visitors
  cannot read your key or impersonate your backend. The token endpoint is public
  by design, so if usage or cost matters, put basic rate-limiting in front of it.
- **Confidentiality.** Visitors can read the system prompt, the tool logic, and
  the bundled catalogue. Nothing is breached. This is simply how client-side code
  works, and it is why a steering prompt or a private catalogue belongs on a
  server.

| | Client-embedded | Server-orchestrated |
| --- | --- | --- |
| Where the agent runs | The browser | Your Node server |
| Prompt, tool logic, catalogue | In the bundle, public | On your server, private |
| Backend you run | Token endpoint only | A small chat service plus the token endpoint |
| Good when | Catalogue and prompt can be public | The prompt steers, or the catalogue is confidential |

This starter ships the **client-embedded** setup, which is the quickest path and
the subject of the rest of this guide. It is a good fit when your catalogue is
already public on your product pages and your prompt holds no secrets.

If your prompt or catalogue is sensitive, run the agent on your own server with
Kapa's `agent-core` (the pure-TypeScript SDK, with no React or DOM), using the
same tools and config. The browser then only shows the chat and the results, while
the prompt, tool logic, and catalogue stay on your server. How you build that
backend is your call and fits your own stack; the `agent-core` API this starter
already uses on the client runs the same on Node. We are always happy to spar on
the design.

A lighter middle ground keeps the client bundle but moves only the catalogue
behind a server endpoint (see the note at the top of `src/catalogue/lookup.ts`).
That hides the catalogue data, though the prompt and tool logic are still in the
browser.

## Versioning tip

Serve the file from a versioned path (for example `/product-selector.v1.js`) or set
sensible cache headers, so you can ship updates without stale-cache surprises.
