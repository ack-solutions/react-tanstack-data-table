// Pivoting (#14, phase 2): the grid shows a summary table built from the rows.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, waitFor, cleanup, columnText } = h;
test.afterEach(() => cleanup());

const data = [
    { id: 1, region: 'North', quarter: 'Q1', amount: 5 },
    { id: 2, region: 'North', quarter: 'Q2', amount: 10 },
    { id: 3, region: 'North', quarter: 'Q1', amount: 7 },
    { id: 4, region: 'South', quarter: 'Q1', amount: 20 },
];
const columns = [
    { accessorKey: 'region', header: 'Region' },
    { accessorKey: 'quarter', header: 'Quarter' },
    { accessorKey: 'amount', header: 'Amount', type: 'number' },
];
const pivot = { rows: ['region'], columns: ['quarter'], values: [{ field: 'amount', aggregation: 'sum' }] };

function mount(props) {
    const apiRef = React.createRef();
    const r = render(React.createElement(DataTable, { apiRef, columns, data, enablePivoting: true, ...props }));
    return { ...r, api: () => apiRef.current };
}
const headers = (c) => [...c.querySelectorAll('[role="columnheader"]')].map((x) => x.textContent.trim()).filter(Boolean);
const bodyText = (c) => [...c.querySelectorAll('[role="row"]')].filter((r) => r.querySelector('[role="gridcell"]'))
    .map((r) => [...r.querySelectorAll('[role="gridcell"]')].map((x) => x.textContent).join('|'));

test('initialState.pivot shows the summary table', () => {
    const r = mount({ initialState: { pivot } });
    assert.deepEqual(headers(r.container), ['Region', 'Q1', 'Q2']);
    assert.deepEqual(bodyText(r.container), ['North|12|10', 'South|20|']);
});

test('switching the pivot on and off through the API', () => {
    const changes = [];
    const r = mount({ onPivotModelChange: (m) => changes.push(m) });
    assert.deepEqual(headers(r.container), ['Region', 'Quarter', 'Amount']);
    act(() => r.api().pivot.setPivotModel(pivot));
    assert.deepEqual(headers(r.container), ['Region', 'Q1', 'Q2']);
    act(() => r.api().pivot.setPivotModel(null));
    assert.deepEqual(columnText(r.container, 'region'), ['North', 'North', 'North', 'South']);
    assert.deepEqual(changes, [pivot, null]);
});

test('the pivot table sorts, totals and exports like a normal table', async () => {
    let blob = null;
    const original = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return 'blob:test'; };
    try {
        const r = mount({ initialState: { pivot }, enableSorting: true, enableAggregation: true, enableExport: true, exportSink: 'blob' });
        const q1 = [...r.container.querySelectorAll('[role="columnheader"]')].find((x) => x.textContent.trim() === 'Q1');
        fireEvent.click(q1); // number columns sort descending first (TanStack)
        assert.deepEqual(columnText(r.container, 'region'), ['South', 'North']);
        fireEvent.click(q1);
        assert.deepEqual(columnText(r.container, 'region'), ['North', 'South']);
        const footer = [...r.container.querySelectorAll('[data-summary-row] [role="cell"]')].map((c) => c.textContent);
        assert.ok(footer.includes('32'), `footer total of Q1 is 32, got ${footer}`);
        await act(() => r.api().export.exportCSV());
        await waitFor(() => assert.ok(blob));
        const csv = (await blob.text()).trim().split('\n');
        assert.equal(csv[0], 'Region,Q1,Q2');
        assert.equal(csv.length, 3);
    } finally {
        URL.createObjectURL = original;
    }
});

test('while pivoted, row actions and onRowClick are off (rows are summaries)', () => {
    const clicks = [];
    const actionsSeen = [];
    const r = mount({
        initialState: { pivot },
        onRowClick: (_e, row) => clicks.push(row.original),
        getRowActions: (row) => { actionsSeen.push(row); return [{ label: 'Open', onClick: () => {} }]; },
    });
    fireEvent.click(r.container.querySelector('[role="gridcell"][data-col-id="region"]'));
    assert.deepEqual(clicks, []);
    assert.deepEqual(actionsSeen, []);
    assert.equal(r.container.querySelector('[data-col-id="_actions"]'), null);
});

test('saved views keep the pivot; a view without one shows the normal table', () => {
    const r = mount({ enableSavedViews: true });
    act(() => r.api().views.saveView('Flat'));
    act(() => r.api().pivot.setPivotModel(pivot));
    act(() => r.api().views.saveView('Pivot'));
    const flat = r.api().views.listViews().find((v) => v.name === 'Flat');
    act(() => r.api().views.applyView(flat.id));
    assert.equal(r.api().pivot.getPivotModel(), null);
    const piv = r.api().views.listViews().find((v) => v.name === 'Pivot');
    act(() => r.api().views.applyView(piv.id));
    assert.deepEqual(headers(r.container), ['Region', 'Q1', 'Q2']);
});

test('enablePivoting off: initialState.pivot is ignored', () => {
    const r = mount({ enablePivoting: false, initialState: { pivot } });
    assert.deepEqual(headers(r.container), ['Region', 'Quarter', 'Amount']);
});
