# Setup: from clone to live

Follow these steps in order and you will end with the agent running on your site.
If you want to understand what this is first, read the [README](README.md).

## 1. Install

```bash
npm install
```

## 2. Add your Kapa keys

```bash
cp .env.example .env
```

Fill in `KAPA_API_KEY`, which is secret and stays on the server. Also add
`PROJECT_ID` and `INTEGRATION_ID`, which the local playground reads. All three
come from the Kapa admin panel. The full list of environment variables is in
[`server/README.md`](server/README.md).

## 3. Run it locally

```bash
npm run dev
```

This opens the playground and runs the backend handlers too, so a real
conversation works right away once your keys are set. You do not need a separate
backend for local development.

## 4. Point it at your catalogue

You have two options (see [`catalogue/source/README.md`](catalogue/source/README.md)):

- **Spreadsheet.** Put your `.xlsx` or `.csv` in `catalogue/source/` and run
  `npm run generate:catalogue`. This writes your example's `data.ts` and scaffolds
  a starter `config.ts`.
- **PIM or database.** Connect your own source using the note at the top of
  `src/catalogue/lookup.ts`. Your filters stay the same.

## 5. Make it yours

Edit your active example's `config.ts` (chosen in `src/selector.config.ts`). Here
you set the brand, the welcome text, the system prompt (`customInstructions`), the
search filters, the compare rows, the guided questions, and booking. The full
reference is in [`docs/CUSTOMIZATION.md`](docs/CUSTOMIZATION.md).

Then run `npm run check:config`. It flags any filter or compare row that points at
a column your data does not have, stale filter values, and missing env vars,
before you build.

## 6. Check whether your prompt and catalogue can be public

If you render the agent in the browser (either path in step 7), your prompt, tool
logic, and catalogue become code that any visitor can read. What matters is
whether the agent runs in the browser or on a server. A self-hosted site that
imports the widget into its frontend still exposes the same things, even without a
CMS.

- If that is fine for you (your catalogue is already on your product pages, and
  your prompt has no secrets), carry on.
- If your prompt guides the agent in ways customers should not see, or your
  catalogue is confidential, run the agent on your server instead. See
  [What's exposed & choosing a topology](docs/DEPLOYMENT.md#whats-exposed--choosing-a-topology).

## 7. Get it onto your site

There are two paths (full guide in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)):

- **You have your own coded React frontend.** You can skip the standalone bundle.
  Import the widget into your app (path B) and let your existing build handle it.
  There is no separate file to produce or host.
- **You use a CMS or no-code site** (WordPress, Sitecore, AEM, and so on). Build
  the self-contained file with `npm run build`, host that one file, and add the
  two-line snippet. The deployment guide has notes for each platform.

Either way, deploy the token endpoint in [`server/`](server/README.md) so your
secret key never ships to the browser. On a self-hosted site this is same-origin,
so you can use the default paths and skip CORS.

## 8. Verify

Load the page and check three things: the bubble opens, a message gets a reply,
and a test "book a call" lead arrives where you set it up. That is it.
