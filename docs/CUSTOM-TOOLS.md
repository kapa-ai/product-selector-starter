# Writing a custom tool

The five built-in tools (search, specs, compare, guided discovery, booking) are
examples. They are how you get a working selector fast, but the interesting agents
usually add one or two tools of their own: a sizing calculator, an ROI estimate, a
compatibility checker, a configurator. This guide shows how, with a worked example
you can copy.

All tools live in `src/agent/tools.tsx`, built by `buildTools(catalogue, config, runtime)`.
You add a tool by pushing one more entry into the array it returns.

## Anatomy of a tool

A tool is created with the `tool()` helper and has these parts:

```tsx
const tool = createToolHelper<Record<string, never>>();

tool({
  name: "estimate_savings",          // the id the model calls (snake_case)
  displayName: "Estimate Savings",   // shown in the collapsible tool-call header
  description: "…",                  // what the model reads to decide when to call it
  needsApproval: false,              // optional: gate execute() behind a user action
  parameters: z.object({ … }),       // a Zod schema; becomes the tool's typed args
  execute: async (params) => { … },  // runs the logic; its return goes back to the model
  render: ({ args, result, status, onApprove }) => …,  // optional: draw UI in the chat
});
```

Two ideas do most of the work:

- **`execute` is for the model.** Whatever it returns is fed back to the agent as
  the tool result. Keep it small and factual. If the tool mainly shows UI, return a
  short `note` telling the model what happened so it does not re-describe it.
- **`render` is for the user.** It draws a React component in the chat from `args`,
  `result`, and `status` (`"executing" | "completed" | …`). Omit it and the tool
  still works; the chat just shows the default collapsible tool-call line.

Wrap your render in `ToolCall` so it gets the same collapsible "what did the agent
call" header as the built-ins, and style from `runtime.palette` so it matches the
panel.

> **`render` is agent-react only.** It draws React in the browser, so it applies
> to the client topology this starter ships. If you run the agent server-side with
> `agent-core` (see "What's exposed & choosing a topology" in
> [DEPLOYMENT.md](DEPLOYMENT.md)), there is no React on the server, so a tool has
> only `name`, `description`, `parameters`, and `execute`; you render the result
> in your own front-end from what `execute` returns. `execute` is portable across
> both topologies; `render` is client-only.

## Worked example: a two-step sizing tool

A common pattern: collect a few inputs with a form, then show a computed result.
That is two tools. The first renders a form and, on submit, sends the answers back
into the chat; the model then calls the second, which computes and renders cards.

### 1. The form tool

`render` returns a small form. On submit it calls `useAgentChat().sendMessage(...)`,
which drops the answers into the conversation as if the user typed them, so the
model can act on them. `execute` just tells the model the form is up.

```tsx
import { useAgentChat } from "@kapaai/agent-react";
import { useState } from "react";
import { Box, Button, Flex, Text, Input } from "@chakra-ui/react";
import type { Palette } from "./palette";

function SizingForm({ palette }: { palette: Palette }) {
  const { sendMessage, isStreaming } = useAgentChat();
  const [units, setUnits] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const n = parseInt(units, 10);
  const valid = !isNaN(n) && n > 0;

  const submit = async () => {
    if (!valid || submitted) return;
    setSubmitted(true);
    await sendMessage(`Monthly units: ${n}`); // goes back into the chat
  };

  return (
    <Flex direction="column" gap={2} mt={1} fontFamily={palette.fontFamily}>
      <Text fontSize="12px" fontWeight="600" color={palette.text}>Monthly units</Text>
      <Input size="sm" w="120px" type="number" value={units}
        isDisabled={submitted} onChange={(e) => setUnits(e.target.value)} />
      <Button size="sm" onClick={submit} isDisabled={!valid || isStreaming || submitted}
        bg={palette.accent} color={palette.accentFg}>
        {submitted ? "Submitted" : "Get estimate"}
      </Button>
    </Flex>
  );
}

// inside buildTools(...), push:
tool({
  name: "capture_sizing",
  displayName: "Capture Sizing",
  description:
    "Show a form to capture monthly volume before sizing. Write one short sentence, then call this. Do not list the fields in text.",
  parameters: z.object({ context: z.string().optional() }),
  render: ({ args }) => (
    <ToolCall name="capture_sizing" args={args} palette={runtime.palette}>
      <SizingForm palette={runtime.palette} />
    </ToolCall>
  ),
  execute: async () => ({
    displayed: true,
    note: "A form is visible. Wait for the user to submit, then call show_sizing_estimate with their number.",
  }),
});
```

### 2. The result tool

`execute` does the math and returns it to the model. `render` reads the same
computed values and draws a card. There is no external data here, so the numbers
are fully determined by the inputs.

```tsx
function estimate(units: number) {
  const unitCost = 4.2;                       // your real logic goes here
  return { monthly: units * unitCost, annual: units * unitCost * 12 };
}

tool({
  name: "show_sizing_estimate",
  displayName: "Show Sizing Estimate",
  description:
    "Show a monthly and annual cost estimate for a given monthly volume. Call right after the user submits the form. A card renders, so summarise in one line and do not repeat the numbers.",
  parameters: z.object({ monthly_units: z.number().min(1) }),
  render: ({ args }) => {
    const e = estimate(Number(args.monthly_units));
    return (
      <ToolCall name="show_sizing_estimate" args={args} palette={runtime.palette}>
        <Box mt={1} p={3} borderRadius={`${runtime.palette.radiusMd}px`}
          border={`1px solid ${runtime.palette.border}`} bg={runtime.palette.cardBg}
          fontFamily={runtime.palette.fontFamily}>
          <Text fontSize="13px" fontWeight="700" color={runtime.palette.text}>
            {"$" + Math.round(e.monthly).toLocaleString() + "/mo · $" + Math.round(e.annual).toLocaleString() + "/yr"}
          </Text>
        </Box>
      </ToolCall>
    );
  },
  execute: async (params) => {
    const e = estimate(Number((params as { monthly_units: number }).monthly_units));
    return { ...e, rendered: true, note: "A cost card is shown. Summarise in one short line." };
  },
});
```

## Wiring it in

Add both `tool({...})` calls to the array inside `buildTools()` in
`src/agent/tools.tsx`, then name them in your `customInstructions` so the model
knows when to reach for them (for example: *"To size a deployment, call
capture_sizing; after the user submits, call show_sizing_estimate."*). That is it,
the same build produces a bundle with your tools in it.

## Patterns worth knowing

- **Approval / confirm flows.** Set `needsApproval: true` and your `render`
  receives an `onApprove` callback. `execute` runs only after the user triggers it.
  The built-in `book_meeting` uses this: the form is shown, and submitting it both
  delivers the lead and approves the tool call.
- **Feeding user input back.** `useAgentChat().sendMessage(text)` is how a form
  hands its answers to the model. Keep the message short and factual.
- **Keep the model in sync.** When a tool is mostly UI, return a `note` from
  `execute` describing what the user now sees, so the model does not re-ask or
  re-describe it.
- **Reuse the shipped components.** `src/agent/components/` (`SearchResults`,
  `CompareCard`, `QuestionForm`, `BookingForm`) and the five tools in `tools.tsx`
  are all working references. When in doubt, copy their shape.
- **Styling.** Pull every color, radius, and font from `runtime.palette` so your
  tool matches the agent panel and the configured accent, instead of hardcoding.
