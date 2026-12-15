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
    const r = mount({ columns, striped: false, hover: true });
    const rows = () => [...r.container.querySelectorAll('[role="row"][aria-rowindex]')].filter((row) => row.querySelector('[role="gridcell"]'));
    assert.equal(rows().filter((row) => row.hasAttribute('data-stripe')).length, 0);
    assert.equal(rows().filter((row) => row.hasAttribute('data-hover')).length, 30);
    r.update({ columns, striped: true, hover: false });
    assert.equal(rows().filter((row) => row.hasAttribute('data-stripe')).length, 15, 'every odd row is striped');
    assert.equal(rows().filter((row) => row.hasAttribute('data-hover')).length, 0);
});

test('inline slots / slotProps with the same content do not re-render the rows', () => {
    let renders = 0;
    const columns = [{ id: 'n', header: 'N', accessorKey: 'name', cell: (c) => { renders += 1; return c.getValue(); } }];
    const props = () => ({ columns, slotProps: { cell: { sx: { color: 'inherit' }, 'data-x': '1' } }, slots: {} });
    const r = mount(props());
    renders = 0;
    r.update(props());
    assert.equal(renders, 0, 'structurally equal inline objects keep the rows memoised');
});

test('a real change to slots / slotProps still re-renders the rows', () => {
    const columns = [{ accessorKey: 'name', header: 'Name' }];
    const r = mount({ columns, slotProps: { cell: { 'data-v': 'a' } } });
    const cell = () => cellAt(r.container, 0, 'name');
    assert.equal(cell().getAttribute('data-v'), 'a');
    r.update({ columns, slotProps: { cell: { 'data-v': 'b' } } });
    assert.equal(cell().getAttribute('data-v'), 'b', 'a new slotProps value reaches every row');
    const Cell = React.forwardRef((p, ref) => React.createElement('div', { ...p, ref, 'data-custom': 'yes' }));
    r.update({ columns, slotProps: { cell: { 'data-v': 'b' } }, slots: { cell: Cell } });
    assert.equal(cell().getAttribute('data-custom'), 'yes', 'a new slots.cell component reaches every row');
    const onClick = () => {};
    r.update({ columns, slotProps: { cell: { 'data-v': 'b', onClick } }, slots: { cell: Cell } });
    r.update({ columns, slotProps: { cell: { 'data-v': 'b', onClick: () => {} } }, slots: { cell: Cell } });
    assert.equal(cell().getAttribute('data-v'), 'b');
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

test('new data and a theme change still reach the memoised rows', () => {
    const { ThemeProvider, createTheme, useTheme } = require(require.resolve('@mui/material/styles', { paths: [process.cwd()] }));
    const ThemedCell = () => React.createElement('span', { 'data-primary': useTheme().palette.primary.main });
    const columns = [{ accessorKey: 'name', header: 'Name' }, { id: 't', header: 'T', cell: () => React.createElement(ThemedCell) }];
    const el = (theme, rows) => React.createElement(ThemeProvider, { theme }, React.createElement(DataTable, { columns, data: rows }));
    const r = render(el(createTheme(), data));
    const first = () => r.container.querySelector('[role="gridcell"][data-col-id="name"]').textContent;
    const primary = () => r.container.querySelector('[data-primary]').getAttribute('data-primary');
    assert.equal(first(), 'R1');
    r.rerender(el(createTheme(), data.map((d) => ({ ...d, name: `${d.name}!` }))));
    assert.equal(first(), 'R1!', 'new data reaches the rows');
    r.rerender(el(createTheme({ palette: { primary: { main: '#ff0000' } } }), data.map((d) => ({ ...d, name: `${d.name}!` }))));
    assert.equal(primary(), '#ff0000', 'a theme change reaches the cells');
});
