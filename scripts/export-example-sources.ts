// ─────────────────────────────────────────────────────────────────────────────
// Export the shipped example catalogues back OUT to spreadsheets, so
// catalogue/source/examples/ holds ready-to-open .csv / .xlsx files that show
// the shape the generator expects.
//
//   npm run generate:example-sources
//
// These are the INPUT counterpart to the generator: point it at one to see the
// full round-trip (spreadsheet → data.ts):
//
//   npm run generate:catalogue -- \
//     --source catalogue/source/examples/semiconductors.xlsx \
//     --out src/examples/semiconductors/data.ts
//
// It's a dev/authoring helper — customers don't need to run it. It exists so the
// examples in the repo can never drift from the format we document.
// ─────────────────────────────────────────────────────────────────────────────
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OUT_DIR = join(ROOT, "catalogue", "source", "examples");

type Row = Record<string, string | null | undefined>;

/** Order columns so the human-meaningful ones lead: category, name, id, url last. */
function orderedHeaders(rows: Row[], lead: string[]): string[] {
  const all: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!all.includes(k)) all.push(k);
  const front = lead.filter((c) => all.includes(c));
  const url = all.filter((c) => /url|link/i.test(c));
  const middle = all.filter((c) => !front.includes(c) && !url.includes(c));
  return [...front, ...middle, ...url];
}

/** A worksheet with an explicit column order (blanks kept as empty cells). */
function sheet(rows: Row[], headers: string[]): XLSX.WorkSheet {
  return XLSX.utils.json_to_sheet(rows, { header: headers });
}

const EXAMPLES = ["semiconductors", "water-pumps", "espresso-machines"] as const;

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  for (const name of EXAMPLES) {
    const { catalogue } = await import(`../src/examples/${name}/data.ts`);
    const { fields } = catalogue;
    const lead = ["category", fields.familyName, fields.partNumber].filter(Boolean);

    const partHeaders = orderedHeaders(catalogue.parts, lead);
    // CSV of the parts list — the simplest, most common input shape.
    const csv = XLSX.utils.sheet_to_csv(sheet(catalogue.parts, partHeaders));
    writeFileSync(join(OUT_DIR, `${name}.csv`), csv);
    console.log(`Wrote catalogue/source/examples/${name}.csv (${catalogue.parts.length} parts)`);

    // For the one example that has both levels, also emit the two-sheet
    // Families + Parts workbook, so the .xlsx layout is documented too.
    if (catalogue.families.length > 0) {
      const wb = XLSX.utils.book_new();
      const famHeaders = orderedHeaders(catalogue.families, lead);
      XLSX.utils.book_append_sheet(wb, sheet(catalogue.families, famHeaders), "Families");
      XLSX.utils.book_append_sheet(wb, sheet(catalogue.parts, partHeaders), "Parts");
      XLSX.writeFile(wb, join(OUT_DIR, `${name}.xlsx`));
      console.log(`Wrote catalogue/source/examples/${name}.xlsx (Families + Parts)`);
    }
  }
}

main();
