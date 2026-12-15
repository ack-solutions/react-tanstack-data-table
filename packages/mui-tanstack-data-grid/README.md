# @ackplus/mui-tanstack-data-grid

[![npm](https://img.shields.io/npm/v/@ackplus/mui-tanstack-data-grid)](https://www.npmjs.com/package/@ackplus/mui-tanstack-data-grid)
[![license](https://img.shields.io/npm/l/@ackplus/mui-tanstack-data-grid)](https://github.com/ack-solutions/react-tanstack-data-table/blob/main/LICENSE)

A lightweight, fully-featured React **data grid** built on the headless **TanStack Table** engine and
**MUI**. Every feature is free, and every part can be changed through props, slots, `slotProps`, the MUI
theme and locale text.

**[Live demos](https://ack-solutions.github.io/react-tanstack-data-table/docs/)** ·
**[Docs](https://ack-solutions.github.io/react-tanstack-data-table/docs/getting-started)** ·
**[API](https://ack-solutions.github.io/react-tanstack-data-table/docs/api/props)** ·
**[Changelog](https://ack-solutions.github.io/react-tanstack-data-table/docs/changelog)** ·
**[Migration](https://ack-solutions.github.io/react-tanstack-data-table/docs/migration)**

> Successor to **`@ackplus/react-tanstack-data-table`** (deprecated): same repo, rebuilt architecture,
> new name. See the [migration guide](https://ack-solutions.github.io/react-tanstack-data-table/docs/migration#from-ackplusreact-tanstack-data-table).

## Live demos

Every docs page runs a real grid you can try in the browser:

| Try it | What it shows |
| --- | --- |
| [Overview](https://ack-solutions.github.io/react-tanstack-data-table/docs/) | The full grid: search, filter chips, selection with bulk actions, pinning, expansion, export, the Layout control |
| [Theme setup](https://ack-solutions.github.io/react-tanstack-data-table/docs/theming#section-variants) | Header, selection and bulk-bar variants, density, light / dark, any primary colour |
| [Filter chips](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/filtering#active-filter-chips) | Active filters as chips, edited in place, plus your page's own filters |
| [Saving the layout](https://ack-solutions.github.io/react-tanstack-data-table/docs/resources/state#saving-the-layout-the-layout-control) | Auto / manual save to a backend, with save failures and Try again |
| [Saved views](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/saved-views) | Named layouts the user can save, switch and update |
| [Editing](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/editing) · [Row grouping](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/row-grouping) · [Pivoting](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/pivoting) · [Tree data](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/tree-data) · [Export](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/export) | Cell and row editing, grouping with aggregates, pivot tables, nested rows, CSV / Excel |

## Install

```bash
npm install @ackplus/mui-tanstack-data-grid @tanstack/react-table@9
```

Peers you most likely have already: `@mui/material`, `@mui/icons-material`, `@emotion/react`,
`@emotion/styled`, `react`, `react-dom`.

Works with **MUI 7 and 9** (Material UI has no v8), **React 18 / 19** and **TanStack Table 9**; needs
**Node 20+**. CI tests every combination. On MUI 5 or 6, use 1.x (`@ackplus/mui-tanstack-data-grid@1`);
see the [1.x → 2.0 migration guide](https://ack-solutions.github.io/react-tanstack-data-table/docs/migration#from-1x-to-20).

## Quick start

```tsx
import { DataTable } from '@ackplus/mui-tanstack-data-grid';
import type { ColumnDef } from '@ackplus/mui-tanstack-data-grid';

interface User { id: number; name: string; email: string; status: 'active' | 'invited' }

const columns: ColumnDef<User, any>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'email', header: 'Email' },
  {
    accessorKey: 'status',
    header: 'Status',
    type: 'select',
    options: [{ value: 'active', label: 'Active' }, { value: 'invited', label: 'Invited' }],
  },
];

export function UsersGrid({ rows }: { rows: User[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      stateKey="users"          // remembers the layout and query across reloads
      enableSorting
      enableColumnFilter
      enableFilterChips         // applied filters as chips under the toolbar
      enableRowSelection
      enableBulkActions
      enableColumnVisibility
      enableExport
      enablePagination
    />
  );
}
```

## Features

- **Data:** client-side or server-side (`dataMode="server"` + `onFetchData`, one request per user action),
  tree data, row grouping with aggregates, pivoting, virtualization for large data.
- **Find:** quick search (a visible field, debounced on local data), per-type column filters with AND / OR,
  faceted select options, **active filter chips** and your page's own filters in the same strip.
- **Columns:** sorting, resizing, reordering, pinning left / right, show / hide, per-column header menu,
  grouped headers, RTL.
- **Rows:** selection with a bulk actions bar, row pinning, expansion with detail panels, cell or whole-row
  editing, clipboard copy, a list view.
- **Layout:** density, saved / named views, and a **Layout control** that saves one layout to the browser or
  your backend (auto or manual save, with save status and failures handled).
- **Export:** CSV, and Excel through the optional `xlsx` peer or your own writer.
- **Headless:** `useDataTable()` gives you the engine without the default UI.

## Theming

The grid inherits your MUI theme. Pick a look with **section variants**, then override anything:

```tsx
import { createTheme } from '@mui/material/styles';
import { createDataTableTheme } from '@ackplus/mui-tanstack-data-grid';

const theme = createTheme(
  createDataTableTheme({ variants: { header: 'tinted', selection: 'tint', bulkBar: 'solid' } }),
);
```

| Level | Use |
| --- | --- |
| Theme | `createDataTableTheme`, `palette.tanstackDataGrid`, `components.MuiTanstackDataGrid` (`defaultProps`, `styleOverrides`) |
| Tokens | `--dt-*` CSS variables (row height, borders, header, selection, bulk bar…) |
| One grid | `variants`, `sx`, `slots` / `slotProps`, `localeText` |

A token you set through `styleOverrides`, `sx` or `slotProps.root.style` always wins over the defaults,
density and variants. To keep the 2.0 look, see
[Restore the 2.0 look](https://ack-solutions.github.io/react-tanstack-data-table/docs/theming#restore-the-20-look).

## Excel export: the optional `xlsx` peer, or your own writer

**CSV export needs nothing extra.** For Excel (`.xlsx`) export, pick one:

**1. Install the `xlsx` (SheetJS) peer.** It's optional and loads only when an Excel export runs.
SheetJS stopped publishing to npm at `0.18.5`, which has two high-severity advisories
(GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9) with no npm fix. The fixed builds are on SheetJS's CDN,
so install from there:

```bash
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```

The peer range is `>=0.18.5`, so the CDN builds satisfy it without a peer warning.

**2. Pass your own writer** with `exportExcelWriter` (for example one built on `exceljs`). The grid
then never loads `xlsx`, and you don't need it installed:

```tsx
<DataTable
  exportExcelWriter={async (records, { sheetName }) => {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName);
    sheet.columns = Object.keys(records[0] ?? {}).map((header) => ({ header, key: header }));
    sheet.addRows(records);
    return workbook.xlsx.writeBuffer();
  }}
  /* ... */
/>
```

Triggering an Excel export with neither throws a clear _"install the `xlsx` peer, or export to
CSV"_ error (CSV keeps working). **Please don't move `xlsx` back into `dependencies`** — that would
put the npm `0.18.5` advisories on every consumer, including ones that never export a spreadsheet.

## Module formats & build

Since 2.0 the package is **ESM-only** (like TanStack Table 9), tree-shakeable, with types:

| Resolved via | Path | Used by |
| --- | --- | --- |
| `exports.default` + `module` | `dist/esm/index.js` | bundlers (Vite, webpack, Rollup, esbuild, Next.js) and Node's ESM loader |
| `exports.types` + `types` | `dist/types/index.d.ts` | TypeScript |

The package is `"type": "module"` and carries `"sideEffects": false`. Node 20.19+ / 22.12+ can also
`require()` it (require of ESM).

### How the build works

`pnpm build` runs two `tsc` passes plus a finalize step:

```bash
tsc -p tsconfig.esm.json     # -> dist/esm   (module: ES2020)
tsc -p tsconfig.types.json   # -> dist/types (.d.ts)
node scripts/finalize-dist.mjs
```

`finalize-dist.mjs` adds `.js` / `/index.js` to every relative import in `dist/esm` (strict ESM
resolvers — Node, webpack 5, Next.js — need fully specified paths) and writes
`dist/esm/package.json` → `{ "type": "module", "sideEffects": false }`.

> **Gotcha — that marker must repeat `"sideEffects": false`.** Bundlers resolve `sideEffects` from the
> *closest* `package.json` to a module file. They hit `dist/esm/package.json` first; if it omits the flag
> they fall back to the default ("has side effects"), shadowing the root flag and **silently disabling
> tree-shaking**. (Verified: with the flag, importing one helper bundles to ~227 B; without it, ~6 KB of
> `styled()` calls and icon imports leak in.)

### Icon rule — don't regress

Import MUI icons **per-path only**:

```ts
import Search from '@mui/icons-material/Search';      // ✅ tree-shakeable
import { Search } from '@mui/icons-material';         // ❌ pulls the whole barrel (~2,100 icons)
```

The barrel would force every consumer to bundle the full icon set. Expose icons as [`slots`](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/toolbar#custom-icons)
so consumers can swap in their own. The repo has no ESLint config, so the rule is enforced by a test —
`tests/no-barrel-icons.test.cjs` fails the build if a bare `@mui/icons-material` import reappears.

## License

MIT. Issues and contributions: [GitHub](https://github.com/ack-solutions/react-tanstack-data-table).
