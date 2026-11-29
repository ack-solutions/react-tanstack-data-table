# Contributing

This monorepo holds **`@ackplus/mui-tanstack-data-grid`** (`packages/mui-tanstack-data-grid`, the
active package), its docs site (`docs-site`), a demo app (`apps/example`), and the deprecated
**`@ackplus/react-tanstack-data-table`** (`packages/react-tanstack-data-table`).

## Setup

```bash
pnpm install                      # workspace (Node 22, pnpm 9 — see packageManager in package.json)
npm --prefix docs-site ci         # the docs site has its own lockfile (not in the pnpm workspace)
```

## Working on the grid

```bash
cd packages/mui-tanstack-data-grid
pnpm run lint                     # strict type-check of src
pnpm test                         # build + the node test suite (tests run against dist/)
pnpm run typecheck:consumer       # the published .d.ts, checked like an app (skipLibCheck off)
node scripts/compat-test.mjs 9 19 # the suite against another MUI + React major (5/6/7/9, 18/19)
```

- **Tests run against the build** (`dist/`), so `pnpm test` builds first. The docs site imports the
  built package too: rebuild before previewing docs changes.
- **Interaction tests** (`tests/interaction-*.test.cjs`) render the grid in a real DOM (happy-dom +
  Testing Library) and click, type and press keys: require `tests/helpers/dom.cjs` first. Server-rendering
  tests (`renderToStaticMarkup`) cover markup; anything with a click, an effect or async data belongs in an
  interaction test.
- **Rows are memoised** (`MemoRow` in `grid-view.tsx`): a row re-renders only when an entry of its deps
  changes. If you make a row read something new, add it to `globalRowDeps` (affects every row) or the
  per-row deps, and route new event handlers through `live` — `tests/interaction-memo.test.cjs` guards this.
- **The demo app** (`pnpm dev` at the root) aliases the grid's `src`, so edits hot-reload there.
- **MUI versions.** 2.x supports MUI 7 and 9 (MUI 5/6 have no `exports` map, so an ESM-only package
  can't import them under Node's ESM loader; those apps use 1.x). MUI 9 removed the old
  inner-element props (`inputProps`, `InputProps`, …), so pass them through `src/utils/mui-compat.ts`,
  never directly. CI runs the suite against every major.
- **TanStack Table 9.** All features and row models are registered once in
  `src/core/grid-features.ts` (`useTable` fixes them at creation); turn behaviour on and off with
  options or controlled state, never by leaving a feature out. Type tables, rows and columns with
  `TableOf<T>` / `RowOf<T>` / `ColumnOf<T>` (bound to the grid's features). v9 state lives in atoms;
  `table.getState()` comes from `features/compat.feature.ts` and maps column pinning back to
  `left` / `right` (v9 says `start` / `end`). A fresh `[]` / `{}` passed as state on every render
  breaks row memoisation: use a module-level constant or `useMemo`. Aggregations are definitions
  (`{ aggregate(context) }`), not bare functions.
- **Icons.** Import `@mui/icons-material` per path (`@mui/icons-material/Search`), never from the
  barrel; `tests/no-barrel-icons.test.cjs` enforces it.
- **API reference.** `docs-site/docs/api/api-ref.mdx` and `docs-site/docs/api/column-options.mdx` are
  generated from the types: run `pnpm run docs:api` after changing `src/types/api.types.ts` or
  `src/types/column.types.ts` (a test fails while they're out of date).
- **Docs admonitions** use the bracket form: `:::tip[Title]` (the space form renders as plain text).

## Pull requests

CI (`.github/workflows/ci.yml`) runs lint, tests, the consumer type-check on TypeScript 5.8 and 7, the
suite against MUI 7 and 9 (React 18 and 19), and the docs + demo builds. Add a changelog entry under a new version in
`docs-site/docs/changelog.mdx` for anything user-visible.

## Releasing

1. Bump `version` in `packages/mui-tanstack-data-grid/package.json` and add the changelog entry.
2. Merge to `main` (this also redeploys the docs + demo via `pages.yml`).
3. Push a tag `mui-tanstack-data-grid@<version>`. `.github/workflows/release.yml` lints, tests,
   builds, publishes to npm with provenance, and creates a GitHub Release whose notes are that
   version's changelog section.

Publishing authenticates with the **ack-solutions organization** secret `NPM_TOKEN`. Don't add a
repository-level `NPM_TOKEN`: it shadows the org secret and publishing fails with `E404`. To move to
token-free npm trusted publishing, see the comment at the top of `release.yml`.
