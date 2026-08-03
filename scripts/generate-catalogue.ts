// ─────────────────────────────────────────────────────────────────────────────
// Catalogue generator:  spreadsheet (.xlsx / .xls / .csv)  →  an example's data.ts
//
// Usage:
//   1. Drop your file in catalogue/source/  (or pass --source <path>)
//   2. Run:  npm run generate:catalogue
//   3. Review the inferred filters and the scaffolded config.ts TODOs.
//
// Everything below is overridable from the command line — you rarely need to
// edit the CONFIG block:
//
//   npm run generate:catalogue -- \
//     --source catalogue/source/my-catalogue.xlsx \
//     --out src/examples/my-products/data.ts \
//     --parts-sheet "Product List" --category "Application" \
//     --part-col "Model No." --family-col "Series" --url-col "Link" \
//     --max-filters 10 --no-config
//
// The output is a single typed TS file the agent's tools read directly. The
// inference is fully DATA-DRIVEN (no domain knowledge): it picks a reasonable
// set of filters from many columns and only uses categories when your data has
// a real category column — otherwise it runs filter-only and prints candidate
// category columns for YOU to review (designating a category is a human call).
//
// It is built to swallow the messiness of real catalogue exports:
//   • Sheet names it's never seen ("Product List", "Catalog", "Sheet1", …).
//   • Title / metadata rows above the real header row.
//   • Booleans as ✓ / ✗ / X / Yes / No / blank-means-no.
//   • Numbers wearing units or currency ("$1,299", "1.2 GHz", "512 KB", "≥5").
//   • Name / part-number columns that aren't called exactly what CONFIG expects.
// ─────────────────────────────────────────────────────────────────────────────
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

type Row = Record<string, string | null>;

// ── command-line flags ────────────────────────────────────────────────────────
// Simple `--flag value` / `--boolean-flag` parser. Flags win over env vars, which
// win over the CONFIG defaults below.
function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}
const ARGS = parseArgs(process.argv.slice(2));
const arg = (name: string): string | undefined => (typeof ARGS[name] === "string" ? (ARGS[name] as string) : undefined);

if (ARGS.help || ARGS.h) {
  console.log(
    `Catalogue generator — spreadsheet → data.ts\n\n` +
      `Flags (all optional):\n` +
      `  --source <path>          Spreadsheet to read (default: first file in catalogue/source/)\n` +
      `  --out <path>             Output data.ts (default: src/examples/semiconductors/data.ts)\n` +
      `  --parts-sheet <name>     Sheet holding the detailed rows (auto-detected otherwise)\n` +
      `  --families-sheet <name>  Sheet holding family/series summary rows (optional)\n` +
      `  --category <column>      Column to use as the category facet (else filter-only)\n` +
      `  --part-col <column>      The orderable part-number / SKU column\n` +
      `  --family-col <column>    The product family / series column\n` +
      `  --url-col <column>       The product-page URL column\n` +
      `  --max-filters <n>        Cap on auto-selected filters (default 12)\n` +
      `  --no-config              Don't scaffold a starter config.ts\n` +
      `  --help                   Show this help\n`,
  );
  process.exit(0);
}

const CONFIG = {
  sourceFile: arg("source") ? resolve(arg("source")!) : process.env.CATALOGUE_SRC ? resolve(process.env.CATALOGUE_SRC) : undefined,
  sourceDir: join(ROOT, "catalogue", "source"),
  outFile: arg("out")
    ? resolve(arg("out")!)
    : process.env.CATALOGUE_OUT
      ? resolve(process.env.CATALOGUE_OUT)
      : join(ROOT, "src", "examples", "semiconductors", "data.ts"),
  schemaImport: "../../catalogue/schema",
  typesImport: "../../config/types",
  scaffoldConfig: !ARGS["no-config"],

  /** Sheet names. Auto-detected from common synonyms; override with the flags. */
  familiesSheet: arg("families-sheet") ?? "Families",
  partsSheet: arg("parts-sheet") ?? "Parts",

  /**
   * Category facet. If a column with this name exists in the data it's used as
   * the category. If not, the catalogue runs FILTER-ONLY and the generator
   * prints candidate columns you could designate (set --category and re-run).
   */
  categoryColumn: arg("category") ?? "category",
  defaultCategory: "uncategorized",
  categoryLabels: {} as Record<string, string>,
  /**
   * OPTIONAL escape hatch for semantic groupings that no single column captures
   * (e.g. "multi-protocol = has Zigbee OR Matter"). Ships undefined on purpose —
   * this is domain logic YOU own, kept out of the generic generator. Example:
   *   deriveCategory: (row) => (row["Zigbee"] === "Y" ? "mesh" : "ble"),
   */
  deriveCategory: undefined as undefined | ((row: Row) => string | null),

  /** Cap on auto-selected filters (the rest of the columns are still in data). */
  maxFilters: arg("max-filters") ? Number(arg("max-filters")) : 12,

  /**
   * Map your workbook's name/part/url/keyword columns. Any of these can be wrong
   * for a given file — the generator auto-detects sensible fallbacks and warns
   * when a configured column isn't present. Override with the flags.
   */
  fields: {
    familyName: arg("family-col") ?? "Product Family",
    partNumber: arg("part-col") ?? "Part Number",
    partUrl: (arg("url-col") ?? "url") as string | undefined,
    keyword: ["Product Family", "Protocols", "Use Cases", "Description"] as string[],
  },
};

