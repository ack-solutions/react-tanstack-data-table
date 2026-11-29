// Generate the API reference pages from the TypeScript sources, so they can't drift.
//
//   node scripts/gen-api-docs.mjs          # write the pages
//   node scripts/gen-api-docs.mjs --check  # exit 1 if they're out of date (run by the tests)
//
//   src/types/api.types.ts    (DataTableApi)              -> docs-site/docs/api/api-ref.mdx
//   src/types/column.types.ts (DataTableColumnOptions) -> docs-site/docs/api/column-options.mdx
//
// Descriptions come from each member's doc comment (`/** … */`); signatures from its type.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ts = createRequire(import.meta.url)('typescript');

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = join(pkgDir, '../../docs-site/docs/api');
const check = process.argv.includes('--check');

const parse = (file) => {
    const path = join(pkgDir, file);
    return ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
};

/** The member's `/** … *\/` text, flattened to one line ({@link X} → `X`). */
function docOf(node) {
    const text = ts.getJSDocCommentsAndTags(node)
        .filter(ts.isJSDoc)
        .map((d) => (typeof d.comment === 'string' ? d.comment : ts.getTextOfJSDocComment(d.comment) ?? ''))
        .join(' ');
    return text.replace(/\{@link\s+([^}\s]+)\s*\}/g, '`$1`').replace(/\s+/g, ' ').trim();
}

const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
/** A table cell: `|` must be escaped even inside backticks (GFM splits on it). */
const cell = (s) => s.replace(/\|/g, '\\|');
const code = (s) => cell('`' + oneLine(s) + '`');

function findInterface(sf, name) {
    let found;
    const visit = (n) => {
        if (!found && ts.isInterfaceDeclaration(n) && n.name.text === name) found = n;
        ts.forEachChild(n, visit);
    };
    visit(sf);
    if (!found) throw new Error(`interface ${name} not found`);
    return found;
}

// ── apiRef ─────────────────────────────────────────────────────────────────────────────
function apiRefPage() {
    const api = findInterface(parse('src/types/api.types.ts'), 'DataTableApi');
    const sections = [];
    let total = 0;
    // Methods directly on the api (not in a namespace), e.g. `subscribe`.
    const topRows = [];
    for (const m of api.members) {
        if (!ts.isPropertySignature(m) || !m.type || ts.isTypeLiteralNode(m.type)) continue;
        topRows.push(`| \`${m.name.getText()}${m.questionToken ? '?' : ''}\` | ${code(m.type.getText())} | ${cell(docOf(m))} |`);
        total += 1;
    }
    for (const ns of api.members) {
        if (!ts.isPropertySignature(ns) || !ns.type || !ts.isTypeLiteralNode(ns.type)) continue;
        const name = ns.name.getText();
        const rows = [];
        for (const m of ns.type.members) {
            if (!ts.isPropertySignature(m) || !m.type) continue;
            const method = m.name.getText() + (m.questionToken ? '?' : '');
            rows.push(`| \`${method}\` | ${code(m.type.getText())} | ${cell(docOf(m))} |`);
            total += 1;
        }
        const intro = docOf(ns);
        sections.push(
            [`### \`${name}\``, intro ? `\n${intro}\n` : '', '| Method | Signature | Description |', '| --- | --- | --- |', ...rows].join('\n'),
        );
    }
    return `---
title: apiRef
sidebar_label: apiRef (imperative)
---

{/* GENERATED from packages/mui-tanstack-data-grid/src/types/api.types.ts by scripts/gen-api-docs.mjs.
    Edit the doc comments there, then run \`pnpm run docs:api\`. */}

# \`apiRef\` — imperative control

Pass a ref to get an imperative handle for everything the grid can do — custom toolbars, external buttons,
programmatic control. ${total} methods in ${sections.length} namespaces.

\`\`\`tsx
import { useRef } from 'react';
import { DataTable, type DataTableApi } from '@ackplus/mui-tanstack-data-grid';

function MyGrid() {
  const apiRef = useRef<DataTableApi<User> | null>(null);
  return (
    <>
      <button onClick={() => apiRef.current?.export.exportCSV()}>Export</button>
      <DataTable apiRef={apiRef} columns={columns} data={data} />
    </>
  );
}
\`\`\`

\`apiRef.current\` is set after the first render, so call it from effects and event handlers.
${topRows.length ? ['', '### Top level', '', '| Method | Signature | Description |', '| --- | --- | --- |', ...topRows, ''].join('\n') : ''}
${sections.join('\n\n')}
`;
}

// ── column options ─────────────────────────────────────────────────────────────────────
function columnOptionsPage() {
    const base = findInterface(parse('src/types/column.types.ts'), 'DataTableColumnOptions');
    const rows = base.members
        .filter((m) => ts.isPropertySignature(m) && m.type)
        .map((m) => `| \`${m.name.getText()}\` | ${code(m.type.getText())} | ${cell(docOf(m))} |`);
    return `---
title: Column options
sidebar_label: Column options
---

{/* GENERATED from packages/mui-tanstack-data-grid/src/types/column.types.ts by scripts/gen-api-docs.mjs.
    Edit the doc comments there, then run \`pnpm run docs:api\`. */}

# Column options

Columns are standard TanStack [\`ColumnDef\`](https://tanstack.com/table/latest/docs/guide/column-defs)s
(\`accessorKey\`, \`id\`, \`header\`, \`cell\`, \`size\`, \`minSize\`, \`maxSize\`, \`enableSorting\`,
\`enableResizing\`, …). The grid adds the ${rows.length} options below. Import \`ColumnDef\` from the grid
so these options are typed:

\`\`\`ts
import type { ColumnDef } from '@ackplus/mui-tanstack-data-grid';

const columns: ColumnDef<User, any>[] = [
  { accessorKey: 'age', header: 'Age', type: 'number', align: 'right', aggregation: 'avg' },
];
\`\`\`

| Option | Type | Description |
| --- | --- | --- |
${rows.join('\n')}
`;
}

let stale = false;
for (const [file, content] of [
    ['api-ref.mdx', apiRefPage()],
    ['column-options.mdx', columnOptionsPage()],
]) {
    const path = join(docsDir, file);
    let current = '';
    try {
        current = readFileSync(path, 'utf8');
    } catch {
        /* new file */
    }
    if (current === content) continue;
    if (check) {
        console.error(`docs-site/docs/api/${file} is out of date — run \`pnpm run docs:api\` in packages/mui-tanstack-data-grid.`);
        stale = true;
    } else {
        writeFileSync(path, content);
        console.log(`wrote docs-site/docs/api/${file}`);
    }
}
if (stale) process.exit(1);
