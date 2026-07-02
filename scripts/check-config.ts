// ─────────────────────────────────────────────────────────────────────────────
// Config check:  npm run check:config
//
// Validates the ACTIVE example (src/selector.config.ts) against its own data,
// catching the misconfigurations that fail silently at runtime:
//
//   • a search filter or compare row that points at a column not in the data
//     (the filter never matches; the compare row is always blank)
//   • a field map (partNumber / familyName / url / keyword) that names a missing
//     column (breaks lookup-by-part, compare, or keyword search)
//   • enum filter values that never appear in the data (likely stale or a typo)
//   • categories in the data with no label, or labels used by nothing
//   • env vars the token endpoint / booking need but that are not set
//
// Exits non-zero if there are any errors, so you can run it in CI.
// ─────────────────────────────────────────────────────────────────────────────
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { catalogue } from "../src/selector.config";
import { selectorConfig as config } from "../src/selector.config";
import type { Catalogue } from "../src/catalogue/schema";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

type Row = Record<string, string | null | undefined>;
const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);

/** Set of every column name that appears across the given rows. */
function columnsOf(rows: Row[]): Set<string> {
  const s = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) s.add(k);
  return s;
}

function checkData(cat: Catalogue): void {
  const partCols = columnsOf(cat.parts);
  const famCols = columnsOf(cat.families);
  const allCols = new Set([...partCols, ...famCols]);

  if (cat.parts.length === 0 && cat.families.length === 0) {
    err("The catalogue has no parts and no families. Did you run `npm run generate:catalogue`?");
    return;
  }

  // ── field map ─────────────────────────────────────────────────────────────
  const { fields } = cat;
  if (!partCols.has(fields.partNumber)) {
    err(`fields.partNumber "${fields.partNumber}" is not a column in the parts. Lookup-by-part and compare will fail to find anything.`);
  }
  if (!allCols.has(fields.familyName)) {
    warn(`fields.familyName "${fields.familyName}" is not a column in the data. The family name will show as empty.`);
  }
  if (fields.partUrl && !partCols.has(fields.partUrl)) {
    warn(`fields.partUrl "${fields.partUrl}" is not a column in the parts. Product links will be missing.`);
  }
  for (const k of fields.keyword) {
    if (!allCols.has(k)) warn(`fields.keyword lists "${k}", which is not a column in the data. It adds nothing to keyword search.`);
  }

  // ── search filters ──────────────────────────────────────────────────────────
  for (const f of config.search.filters) {
    if (!allCols.has(f.column)) {
      err(`search filter "${f.param}" reads column "${f.column}", which is not in the data. This filter will never match.`);
      continue;
    }
    // Enum values that never appear are almost always stale or a typo.
    if (f.kind === "enum") {
      const cells = cat.parts.map((p) => (p[f.column] ?? "").toLowerCase());
      for (const v of f.values) {
        const needle = v.toLowerCase();
        if (needle && !cells.some((c) => c.includes(needle))) {
          warn(`search filter "${f.param}" lists value "${v}", which appears in no product's "${f.column}". Stale value or typo?`);
        }
      }
    }
  }

  if (config.search.defaultSort && !partCols.has(config.search.defaultSort.column)) {
    warn(`search.defaultSort.column "${config.search.defaultSort.column}" is not a column in the parts. Default sorting will do nothing.`);
  }

  // ── compare rows ──────────────────────────────────────────────────────────
  for (const r of config.compare.rows) {
    if (!partCols.has(r.key)) {
      err(`compare row "${r.label}" reads column "${r.key}", which is not in the parts. It will always be blank.`);
    }
  }

  // ── category labels ─────────────────────────────────────────────────────────
  const labels = Object.keys(cat.categoryLabels);
  if (labels.length > 0) {
    const used = new Set([...cat.parts, ...cat.families].map((r) => r.category).filter((c): c is string => !!c));
    for (const c of used) {
      if (!labels.includes(c)) warn(`category "${c}" is used by products but has no label in categoryLabels.`);
    }
    for (const l of labels) {
      if (!used.has(l)) warn(`categoryLabels has "${l}", but no product uses that category.`);
    }
  }
}

/** Load .env (if present) so env checks reflect local dev without overriding real env. */
function loadEnv(): Record<string, string> {
  const merged: Record<string, string> = { ...(process.env as Record<string, string>) };
  const envPath = join(ROOT, ".env");
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !merged[m[1]]) merged[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return merged;
}

function checkEnv(): void {
  const env = loadEnv();
  const missing = (k: string) => !env[k] || env[k].trim() === "";

  if (missing("KAPA_API_KEY")) warn("KAPA_API_KEY is not set. The token endpoint needs it to mint session tokens.");
  if (missing("PROJECT_ID")) warn("PROJECT_ID is not set. The local playground reads it in init().");
  if (missing("INTEGRATION_ID")) warn("INTEGRATION_ID is not set. The local playground reads it in init().");

  // Booking: only relevant when the tool is enabled.
  if (config.booking.enabled && config.booking.delivery.mode !== "none") {
    const mode = env.BOOKING_MODE;
    if (!mode) {
      warn("Booking is enabled in config, but BOOKING_MODE is not set on the server (email / webhook / hubspot / salesforce).");
    } else if (mode === "email" && (missing("RESEND_API_KEY") || missing("BOOKING_EMAIL_TO"))) {
      warn("BOOKING_MODE=email needs RESEND_API_KEY and BOOKING_EMAIL_TO.");
    } else if (mode === "webhook" && missing("BOOKING_WEBHOOK_URL")) {
      warn("BOOKING_MODE=webhook needs BOOKING_WEBHOOK_URL.");
    } else if (mode === "hubspot" && missing("HUBSPOT_ACCESS_TOKEN")) {
      warn("BOOKING_MODE=hubspot needs HUBSPOT_ACCESS_TOKEN.");
    } else if (mode === "salesforce" && (missing("SALESFORCE_INSTANCE_URL") || missing("SALESFORCE_ACCESS_TOKEN"))) {
      warn("BOOKING_MODE=salesforce needs SALESFORCE_INSTANCE_URL and SALESFORCE_ACCESS_TOKEN.");
    }
  }
}

function main(): void {
  console.log(`Checking the active config (${config.branding.title}) against its catalogue...\n`);
  checkData(catalogue);
  checkEnv();

  for (const w of warnings) console.log(`  warning: ${w}`);
  for (const e of errors) console.log(`  ERROR:   ${e}`);

  console.log("");
  if (errors.length === 0 && warnings.length === 0) {
    console.log("All good. No problems found.");
  } else {
    console.log(`${errors.length} error(s), ${warnings.length} warning(s).`);
  }
  if (errors.length > 0) process.exit(1);
}

main();
