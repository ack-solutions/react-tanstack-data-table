# MUI TanStack Data Grid

[![npm](https://img.shields.io/npm/v/@ackplus/mui-tanstack-data-grid)](https://www.npmjs.com/package/@ackplus/mui-tanstack-data-grid)
[![CI](https://github.com/ack-solutions/react-tanstack-data-table/actions/workflows/ci.yml/badge.svg)](https://github.com/ack-solutions/react-tanstack-data-table/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@ackplus/mui-tanstack-data-grid)](LICENSE)

A lightweight, fully-featured React **data grid** built on the headless **TanStack Table** engine and
**MUI**. Every feature is free, and every part can be changed through props, slots, `slotProps`, the MUI
theme and locale text.

**[Live demos](https://ack-solutions.github.io/react-tanstack-data-table/docs/)** ·
**[Getting started](https://ack-solutions.github.io/react-tanstack-data-table/docs/getting-started)** ·
**[API](https://ack-solutions.github.io/react-tanstack-data-table/docs/api/props)** ·
**[Changelog](https://ack-solutions.github.io/react-tanstack-data-table/docs/changelog)** ·
**[npm](https://www.npmjs.com/package/@ackplus/mui-tanstack-data-grid)**

## Live demos

Every docs page runs a real grid you can try in the browser:

- **[Overview](https://ack-solutions.github.io/react-tanstack-data-table/docs/)**: the full grid with quick
  search, filter chips, selection and the bulk actions bar, pinning, expansion, export and the Layout
  control.
- **[Theme setup](https://ack-solutions.github.io/react-tanstack-data-table/docs/theming#section-variants)**:
  header, selection and bulk-bar variants, density, light / dark and any primary colour, with the theme
  config printed for you.
- **[Filter chips](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/filtering#active-filter-chips)**:
  applied filters as chips you edit in place, next to your page's own filters.
- **[Saving the layout](https://ack-solutions.github.io/react-tanstack-data-table/docs/resources/state#saving-the-layout-the-layout-control)**:
  auto or manual saving to a backend, including a failed save and Try again.
- More: [saved views](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/saved-views),
  [editing](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/editing),
  [row grouping](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/row-grouping),
  [pivoting](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/pivoting),
  [tree data](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/tree-data),
  [export](https://ack-solutions.github.io/react-tanstack-data-table/docs/features/export).

## Install

```bash
npm install @ackplus/mui-tanstack-data-grid @tanstack/react-table@9
```

Works with **MUI 7 and 9**, **React 18 / 19** and **TanStack Table 9**, on **Node 20+**. On MUI 5 or 6,
use `@ackplus/mui-tanstack-data-grid@1`.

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
      enableFilterChips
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

- **Data:** client-side or server-side (`onFetchData`), tree data, row grouping with aggregates, pivoting,
  virtualization.
- **Find:** quick search, per-type column filters with AND / OR, faceted options, active filter chips and
  your page's own filters.
- **Columns:** sort, resize, reorder, pin, show / hide, header menu, grouped headers, RTL.
- **Rows:** selection with a bulk actions bar, row pinning, expansion with detail panels, cell or row
  editing, clipboard copy, a list view.
- **Layout:** density, named views, and a Layout control that saves to the browser or your backend.
- **Theming:** section variants (header, selection, bulk bar), `--dt-*` tokens, `createDataTableTheme`,
  `styleOverrides`, `sx`, light / dark.
- **Export:** CSV, and Excel through the optional `xlsx` peer or your own writer.
- **Headless:** `useDataTable()` gives you the engine without the default UI.

See the [package README](packages/mui-tanstack-data-grid/README.md) for theming, Excel export and the
build details.

## Packages in this repo

| Package | Status |
| --- | --- |
| [`@ackplus/mui-tanstack-data-grid`](packages/mui-tanstack-data-grid) | **Current.** All new work happens here. |
| [`@ackplus/react-tanstack-data-table`](packages/react-tanstack-data-table) | Deprecated, no new features. Move with the [migration guide](https://ack-solutions.github.io/react-tanstack-data-table/docs/migration#from-ackplusreact-tanstack-data-table). |

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to set up the repo, and
[SECURITY.md](SECURITY.md) to report a vulnerability.

## Legal Disclaimer

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Important Notes:
1. This software is provided for general use and is not guaranteed to be suitable for any specific purpose
2. Users are responsible for ensuring the software meets their specific requirements
3. Users should perform their own security and compliance assessments
4. The authors make no representations or warranties about the software's fitness for any particular purpose
5. Users are responsible for any modifications they make to the software

## License

This project is licensed under the terms of the MIT license.