// ── source discovery ──────────────────────────────────────────────────────────
function findSource(): string {
  if (CONFIG.sourceFile) {
    if (!existsSync(CONFIG.sourceFile)) throw new Error(`--source file not found: ${CONFIG.sourceFile}`);
    return CONFIG.sourceFile;
  }
  if (!existsSync(CONFIG.sourceDir)) {
    throw new Error(`Source folder not found: ${CONFIG.sourceDir}\nAdd your .xlsx or .csv there, or pass --source <path>.`);
  }
  const files = readdirSync(CONFIG.sourceDir).filter((f) => /\.(xlsx|xls|csv)$/i.test(f) && !f.startsWith("~$"));
  if (files.length === 0) throw new Error(`No .xlsx/.xls/.csv file found in ${CONFIG.sourceDir}`);
  if (files.length > 1) {
    console.warn(`⚠ ${files.length} spreadsheets in ${CONFIG.sourceDir}; using "${files[0]}". Pass --source to pick another.`);
  }
  return join(CONFIG.sourceDir, files[0]);
}

// ── sheet selection ───────────────────────────────────────────────────────────
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const SHEET_SYNONYMS: Record<"parts" | "families", string[]> = {
  parts: ["parts", "part", "partnumbers", "partnumber", "partnos", "partno", "partlist", "products", "product", "catalog", "catalogue", "items", "item", "skus", "sku", "models", "model", "data", "listing", "list", "sheet1"],
  families: ["families", "family", "series", "lines", "productlines", "productfamilies", "ranges", "range", "groups", "group"],
};

/** Sheets that hold documentation / legends, not product rows — never data. */
function isDocSheet(name: string): boolean {
  return /how\s*to\s*use|read\s*me|instruction|legend|glossary|change\s*log|version|contents|cover|about|^info$|^notes?$|^toc$/i.test(name);
}

/** Find a sheet by exact name, then by synonym (skipping the given families sheet). */
function findSheetName(wb: XLSX.WorkBook, wanted: string, kind: "parts" | "families"): string | null {
  const exact = wb.SheetNames.find((s) => norm(s) === norm(wanted));
  if (exact) return exact;
  const syns = SHEET_SYNONYMS[kind];
  return wb.SheetNames.find((s) => syns.includes(norm(s))) ?? null;
}

// ── header-row detection ──────────────────────────────────────────────────────
type Cell = string | null;

/** Read a sheet as a trimmed matrix of cells (rows of columns), blanks → null. */
function sheetMatrix(sheet: XLSX.WorkSheet): Cell[][] {
  const aoa = XLSX.utils.sheet_to_json<Cell[]>(sheet, { header: 1, defval: null, raw: false, blankrows: false });
  return aoa.map((row) =>
    (row ?? []).map((v) => (v == null || v === "" ? null : String(v).trim().replace(/\s+/g, " "))),
  );
}

/**
 * Real exports often have a title / metadata band above the header. Pick the
 * row that most looks like a header: many non-empty, distinct, non-numeric
 * cells, with well-populated data rows beneath it.
 */
