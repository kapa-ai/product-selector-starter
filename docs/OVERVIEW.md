# Why the Product Selector Agent exists

**An embeddable AI agent you put on your website to help customers find the right
product by describing what they need, in their own words.** It takes visitors
from wondering whether you can solve their need to knowing which exact product
fits their use case, and why. Built on the
[Kapa Agent SDK](https://docs.kapa.ai/dev/agent/).

## The problem

Companies with large technical product catalogues lose people at the very first
step. A visitor shows up with a need in their own words. For someone on a
semiconductor website that could be: *"I'm building a battery-powered smart-home
sensor that needs to speak Matter."* But the website offers no immediate answer —
instead the visitor has to go through tables, apply the right filters (without
knowing the right terminology), or manually review data sheets.

The problem is that users don't know which filters matter for *your* products,
can't find a tool to turn their need into "your language", and leave thinking you
don't make what they need. You, meanwhile, wonder why buyers aren't finding the
products that would have been a perfect fit.

This is a translation gap between how a customer describes their need and how your
product data is organized.

## What it does

The Product Selector Agent closes that gap. It's a conversational agent that
understands both the visitor's intent and your catalogue, and maps everyday
language onto the filters that actually matter for your products. It searches your
real data (it never invents specs), walks the visitor to the product that fits,
and contacts sales for them when they're ready.

It is fully customizable — as advanced as your imagination allows. Out of the box
it ships with five tools for inspiration:

- Search your catalogue with precise filters and return every real match
- Get all details related to a specific product
- Put two products side by side in a comparison card
- Guide unsure visitors through a few clickable questions
- Book a sales call and route the lead to your inbox, a webhook, or your CRM

All of these can be modified, deleted, or replaced with others in
`src/agent/tools.tsx`.

## You're most of the way there when you clone it

Clone the repo and you have the full backbone of an AI agent: reasoning powered by
Kapa, the chat UI, the five tools, the embed, and the lead-capture backend
skeleton. What's left is configuration: pointing it at your product catalogue,
handing off leads to your CRM, and tailoring the prompt, filters, and branding to
your company.

It ships with one worked example — a fictional **Acme** wireless-chip catalogue
(wireless SoCs & modules) — running on the same engine you'll use for your own
data. Look at how it's wired, then swap in your catalogue and copy. If you need
more than the five built-in tools, edit or add your own in `src/agent/tools.tsx`.

## Where to go next

- **[Run it locally + what's in it](../README.md)** — the README.
- **[Set it up end to end](../SETUP.md)** — clone → configure → deploy.
- **[Customize it](CUSTOMIZATION.md)** — branding, prompt, filters, compare rows, booking.
- **[Add your own tools](CUSTOM-TOOLS.md)** — beyond the built-in five.
- **[Deploy it](DEPLOYMENT.md)** — per-platform notes and what's exposed.
