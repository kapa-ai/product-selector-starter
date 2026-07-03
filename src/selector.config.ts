// ─────────────────────────────────────────────────────────────────────────────
// ACTIVE EXAMPLE — the whole product domain is defined by the two imports below.
//
// The shipped example lives in src/examples/semiconductors/ — a fictional "Acme"
// wireless-chip catalogue (families + parts) that drives the demo.
//
// To use your OWN catalogue: either edit the active example's data.ts +
// config.ts, or generate data into a new example folder
// (see scripts/generate-catalogue.ts) and point these two imports at it.
// ─────────────────────────────────────────────────────────────────────────────
export { catalogue } from "./examples/semiconductors/data";
export { config as selectorConfig } from "./examples/semiconductors/config";