function detectHeaderRow(matrix: Cell[][]): number {
  const limit = Math.min(15, matrix.length);
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < limit; i++) {
    const row = matrix[i];
    const nonNull = row.filter((c): c is string => c != null);
    if (nonNull.length < 2) continue; // a lone title cell is not a header
    const distinct = new Set(nonNull.map((s) => s.toLowerCase())).size;
    const numericCells = nonNull.filter((v) => /^[$€£¥]?\s*\d/.test(v)).length; // headers aren't numbers
    const below = matrix.slice(i + 1, i + 6);
    const belowFill = below.length ? below.reduce((a, r) => a + r.filter((c) => c != null).length, 0) / below.length : 0;
    const score = nonNull.length * 2 + distinct - numericCells * 3 + Math.min(belowFill, nonNull.length);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Turn a matrix into objects keyed by a detected, de-duplicated header row. */
function matrixToRows(matrix: Cell[][]): Row[] {
  if (matrix.length === 0) return [];
  const headerIdx = detectHeaderRow(matrix);
  const used = new Set<string>();
  const headers = matrix[headerIdx].map((h, i) => {
    let name = (h ?? `column_${i + 1}`).trim().replace(/\s+/g, " ");
    const base = name;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });

  const rows: Row[] = [];
  for (const r of matrix.slice(headerIdx + 1)) {
    if (!r.some((c) => c != null)) continue; // skip blank rows
    const obj: Row = {};
    headers.forEach((h, i) => (obj[h] = r[i] ?? null));
    rows.push(obj);
  }
  return dropEmptyColumns(rows);
}

/** Drop columns that are entirely empty across every row. */
function dropEmptyColumns(rows: Row[]): Row[] {
  if (rows.length === 0) return rows;
  const keep = uniqueColumns(rows).filter((c) => rows.some((r) => r[c] != null));
  return rows.map((r) => {
    const o: Row = {};
    for (const c of keep) o[c] = r[c] ?? null;
    return o;
  });
}

function sheetRows(wb: XLSX.WorkBook, sheetName: string | null): Row[] {
  if (!sheetName) return [];
  return matrixToRows(sheetMatrix(wb.Sheets[sheetName]));
}

/** A sheet with real product rows: several columns, more than one row. */
function looksTabular(rows: Row[]): boolean {
  return rows.length >= 2 && uniqueColumns(rows).length >= 3;
}

interface SheetSelection {
  parts: Row[];
  families: Row[];
  /** True when parts were combined from multiple sheets and tagged by sheet. */
  sheetCategory: boolean;
  log: string;
}

/**
 * Work out which sheets hold the catalogue. Handles the shapes real exports
 * take: a clean Families+Parts pair, a single product sheet, a CSV, or a
 * workbook that splits the catalogue across several product sheets (e.g. one
 * per product line) alongside a "How to Use" tab.
 */
function selectSheets(wb: XLSX.WorkBook): SheetSelection {
  const partsSheet = findSheetName(wb, CONFIG.partsSheet, "parts");
  const familiesSheet = findSheetName(wb, CONFIG.familiesSheet, "families");

  // A named parts sheet wins outright (optionally paired with a families sheet).
  if (partsSheet) {
    const families = familiesSheet && familiesSheet !== partsSheet ? sheetRows(wb, familiesSheet) : [];
    return {
      parts: sheetRows(wb, partsSheet),
      families,
      sheetCategory: false,
      log: `parts: "${partsSheet}"` + (families.length ? `, families: "${familiesSheet}"` : ", families: none"),
    };
  }

  // No parts-like name — gather every tabular, non-doc sheet.
  const dataSheets = wb.SheetNames.filter((sn) => sn !== familiesSheet && !isDocSheet(sn))
    .map((sn) => ({ sn, rows: sheetRows(wb, sn) }))
    .filter((x) => looksTabular(x.rows));

  const families = familiesSheet ? sheetRows(wb, familiesSheet) : [];

  if (dataSheets.length > 1) {
    // Several product sheets → combine them, tagging each row with its sheet as
    // a category (that's why the author split them). Overridable via --category.
    for (const { sn, rows } of dataSheets) for (const r of rows) r.__sheet = sn;
    return {
      parts: dataSheets.flatMap((x) => x.rows),
      families,
      sheetCategory: !arg("category"),
      log: `parts: ${dataSheets.length} sheets combined [${dataSheets.map((x) => `${x.sn} (${x.rows.length})`).join(", ")}]` + (families.length ? `, families: "${familiesSheet}"` : ""),
    };
  }
  if (dataSheets.length === 1) {
    return { parts: dataSheets[0].rows, families, sheetCategory: false, log: `parts: "${dataSheets[0].sn}"` + (families.length ? `, families: "${familiesSheet}"` : ", families: none") };
  }
  // Nothing tabular detected — fall back to the first sheet as parts.
  return { parts: sheetRows(wb, wb.SheetNames[0]), families, sheetCategory: false, log: `parts: "${wb.SheetNames[0]}" (fallback)` };
}

// ── value classification ──────────────────────────────────────────────────────
// A checkmark, an "X", a "Yes" and a blank are all ways real sheets say
// "has this feature". Blank in an otherwise-boolean column means "no".
const BOOL_TRUE = ["y", "yes", "true", "1", "✓", "✔", "☑", "x"];
const BOOL_FALSE = ["n", "no", "false", "0", "✗", "✘", "☐", "-", "–", "—", "na", "n/a", "none", "not available", "n.a."];

/**
 * Is this value a number in disguise? Accepts currency ("$1,299"), units
 * ("1.2 GHz", "512 KB", "10%", "-40°C"), comparators ("≥5"), and ranges
 * ("512 – 2560"), while rejecting free text ("Bluetooth 5.4 LE audio").
 */
function looksNumeric(v: string): boolean {
  if (!/\d/.test(v)) return false;
  const letterWords = v.match(/[a-zA-Z]{2,}/g) ?? [];
  if (letterWords.length > 1) return false; // more than one word of letters → free text
  const core = v
    .replace(/[$€£¥]/g, "")
    .replace(/[~≈<>=≤≥]/g, "")
    .replace(/,(?=\d{3}\b)/g, "") // thousands separators
    .replace(/\bto\b/gi, "-") // "5 to 10" → "5-10"
    .replace(/[a-zA-Z%°µ][a-zA-Z%°µ/²³]*\.?$/, "") // a trailing unit
    .trim();
  return /^-?\d+(\.\d+)?(\s*[–-]\s*-?\d+(\.\d+)?)?$/.test(core);
}

// ── data-driven inference ─────────────────────────────────────────────────────
type InferredFilter =
  | { param: string; column: string; kind: "boolean"; trueValue: string; description: string }
  | { param: string; column: string; kind: "min" | "max"; description: string }
  | { param: string; column: string; kind: "enum"; values: string[]; description: string };

type CompareRow = { label: string; key: string; suffix?: string };

function uniqueColumns(rows: Row[]): string[] {
  const seen: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!seen.includes(k)) seen.push(k);
  return seen;
}

