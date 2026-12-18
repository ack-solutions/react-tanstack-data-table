// Totals from the server in the summary row, Reset in the Columns panel putting widths back, and
// columns that step aside when the grid is narrower than their `minGridWidth`.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, cleanup } = h;
const { GridColumnsPanel, GridFilterPanel } = require('../dist/esm/index.js');
test.afterEach(() => cleanup());

const data = [
    { id: 1, name: 'Ada', city: 'London', total: 10 },
    { id: 2, name: 'Linus', city: 'Helsinki', total: 20 },
];
const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'city', header: 'City' },
    { accessorKey: 'total', header: 'Total', align: 'right', aggregation: 'sum' },
];

function mount(props = {}) {
    const apiRef = React.createRef();
    const el = (p) => React.createElement(React.Fragment, null,
        React.createElement('aside', { 'data-testid': 'side' }, React.createElement(GridColumnsPanel, { apiRef })),
        React.createElement(DataTable, { apiRef, columns, data, enableColumnVisibility: true, ...p }));
    const r = render(el(props));
    return { ...r, api: () => apiRef.current, side: () => r.getByTestId('side'), update: (p) => r.rerender(el({ ...props, ...p })) };
}
const summary = (c) => c.querySelector('[data-summary-row]');
const cell = (c, id) => summary(c)?.querySelector(`[data-col-id="${id}"]`);
const headers = (c) => [...c.querySelectorAll('[role="columnheader"]')].map((x) => x.getAttribute('data-col-id'));

// ── Totals from the server ─────────────────────────────────────────────────────────

test('server totals: the label under the first data column, each figure under its own', () => {
    const r = mount({ dataMode: 'server', rowCount: 29, serverTotals: { label: 'Total of 29 invoices', values: { total: '₹4,12,600' } } });
    assert.ok(summary(r.container), 'the summary row is shown in server mode');
    assert.equal(cell(r.container, 'name').textContent, 'Total of 29 invoices');
    assert.equal(cell(r.container, 'total').textContent, '₹4,12,600', 'the server figure, not a sum of the page (30)');
    assert.equal(cell(r.container, 'city').textContent, '', 'a column with no total is empty');
});

test('server totals: while loading only the figures are grey; on error the label says so and no figure', () => {
    const r = mount({ dataMode: 'server', rowCount: 29, serverTotals: { label: 'Total of 29 invoices', values: { total: undefined }, loading: true } });
    assert.equal(cell(r.container, 'name').textContent, 'Total of 29 invoices', 'the label stays');
    assert.ok(cell(r.container, 'total').querySelector('.MuiSkeleton-root'), 'the figure is a grey bar');
    r.update({ serverTotals: { label: 'Total of 29 invoices', values: { total: '₹4,12,600' }, error: "Couldn't load the totals" } });
    assert.equal(cell(r.container, 'name').textContent, "Couldn't load the totals");
    assert.ok(cell(r.container, 'name').querySelector('[data-summary-error]'));
    assert.equal(cell(r.container, 'total').textContent, '', 'no figure that might be wrong');
});

test('without serverTotals nothing changes: server mode has no summary row, client mode adds up', () => {
    const server = mount({ dataMode: 'server', rowCount: 29, enableAggregation: true });
    assert.equal(summary(server.container), null);
    cleanup();
    const client = mount({ enableAggregation: true });
    assert.equal(cell(client.container, 'total').textContent, (30).toLocaleString());
});

// ── Reset puts widths back ────────────────────────────────────────────────────────

test('Reset in the Columns panel also puts the widths back', () => {
    const r = mount({ enableColumnResizing: true });
    act(() => r.api().columnResizing.resizeColumn('city', 333));
    assert.equal(r.api().table.getTable().getState().columnSizing.city, 333);
    const L = r.api().state.getLocaleText();
    const reset = [...r.side().querySelectorAll('button')].find((b) => b.textContent === L.columnsReset);
    fireEvent.click(reset);
    assert.equal(r.api().table.getTable().getState().columnSizing.city, undefined);
});

// ── Columns that step aside for room ──────────────────────────────────────────────

