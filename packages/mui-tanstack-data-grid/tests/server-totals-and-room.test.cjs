// Totals from the server in the summary row, Reset in the Columns panel putting widths back, and
// columns that step aside when the grid is narrower than their `minGridWidth`.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, cleanup } = h;
const { GridColumnsPanel } = require('../dist/esm/index.js');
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
