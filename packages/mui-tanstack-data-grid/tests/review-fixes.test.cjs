// Regression tests for the fixes from the v1.25 code review (GitHub issue #9): page-mode
// select-all, selectability across pages, client filter matching, the old prop names that
// were silently ignored, and the checkbox accessible names.
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { constructTable, tableFeatures, rowPaginationFeature, createPaginatedRowModel } = require('@tanstack/react-table');
// A bare (non-React) TanStack table needs a reactivity layer; table-core ships one. It's a
// dependency of @tanstack/react-table, so resolve it from there (pnpm doesn't hoist it).
const { storeReactivityBindings } = require('node:module').createRequire(require.resolve('@tanstack/react-table'))(
    '@tanstack/table-core/store-reactivity-bindings',
);
const coreReactivityFeature = storeReactivityBindings();
const { SelectionFeature, matchesCustomColumnFilters } = require('../dist/esm/features/index.js');
const { DataTable } = require('../dist/esm/index.js');

// ── A real TanStack (v9) table with the grid's selection feature, paged 2 rows per page ──
// State lives in the table's own atoms (uncontrolled); paging goes through TanStack's API.
function makeTable({ selectMode = 'page', isRowSelectable } = {}) {
    const data = [1, 2, 3, 4, 5].map((id) => ({ id, name: `R${id}` }));
    const table = constructTable({
        features: tableFeatures({ coreReactivityFeature, rowPaginationFeature, paginatedRowModel: createPaginatedRowModel(), gridSelectionFeature: SelectionFeature }),
        data,
        columns: [{ accessorKey: 'name' }],
        getRowId: (r) => String(r.id),
        initialState: { pagination: { pageIndex: 0, pageSize: 2 } },
        enableAdvanceSelection: true,
        selectMode,
        isRowSelectable,
    });
    return {
        table,
        goToPage: (pageIndex) => table.setPageIndex(pageIndex),
        ids: () => [...table.atoms.selectionState.get().ids].sort(),
    };
}

test('page mode: the header checkbox adds this page and keeps rows picked on other pages', () => {
    const { table, goToPage, ids } = makeTable();
    table.selectRow('1'); // page 1
    goToPage(1); // page 2 = rows 3, 4
    table.toggleAllRowsSelected();
    assert.deepEqual(ids(), ['1', '3', '4'], 'row 1 survives (it used to be replaced by this page)');
    table.toggleAllRowsSelected(); // all of this page selected → untick removes only this page
    assert.deepEqual(ids(), ['1'], 'unticking clears this page only (it used to clear everything)');
});

test('page mode: selectAll() adds; deselectAll() still clears every page', () => {
    const { table, goToPage, ids } = makeTable();
    table.selectRow('5');
    table.selectAll(); // page 1
    assert.deepEqual(ids(), ['1', '2', '5']);
    goToPage(1);
    table.deselectAll();
    assert.deepEqual(ids(), [], 'the bulk bar "Clear" clears everything');
});

test("page mode: the header's half-checked state reflects the current page only", () => {
    const { table, goToPage } = makeTable();
    table.selectRow('1');
    assert.equal(table.getIsSomePageRowsSelected(), true);
    goToPage(1);
    assert.equal(table.getIsSomePageRowsSelected(), false, 'a selection on page 1 does not half-check page 2');
    assert.equal(table.getIsSomeRowsSelected(), true, 'the overall flag is unchanged');
});

test('all mode still selects everything / clears everything', () => {
    const { table } = makeTable({ selectMode: 'all' });
    table.toggleAllRowsSelected();
    assert.equal(table.getSelectionState().type, 'exclude');
    assert.deepEqual(table.getSelectionState().ids, []);
    assert.equal(table.getIsRowSelected('5'), true);
    table.toggleAllRowsSelected();
    assert.equal(table.getSelectionState().type, 'include');
    assert.equal(table.getIsRowSelected('5'), false);
});

test('isRowSelectable: a row on another page can be selected through the API', () => {
    const { table, ids } = makeTable({ isRowSelectable: ({ row }) => row.id !== 2 });
    table.selectRow('5'); // page 3 — used to be refused (only the current page was searched)
    table.selectRow('2'); // not selectable
    assert.deepEqual(ids(), ['5']);
    assert.equal(table.canSelectRow('missing'), false);
});

test('getIsRowSelected / getSelectedRows agree with the ids (Set lookup)', () => {
    const { table } = makeTable();
    table.selectRow('2');
    table.selectRow('4');
    assert.equal(table.getIsRowSelected('2'), true);
    assert.equal(table.getIsRowSelected('3'), false);
    assert.deepEqual(table.getSelectedRows().map((r) => r.id), ['2', '4']);
    table.deselectRow('2');
    assert.equal(table.getIsRowSelected('2'), false, 'the cached Set refreshes when ids change');
});

// ── Client filter matching ────────────────────────────────────────────────────────────
function rowsFor(columns, data) {
    const table = constructTable({ features: tableFeatures({ coreReactivityFeature }), data, columns });
    return table.getCoreRowModel().rows;
}
const match = (row, columnId, operator, value) => matchesCustomColumnFilters(row, [{ id: 'f', columnId, operator, value }]);