test('a column steps aside when the grid is narrower than its minGridWidth, and is never saved as hidden', () => {
    const changes = [];
    const roomy = columns.map((c) => (c.accessorKey === 'city' ? { ...c, minGridWidth: 100000 } : c));
    const r = mount({ columns: roomy, onColumnVisibilityChange: (v) => changes.push(v) });
    assert.deepEqual(headers(r.container).filter((id) => !id.startsWith('_')), ['name', 'total'], 'City steps aside');
    assert.equal(r.api().columnVisibility.isHiddenForRoom('city'), true);
    assert.equal(r.api().columnVisibility.isHiddenForRoom('name'), false);
    assert.equal(changes.length, 0, 'nothing is reported as a visibility change');
    assert.equal(r.api().state.getLayout?.()?.columnVisibility?.city, undefined, 'and nothing is saved');
    const L = r.api().state.getLocaleText();
    assert.ok(r.side().textContent.includes(L.columnNeedsRoom), 'the Columns panel says it needs a wider grid');
});

test('without minGridWidth every column shows as before', () => {
    const r = mount();
    assert.deepEqual(headers(r.container).filter((id) => !id.startsWith('_')), ['name', 'city', 'total']);
    assert.equal(r.api().columnVisibility.isHiddenForRoom('city'), false);
});

// ── Select all matching rows (page mode) ──────────────────────────────────────────

test('page mode: with the page ticked and more rows, the bar offers "Select all", then counts all but those taken out', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `N${i}`, city: 'X', total: i }));
    const r = mount({ data: rows, enableRowSelection: true, enableBulkActions: true, enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 10 } }, enableSelectAllMatching: true });
    const L = r.api().state.getLocaleText();
    act(() => r.api().selection.selectAll());
    const offer = r.container.querySelector('[data-select-all-matching]');
    assert.ok(offer, 'the whole page is ticked, so the bar offers the rest');
    assert.equal(offer.textContent, L.selectAllMatching(30));
    fireEvent.click(offer);
    assert.deepEqual(r.api().selection.getSelectionState(), { ids: [], type: 'exclude' });
    assert.equal(r.api().selection.getSelectedCount(), 30);
    assert.ok(r.container.textContent.includes(L.selectedOfAll(30, 30)), 'the bar says all 30');
    act(() => r.api().selection.deselectRow('1'));
    assert.equal(r.api().selection.getSelectedCount(), 29);
    assert.ok(r.container.textContent.includes(L.selectedOfAll(29, 30)), 'and 29 of 30 with one taken out');
});

test('without enableSelectAllMatching the bar offers nothing more', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `N${i}`, city: 'X', total: i }));
    const r = mount({ data: rows, enableRowSelection: true, enableBulkActions: true, enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 10 } } });
    act(() => r.api().selection.selectAll());
    assert.equal(r.container.querySelector('[data-select-all-matching]'), null);
});

// ── A filter panel inside a host's own drawer, and the bulk bar's summary ──────────────

test('GridFilterPanel embedded shows only the rules: no heading, no Apply or Clear all', () => {
    const apiRef = React.createRef();
    const r = render(React.createElement(React.Fragment, null,
        React.createElement(DataTable, { apiRef, columns, data, enableColumnFilter: true }),
        React.createElement('aside', { 'data-testid': 'side' }, React.createElement(GridFilterPanel, { apiRef, embedded: true }))));
    const L = apiRef.current.state.getLocaleText();
    const side = r.getByTestId('side');
    assert.ok(side.querySelector('[data-embedded]'), 'the panel is marked embedded');
    assert.ok(!side.textContent.includes(L.filterTitle), 'no heading');
    assert.ok(!side.textContent.includes(L.filterApply), 'no Apply');
    assert.ok(side.textContent.includes(L.filterAddFilter), 'the rules are there');
});

test('the bulk bar draws renderBulkSummary after Clear selection and before the actions', () => {
    const r = mount({
        enableRowSelection: true,
        enableBulkActions: true,
        renderBulkSummary: () => React.createElement('span', { 'data-sum': '' }, 'Amount 30'),
        renderBulkActions: () => React.createElement('button', { 'data-act': '' }, 'Delete'),
    });
    act(() => r.api().selection.selectAll());
    const bar = r.container.querySelector('[data-sum]').parentElement;
    const kids = [...bar.children];
    const clear = kids.findIndex((k) => k.textContent === r.api().state.getLocaleText().clearSelection);
    const sum = kids.findIndex((k) => k.hasAttribute('data-sum'));
    const act_ = kids.findIndex((k) => k.hasAttribute('data-act'));
    assert.ok(clear < sum && sum < act_, `order clear ${clear}, summary ${sum}, actions ${act_}`);
});
