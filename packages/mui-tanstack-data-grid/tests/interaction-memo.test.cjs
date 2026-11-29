// Row memoisation: a row re-renders only when its inputs change. These guard both sides —
// the speed-up (ticking one checkbox re-renders one row) AND that no row ever goes stale
// when something it depends on changes (callbacks, columns, class names, props, state).
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, waitFor, cleanup, columnText } = h;
test.afterEach(() => cleanup());

const data = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `R${i + 1}`, age: i }));
const cellAt = (c, rowIndex, colId) => c.querySelectorAll(`[role="gridcell"][data-col-id="${colId}"]`)[rowIndex];

function mount(props) {
    const apiRef = React.createRef();
    const base = { apiRef, data };
    const r = render(React.createElement(DataTable, { ...base, ...props }));
    return { ...r, api: () => apiRef.current, update: (next) => r.rerender(React.createElement(DataTable, { ...base, ...next })) };
}

test('ticking one checkbox re-renders only that row', () => {
    let renders = 0;
    const columns = Array.from({ length: 5 }, (_, c) => ({
        id: `c${c}`, header: `C${c}`, accessorFn: (r) => r.age * c,
        cell: (ctx) => { renders += 1; return ctx.getValue(); },
    }));
    const r = mount({ columns, enableRowSelection: true });
    renders = 0;
    fireEvent.click(r.getAllByRole('checkbox', { name: 'Select row' })[3]);
    assert.equal(renders, 5, `expected one row (5 cells), got ${renders} cell renders`);
});

test('a new onRowClick is used by rows that did not re-render', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const seen = [];
    const r = mount({ columns, onRowClick: () => seen.push('old') });
    r.update({ columns, onRowClick: () => seen.push('new') });
    fireEvent.click(cellAt(r.container, 0, 'name'));
    assert.deepEqual(seen, ['new']);
});

test('a new processRowUpdate is used when an edit is committed', async () => {
    const columns = [{ accessorKey: 'name', header: 'Name', editable: true }];
    const seen = [];
    const r = mount({ columns, processRowUpdate: (row) => { seen.push('old'); return row; } });
    r.update({ columns, processRowUpdate: (row) => { seen.push('new'); return row; } });
    fireEvent.doubleClick(cellAt(r.container, 0, 'name'));
    const input = await waitFor(() => r.getByRole('textbox'));
    fireEvent.change(input, { target: { value: 'X' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => assert.deepEqual(seen, ['new']));
});

test('a new getRowClassName / getCellClassName applies to every row', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const r = mount({ columns, getRowClassName: () => 'old-row', getCellClassName: () => 'old-cell' });
    r.update({ columns, getRowClassName: () => 'new-row', getCellClassName: () => 'new-cell' });
    assert.equal(r.container.querySelectorAll('.old-row, .old-cell').length, 0);
    assert.equal(r.container.querySelectorAll('[role="row"].new-row').length, 30, 'all 30 rows (no pagination)');
});

test('new column definitions re-render the cells', () => {
    const r = mount({ columns: [{ accessorKey: 'name', header: 'Name', cell: (c) => `a:${c.getValue()}` }] });
    assert.equal(columnText(r.container, 'name')[0], 'a:R1');
    r.update({ columns: [{ accessorKey: 'name', header: 'Name', cell: (c) => `b:${c.getValue()}` }] });
    assert.equal(columnText(r.container, 'name')[0], 'b:R1');
});

test('hiding a column, sorting, and paging update the rows', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'age', header: 'Age' }];
    const r = mount({ columns, enableColumnVisibility: true, enableSorting: true, enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 10 } } });
    act(() => r.api().columnVisibility.hideColumn('age'));
    assert.equal(r.container.querySelectorAll('[role="gridcell"][data-col-id="age"]').length, 0);
    act(() => r.api().sorting.sortColumn('name', 'desc'));
    assert.equal(columnText(r.container, 'name')[0], 'R30'); // TanStack's alphanumeric sort: R30 > R9
    act(() => r.api().pagination.nextPage());
    assert.equal(columnText(r.container, 'name').length, 10);
});

test('striped and hover props re-render the rows', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const r = mount({ columns, striped: false });
    // Emotion inserts rules through the CSSOM (no <style> text), so read the sheets.
    const stripeRule = () => [...document.styleSheets].some((ss) => [...ss.cssRules].some((rule) => rule.cssText.includes('var(--dt-row-bg-stripe)')));
    assert.equal(stripeRule(), false);
    r.update({ columns, striped: true });
    assert.equal(stripeRule(), true);
});

test('expanding a row shows its detail panel', async () => {
    const r = mount({
        columns: [{ accessorKey: 'name', header: 'Name' }],
        enableRowExpansion: true,
        renderDetailPanel: (row) => React.createElement('div', { 'data-detail': row.id }, `Detail ${row.original.name}`),
    });
    fireEvent.click(r.getAllByRole('button', { name: 'Expand row' })[1]);
    await waitFor(() => r.getByText('Detail R2'));
});

test('localeText changes reach the rows', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const r = mount({ columns, enableRowSelection: true });
    r.update({ columns, enableRowSelection: true, localeText: { selectRow: 'Pick row' } });
    assert.equal(r.getAllByRole('checkbox', { name: 'Pick row' }).length, 30);
});

test('pinned rows still update (they render through the same path)', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const r = mount({ columns, enableRowPinning: true, enableRowSelection: true, initialState: { rowPinning: { top: ['5'] } } });
    const pinnedBox = () => r.container.querySelector('[class*="pinnedTopBand"] input[type="checkbox"]');
    assert.ok(pinnedBox(), 'row 5 is pinned to the top band');
    fireEvent.click(pinnedBox());
    assert.equal(pinnedBox().checked, true);
});