test('number filters: empty cells are not 0, and an empty filter value is not 0', () => {
    const [empty, zero, three] = rowsFor([{ accessorKey: 'age', type: 'number' }], [{ age: null }, { age: 0 }, { age: 3 }]);
    assert.equal(match(empty, 'age', 'lessThan', 5), false, 'an empty cell is not < 5');
    assert.equal(match(three, 'age', 'lessThan', 5), true);
    assert.equal(match(empty, 'age', 'equals', 0), false, 'an empty cell does not equal 0');
    assert.equal(match(zero, 'age', 'equals', 0), true);
    assert.equal(match(empty, 'age', 'notEquals', 0), true, 'an empty cell IS not-equal to 0');
    assert.equal(match(zero, 'age', 'greaterThan', ''), false, 'no value → the rule matches nothing (like between)');
    assert.equal(match(zero, 'age', 'between', { from: '', to: '' }), false, 'between unchanged');
});

test('text filters: empty cells are not the word "null"; equals is case-insensitive', () => {
    const [nil, admin, num] = rowsFor([{ accessorKey: 'v' }], [{ v: null }, { v: 'Admin' }, { v: 5 }]);
    assert.equal(match(nil, 'v', 'contains', 'nu'), false, 'used to match "null"');
    assert.equal(match(nil, 'v', 'notContains', 'nu'), true);
    assert.equal(match(admin, 'v', 'equals', 'admin'), true, 'case-insensitive, like contains');
    assert.equal(match(admin, 'v', 'notEquals', 'ADMIN'), false);
    assert.equal(match(num, 'v', 'equals', '5'), true, 'a number in a text column equals the typed value');
    assert.equal(match(nil, 'v', 'isEmpty'), true, 'isEmpty unchanged');
});

test('select filters compare option strings with number/boolean cell values', () => {
    const [one, yes] = rowsFor([{ accessorKey: 'v', type: 'select' }], [{ v: 1 }, { v: true }]);
    assert.equal(match(one, 'v', 'in', ['1', '2']), true);
    assert.equal(match(one, 'v', 'notIn', ['1']), false);
    assert.equal(match(yes, 'v', 'equals', 'true'), true);
    assert.equal(match(one, 'v', 'in', []), false, 'empty "in" unchanged');
});

test('AND / OR still combine rules', () => {
    const [row] = rowsFor([{ accessorKey: 'a' }, { accessorKey: 'b' }], [{ a: 'x', b: 'y' }]);
    const rules = [{ id: '1', columnId: 'a', operator: 'equals', value: 'x' }, { id: '2', columnId: 'b', operator: 'equals', value: 'nope' }];
    assert.equal(matchesCustomColumnFilters(row, rules, 'AND'), false);
    assert.equal(matchesCustomColumnFilters(row, rules, 'OR'), true);
});

// ── Old prop names that used to be ignored ────────────────────────────────────────────
const columns = [{ accessorKey: 'name', header: 'Name' }];
const data = [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }];
const render = (props) => renderToStaticMarkup(React.createElement(DataTable, { columns, data, ...props }));

test('enableStripes → striped', () => {
    assert.match(render({ enableStripes: true }), /--dt-row-bg:var\(--dt-row-bg-stripe\)/);
    assert.doesNotMatch(render({}), /--dt-row-bg:var\(--dt-row-bg-stripe\)/);
    assert.doesNotMatch(render({ enableStripes: true, striped: false }), /--dt-row-bg-stripe\)/, 'the new name wins');
});

test('enableHover={false} → hover={false}', () => {
    const rowHover = /:hover\{--dt-row-bg:var\(--dt-row-bg-hover\)/;
    assert.match(render({}), rowHover, 'hover is on by default');
    assert.doesNotMatch(render({ enableHover: false }), rowHover);
});

test('enableTableSizeControl → the density control shows', () => {
    assert.doesNotMatch(render({}), /aria-label="Density"/, 'baseline: no density control');
    assert.match(render({ enableTableSizeControl: true }), /aria-label="Density"/);
});

test('renderSubComponent → renderDetailPanel', () => {
    const detail = () => React.createElement('b', null, 'DETAIL_OK');
    assert.match(render({ enableExpanding: true, renderSubComponent: detail, initialState: { expanded: true } }), /DETAIL_OK/);
});

test('bulkActions → renderBulkActions', () => {
    const html = render({
        enableRowSelection: true, enableBulkActions: true,
        initialState: { selectionState: { ids: ['1'], type: 'include' } },
        bulkActions: () => React.createElement('b', null, 'BULK_OK'),
    });
    assert.match(html, /BULK_OK/);
});

// ── Accessibility ─────────────────────────────────────────────────────────────────────
test('selection checkboxes have accessible names (localizable)', () => {
    const html = render({ enableRowSelection: true });
    assert.match(html, /aria-label="Select all rows"/);
    assert.match(html, /aria-label="Select row"/);
    const fr = render({ enableRowSelection: true, localeText: { selectRow: 'Sélectionner', selectAllRows: 'Tout sélectionner' } });
    assert.match(fr, /aria-label="Tout sélectionner"/);
    assert.match(fr, /aria-label="Sélectionner"/);
});

// ── Cell content: static styles, same output ──────────────────────────────────────────
test('cell content keeps wrap + alignment via data attributes', () => {
    const html = renderToStaticMarkup(React.createElement(DataTable, {
        data,
        columns: [{ accessorKey: 'name', header: 'Name', wrapText: true, align: 'right' }],
    }));
    assert.match(html, /<span[^>]*data-cell-content[^>]*data-wrap="true"[^>]*data-align="end"/);
});