function slug(col: string): string {
  // Keep unit/paren content so e.g. "GSPI (48MHz)" and "GSPI (low speed)" don't collide.
  return col.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function labelAndSuffix(col: string): { label: string; suffix?: string } {
  const m = col.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return m ? { label: m[1].trim(), suffix: m[2].trim() } : { label: col };
}

interface ColProfile {
  col: string;
  values: string[];
  coverage: number;
  distinct: number;
  kind: "boolean" | "numeric" | "enum" | "text" | "skip";
  trueValue?: string;
  score: number; // usefulness as a filter: coverage × how well it splits the set
}

// Profile a column to decide if/how it makes a useful filter. Pure heuristics,
// no column-name or domain assumptions beyond a price→max hint.
function profileColumn(rows: Row[], col: string): ColProfile {
  const values = rows.map((r) => r[col]).filter((v): v is string => v != null && v !== "");
  const coverage = rows.length ? values.length / rows.length : 0;
  const set = new Set(values);
  const distinct = set.size;
  const lowers = [...set].map((v) => v.toLowerCase());
  const blanks = rows.length - values.length;
  const base: ColProfile = { col, values, coverage, distinct, kind: "skip", score: 0 };

  // BOOLEAN — checked before the generic skips so present/absent flags (a
  // column of ✓ with blanks, distinct === 1) survive. It's a usable boolean if
  // every value is a boolean token and the column actually splits the set —
  // either via an explicit false token or via blanks meaning "no".
  const boolTokens = lowers.length > 0 && lowers.every((v) => BOOL_TRUE.includes(v) || BOOL_FALSE.includes(v));
  const hasTrue = lowers.some((v) => BOOL_TRUE.includes(v));
  const hasFalseToken = lowers.some((v) => BOOL_FALSE.includes(v));
  if (boolTokens && hasTrue && (hasFalseToken || blanks > 0)) {
    const trueCount = values.filter((v) => BOOL_TRUE.includes(v.toLowerCase())).length;
    const falseCount = values.length - trueCount + blanks;
    const p = trueCount / (trueCount + falseCount);
    // A blank-means-no flag is effectively full coverage; don't punish imbalance to zero.
    const eff = hasFalseToken ? coverage : 1;
    return { ...base, kind: "boolean", trueValue: "Yes", score: eff * (0.6 + 0.4 * (1 - Math.abs(2 * p - 1))) };
  }

  const allNumeric = values.length > 0 && values.every(looksNumeric);
  const idLike = allNumeric && distinct === values.length && distinct >= rows.length * 0.95;

  // Drop noise: sparse, constant, or identifier-like columns make poor filters.
  if (coverage < 0.5 || distinct <= 1 || idLike) return base;

  if (allNumeric) {
    // Slightly below categorical facets so peripheral-count columns don't dominate.
    return { ...base, kind: "numeric", score: coverage * (distinct >= 3 ? 0.7 : 0.4) };
  }
  if (distinct >= 2 && distinct <= 8 && [...set].every((v) => v.length <= 24)) {
    const counts: Record<string, number> = {};
    for (const v of values) counts[v] = (counts[v] ?? 0) + 1;
    const maxShare = Math.max(...Object.values(counts)) / values.length;
    return { ...base, kind: "enum", score: coverage * (0.6 + 0.4 * (1 - maxShare)) };
  }
  return { ...base, kind: "text" }; // high-cardinality free text → keyword, not a filter
}

function profileAll(rows: Row[], exclude: Set<string>): ColProfile[] {
  return uniqueColumns(rows)
    .filter((c) => !exclude.has(c))
    .map((c) => profileColumn(rows, c));
}

function selectFilters(profiles: ColProfile[], max: number): InferredFilter[] {
  const usable = profiles
    .filter((p) => (p.kind === "boolean" || p.kind === "numeric" || p.kind === "enum") && p.score > 0)
    .sort((a, b) => b.score - a.score);

  // Diversify: cap each type so one kind (e.g. peripheral counts) can't crowd
  // out the others, then fill remaining slots by score.
  const caps: Record<string, number> = { boolean: 6, numeric: 4, enum: 3 };
  const counts: Record<string, number> = { boolean: 0, numeric: 0, enum: 0 };
  const chosen: ColProfile[] = [];
  for (const p of usable) {
    if (chosen.length >= max) break;
    if (counts[p.kind] < caps[p.kind]) {
      chosen.push(p);
      counts[p.kind]++;
    }
  }
  for (const p of usable) {
    if (chosen.length >= max) break;
    if (!chosen.includes(p)) chosen.push(p);
  }

  const used = new Set<string>();
  const uniqueParam = (col: string): string => {
    let p = slug(col);
    const base = p;
    for (let i = 2; used.has(p); i++) p = `${base}_${i}`;
    used.add(p);
    return p;
  };

  return chosen
    .sort((a, b) => b.score - a.score)
    .map((p) => {
      const { label } = labelAndSuffix(p.col);
      const param = uniqueParam(p.col);
      if (p.kind === "boolean") return { param, column: p.col, kind: "boolean", trueValue: p.trueValue!, description: `Require ${label}.` };
      if (p.kind === "numeric") {
        const kind = /price|cost|budget|msrp/i.test(p.col) ? "max" : "min";
        return { param, column: p.col, kind, description: `${kind === "max" ? "Maximum" : "Minimum"} ${label}.` };
      }
      return { param, column: p.col, kind: "enum", values: [...new Set(p.values)], description: `Filter by ${label}.` };
    });
}

function selectCompareRows(profiles: ColProfile[], max: number): CompareRow[] {
  return profiles
    .filter((p) => p.kind === "boolean" || p.kind === "numeric" || p.kind === "enum")
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((p) => {
      const { label, suffix } = labelAndSuffix(p.col);
      return suffix ? { label, key: p.col, suffix } : { label, key: p.col };
    });
}

// Columns that look like a usable category facet — surfaced for human review.
function suggestCategoryColumns(profiles: ColProfile[]): { col: string; values: string[] }[] {
  return profiles
    .filter((p) => p.kind === "enum" && p.coverage >= 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((p) => ({ col: p.col, values: [...new Set(p.values)] }));
}

// ── field-mapping resolution ──────────────────────────────────────────────────
// Real files don't call things "Part Number" / "Product Family". If a configured
// column is missing, guess a sensible one from its header and WARN — never fail
// silently, and never invent a column that isn't there.
const FIELD_HINTS: Record<"partNumber" | "familyName" | "partUrl", RegExp> = {
  partNumber: /\b(part\s*(no|number|#)?|sku|mpn|model\s*(no|number|#)?|order(ing)?\s*(code|number)|item\s*(no|code))\b/i,
  familyName: /\b(family|series|product\s*(family|line|name)?|range|line|model\s*name)\b/i,
  partUrl: /\b(url|link|page|datasheet|href)\b/i,
};

const FIELD_FLAG: Record<"partNumber" | "familyName" | "partUrl", string> = {
  partNumber: "part-col",
  familyName: "family-col",
  partUrl: "url-col",
};

/**
 * How much of the header the hint accounts for, so a column that IS the thing
 * beats one that merely contains the word: "URL" (1.0) wins over "J-Link" (0.8).
 */
function hintSpecificity(col: string, hint: RegExp): number {
  const m = col.match(hint);
  const bare = col.replace(/[^a-z0-9]/gi, "");
  return m && bare.length ? m[0].replace(/[^a-z0-9]/gi, "").length / bare.length : 0;
}

/** Share of a column's non-empty cells that actually look like an http(s) link. */
function urlShare(rows: Row[], col: string): number {
  const vals = rows.map((r) => r[col]).filter((v): v is string => v != null && v !== "");
  if (!vals.length) return 0;
  return vals.filter((v) => /^https?:\/\//i.test(v)).length / vals.length;
}

function resolveField(
  kind: "partNumber" | "familyName" | "partUrl",
  configured: string | undefined,
  columns: string[],
  rows: Row[],
): string | undefined {
  if (configured && columns.includes(configured)) return configured;
  // Headers differ from CONFIG only in case/punctuation more often than not
  // ("URL" vs the configured "url") — treat that as a hit, not a miss.
  const ci = configured ? columns.find((c) => norm(c) === norm(configured)) : undefined;
  if (ci) return ci;

  const candidates = columns
    .filter((c) => FIELD_HINTS[kind].test(c))
    .sort((a, b) => hintSpecificity(b, FIELD_HINTS[kind]) - hintSpecificity(a, FIELD_HINTS[kind]));
  // A URL column must contain URLs. Without this a "J-Link" / "Datasheet page"
  // support column matches the header hint and every product link renders "Y".
  const guess = kind === "partUrl" ? candidates.find((c) => urlShare(rows, c) >= 0.5) : candidates[0];
  if (kind === "partUrl" && !guess && candidates.length) {
    console.warn(
      `⚠ partUrl: "${candidates[0]}" matches on name but holds no links — ignoring it. Pass --url-col if a product-URL column exists.`,
    );
    return undefined;
  }
  if (configured && guess) {
    console.warn(`⚠ ${kind}: column "${configured}" not found — using "${guess}" instead. Override with --${FIELD_FLAG[kind]}.`);
  } else if (configured && !guess) {
    console.warn(`⚠ ${kind}: no "${configured}" column and nothing that looks like one — this file may not have one. Set it with --${FIELD_FLAG[kind]} if it does (columns: ${columns.slice(0, 12).join(", ")}).`);
    return undefined;
  } else if (!configured && guess) {
    console.warn(`⚠ ${kind}: auto-detected column "${guess}".`);
  }
  return guess;
}

// ── scaffold a starter config.ts ──────────────────────────────────────────────
function writeStarterConfig(
  configPath: string,
  labels: Record<string, string>,
  filters: InferredFilter[],
  compareRows: CompareRow[],
  categoryHints: { col: string; values: string[] }[],
): void {
  const q = (s: string) => JSON.stringify(s);
  const hasCategories = Object.keys(labels).length > 0;

  const filterLines = filters
    .map((f) => {
      const extra =
        f.kind === "enum" ? `, values: ${JSON.stringify(f.values)}` : f.kind === "boolean" ? `, trueValue: ${q(f.trueValue)}` : "";
      return `      { param: ${q(f.param)}, column: ${q(f.column)}, kind: ${q(f.kind)}${extra}, description: ${q(f.description)} },`;
    })
    .join("\n");
  const compareLines = compareRows
    .map((r) => `      { label: ${q(r.label)}, key: ${q(r.key)}${r.suffix ? `, suffix: ${q(r.suffix)}` : ""} },`)
    .join("\n");

  const guided = hasCategories
    ? `{ rank: 1, question: "Which category best fits your need?", answer_space: ${JSON.stringify([...Object.values(labels), "Not sure"])} }`
    : `{ rank: 1, question: "TODO: what should we narrow down first? (e.g. main use case)", answer_space: ["Option A", "Option B", "Not sure"] }`;

  const categoryComment =
    !hasCategories && categoryHints.length
      ? `// No category column was found — running FILTER-ONLY. Columns you COULD\n` +
        `// designate as a category facet (REVIEW for usefulness — this is your\n` +
        `// decision, not automatic; pass --category "<column>" and re-generate):\n` +
        categoryHints.map((h) => `//   • ${h.col}: ${h.values.slice(0, 8).join(", ")}`).join("\n") +
        "\n"
      : "";

  const content = `import type { SelectorConfig } from ${q(CONFIG.typesImport)};

// STARTER CONFIG — auto-scaffolded. Review the inferred search.filters /
// compare.rows (a reasonable subset, not every column) and fill in the TODOs.
${categoryComment}export const config: SelectorConfig = {
  brand: {
    name: "TODO Your Company",
    accentColor: "#0D2B73",
    logo: "https://dummyimage.com/64x64/0d2b73/ffffff.png&text=T",
  },

  branding: {
    title: "TODO Product Selector",
    subtitle: "Find the right product for your needs",
    inputPlaceholder: "Describe what you need, or compare two products...",
    starterPrompts: ["Help me find the right product", "Compare two products"],
  },

  // TODO: give the agent DOMAIN CONTEXT (what your products are, the terms
  // buyers use) and TOOL STRATEGY (when to search / compare / book). Leave the
  // word→filter mapping to the filter descriptions below — see docs/CUSTOMIZATION.md.
  customInstructions: \`
You are the TODO product selector assistant. Help users find the right product conversationally.
${hasCategories ? `Categories: ${Object.values(labels).join(", ")}.\n` : ""}
Use search_products early and set the filters that fit what the user described (each filter explains itself).
Use compare_products for exactly 2 items (a visual card renders — don't repeat it as a table).
Use book_meeting when the user wants pricing or to talk to sales.
\`.trim(),

  guidedPaths: {
    enabled: true,
    questions: [
      ${guided},
    ],
  },

  search: {
    filters: [
${filterLines || "      // no filters inferred — add some by hand"}
    ],
  },

  compare: {
    rows: [
${compareLines}
    ],
  },

  booking: {
    enabled: true,
    delivery: { mode: "email" },
    successMessage: "A representative will reach out within 1 business day.",
  },
};
`;
  writeFileSync(configPath, content);
}

function main(): void {
  const src = findSource();
  console.log(`Reading ${src.replace(ROOT + "/", "")}`);
  const wb = XLSX.read(readFileSync(src));

  const { parts, families, sheetCategory, log } = selectSheets(wb);
  console.log(`Sheets → ${log} — ${parts.length} parts, ${families.length} families`);

  // When parts were combined from multiple sheets, the sheet name IS the
  // category. Assign it up front (before profiling) unless --category overrides.
  if (sheetCategory) {
    for (const row of parts) {
      row.category = (row.__sheet as string) ?? CONFIG.defaultCategory;
      delete row.__sheet;
    }
  } else {
    for (const row of parts) delete row.__sheet; // stray tag when --category was given
  }

  const sample = parts.length ? parts : families;
  const columns = uniqueColumns(sample);

  // Resolve name/part/url columns against what's actually in the file. Always
  // land on a REAL column so lookup-by-part and compare work: fall back across
  // part↔family, then to the first column (usually the product name).
  const famR = resolveField("familyName", CONFIG.fields.familyName, columns, sample);
  const pnR = resolveField("partNumber", CONFIG.fields.partNumber, columns, sample);
  const fallbackId = columns.find((c) => c !== "category") ?? columns[0];
  const fields = {
    familyName: famR ?? pnR ?? fallbackId,
    partNumber: pnR ?? famR ?? fallbackId,
    partUrl: resolveField("partUrl", CONFIG.fields.partUrl, columns, sample),
    // Keyword search targets: configured columns that exist + the free-text
    // columns we profiled + the family-name column. Filtered/deduped below.
    keyword: [] as string[],
  };

  // Category mode: sheet-name (handled above) > derive hook > explicit column > none.
  const hasCategoryColumn = columns.includes(CONFIG.categoryColumn);
  const useCategory = sheetCategory || !!CONFIG.deriveCategory || hasCategoryColumn;
  if (!sheetCategory && (CONFIG.deriveCategory || hasCategoryColumn)) {
    for (const row of [...families, ...parts]) {
      const cat = CONFIG.deriveCategory ? CONFIG.deriveCategory(row) : row[CONFIG.categoryColumn];
      row.category = (cat ?? CONFIG.defaultCategory) as string;
      if (CONFIG.categoryColumn !== "category") delete row[CONFIG.categoryColumn];
    }
  }

  const labels: Record<string, string> = {};
  if (useCategory) {
    const cats = [...new Set([...families, ...parts].map((r) => r.category ?? CONFIG.defaultCategory))];
    for (const c of cats) labels[c] = CONFIG.categoryLabels[c] ?? c;
  }

  // Inference (over parts, the detailed rows).
  const exclude = new Set(
    ["category", fields.familyName, fields.partNumber, fields.partUrl, "Description"].filter((c): c is string => !!c),
  );
  const profiles = profileAll(sample, exclude);

  // Normalise detected boolean columns to a canonical "Yes"/"No" so the runtime
  // filter (which compares cell === trueValue) works regardless of whether the
  // source used ✓, X, "true", or a blank-means-no convention.
  const boolCols = new Set(profiles.filter((p) => p.kind === "boolean").map((p) => p.col));
  const canonBool = (v: string | null): string => (v != null && BOOL_TRUE.includes(v.toLowerCase()) ? "Yes" : "No");
  for (const row of [...families, ...parts]) for (const c of boolCols) if (c in row) row[c] = canonBool(row[c]);

  const filters = selectFilters(profiles, CONFIG.maxFilters);
  const compareRows = selectCompareRows(profiles, 12);
  const categoryHints = suggestCategoryColumns(profiles);

  // Build keyword targets: family name + free-text columns + any configured
  // keyword columns that actually exist. Deduped, capped.
  const textCols = profiles.filter((p) => p.kind === "text").map((p) => p.col);
  fields.keyword = [...new Set([fields.familyName, ...textCols, ...CONFIG.fields.keyword].filter((c) => columns.includes(c)))].slice(0, 6);

  const banner =
    `// AUTO-GENERATED by scripts/generate-catalogue.ts — do not edit by hand.\n` +
    `// Source: ${src.replace(ROOT + "/", "")}\n` +
    `// ${families.length} families · ${parts.length} parts\n`;
  const body =
    `import type { Catalogue } from "${CONFIG.schemaImport}";\n\n` +
    `export const catalogue: Catalogue = {\n` +
    `  families: ${JSON.stringify(families, null, 2)},\n` +
    `  parts: ${JSON.stringify(parts, null, 2)},\n` +
    `  categoryLabels: ${JSON.stringify(labels, null, 2)},\n` +
    `  fields: ${JSON.stringify(fields, null, 2)},\n` +
    `};\n`;

  mkdirSync(dirname(CONFIG.outFile), { recursive: true });
  writeFileSync(CONFIG.outFile, banner + "\n" + body);
  console.log(
    `Wrote ${CONFIG.outFile.replace(ROOT + "/", "")} — ${families.length} families, ${parts.length} parts, ` +
      (useCategory ? `categories: ${Object.keys(labels).join(", ")}` : "no category facet (filter-only)"),
  );
  // State the mapping we actually landed on — the warnings above say what was
  // missing, not what the catalogue ended up using.
  console.log(
    `Fields → partNumber: "${fields.partNumber}", familyName: "${fields.familyName}"${famR ? "" : " (no family column — each row is its own product)"}, ` +
      `partUrl: ${fields.partUrl ? `"${fields.partUrl}"` : "none (cards won't link out)"}`,
  );

  // Human-in-the-loop: surface category candidates rather than auto-picking one.
  if (!useCategory && categoryHints.length) {
    console.log(`\nNo category column found — running filter-only. Columns you COULD designate as a category`);
    console.log(`(review for usefulness — your call, not automatic; pass --category "<column>" and re-run):`);
    for (const h of categoryHints) console.log(`  • ${h.col}  →  ${h.values.slice(0, 8).join(", ")}`);
  }

  if (CONFIG.scaffoldConfig) {
    const configPath = join(dirname(CONFIG.outFile), "config.ts");
    if (existsSync(configPath)) {
      console.log(`\nconfig.ts exists — left untouched. Inferred filters: ${filters.map((f) => f.param).join(", ") || "(none)"}`);
      // A config written for a different workbook is the quiet failure mode: a
      // filter on a column this data doesn't have never constrains anything, and
      // a compare row on one renders blank. Neither errors at runtime.
      const referenced = [...readFileSync(configPath, "utf8").matchAll(/\b(?:column|key):\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
      const stale = [...new Set(referenced)].filter((c) => !columns.includes(c));
      if (stale.length) {
        console.warn(
          `⚠ config.ts references ${stale.length} column(s) that are NOT in this data — those filters match nothing and\n` +
            `  those compare rows render blank. Update them (or delete config.ts and re-run to scaffold a fresh one):\n` +
            stale.map((c) => `    • "${c}"`).join("\n"),
        );
      }
    } else {
      writeStarterConfig(configPath, labels, filters, compareRows, categoryHints);
      console.log(`\nWrote starter config.ts — ${filters.length} filters (${filters.map((f) => f.param).join(", ")}), ${compareRows.length} compare rows. Review the TODOs.`);
    }
  }
}

main();
