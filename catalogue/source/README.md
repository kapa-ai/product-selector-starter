# Catalogue source

Drop your product catalogue here as a single `.xlsx`, `.xls`, or `.csv` file, then
run:

```bash
npm run generate:catalogue
```

This reads the spreadsheet and writes an example's `data.ts`, the single typed
file the agent's tools read. It also scaffolds a matching `config.ts` the first
time, with the inferred filters and some TODOs. It never overwrites your
`config.ts` after that.

## See the format first

`examples/` holds ready-to-open sample files, generated from the shipped demo
catalogues. Open them to see the shape the generator expects:

| File | Shows |
| --- | --- |
| `examples/semiconductors.xlsx` | The two-sheet Families + Parts workbook layout |
| `examples/semiconductors.csv`, `water-pumps.csv`, `espresso-machines.csv` | The simplest single-sheet (parts only) layout |

Try the full round-trip on one:

```bash
npm run generate:catalogue -- \
  --source catalogue/source/examples/semiconductors.xlsx \
  --out src/examples/semiconductors/data.ts
```

These samples are regenerated from `src/examples/*/data.ts` by
`npm run generate:example-sources`, so they stay in sync with what we document.

## What the generator handles

It is built for real exports, not just tidy ones. You usually do not need to
configure anything. It auto-detects what it can and prints what it inferred:

- **Sheet names.** It finds the parts and families sheets from common names like
  `Parts`, `Part Numbers`, `Products`, `Catalog`, `Product Families`, and `Series`.
  A single-sheet workbook or a CSV is treated as the parts list.
- **Multiple product sheets.** If the catalogue is split across several sheets (for
  example one per product line), they are combined, and the sheet name becomes the
  category. Documentation tabs like "How to Use" are skipped.
- **Title and header rows.** Banner and metadata rows above the real header are
  skipped automatically.
- **Messy values.** Booleans written as `Yes`/`No`, `✓`, `X`, or blank-means-no.
  Numbers with units or currency such as `$1,299`, `1.2 GHz`, `512 KB`, `≥5`, and
  `512 – 2560`.
- **Column names.** The name, part-number, and URL columns are auto-detected even
  when they are not called exactly that, with a note showing what was picked.

## The ideal shape (what the examples use)

- One sheet of parts (full-spec rows), and optionally a second `Families` sheet of
  summary rows for product lines or series.
- A `category` column, used as the filter discriminator. This is optional. Without
  one, the catalogue runs filter-only, and the generator suggests columns you could
  use as the category.
- Any other columns are kept as-is and become candidate filters and compare-card
  rows.

## Overriding the guesses

Everything is a command-line flag, so you rarely need to edit
`scripts/generate-catalogue.ts`:

```bash
npm run generate:catalogue -- \
  --source catalogue/source/my-catalogue.xlsx \
  --out src/examples/water-pumps/data.ts \
  --parts-sheet "Product List" --category "Application" \
  --part-col "Model No." --family-col "Series" --url-col "Link"
```

Run `npm run generate:catalogue -- --help` for the full list.

> The shipped example `data.ts` files are hand-authored fictional samples. Running
> the generator overwrites the one you target.
