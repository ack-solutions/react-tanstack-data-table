// Row grouping (#14): group rows, subtotals, selection, the column menu, views, export.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, waitFor, cleanup, columnText } = h;
test.afterEach(() => cleanup());

const data = [
    { id: 1, name: 'Ann', team: 'Red', city: 'Pune', score: 10 },
    { id: 2, name: 'Ben', team: 'Red', city: 'Pune', score: 20 },
    { id: 3, name: 'Cal', team: 'Red', city: 'Goa', score: 5 },
    { id: 4, name: 'Dee', team: 'Blue', city: 'Goa', score: 7 },
    { id: 5, name: 'Eve', team: 'Blue', city: 'Pune', score: null },
];
const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'team', header: 'Team' },
    { accessorKey: 'city', header: 'City' },
    { accessorKey: 'score', header: 'Score', type: 'number', aggregation: 'sum' },
];

function mount(props) {
    const apiRef = React.createRef();
    const r = render(React.createElement(DataTable, { apiRef, columns, data, enableRowGrouping: true, ...props }));
    return { ...r, api: () => apiRef.current };
}
const groupRows = (c) => [...c.querySelectorAll('[role="row"][data-group-row]')];
const labels = (c) => [...c.querySelectorAll('[data-group-label]')].map((l) => l.textContent.replace(/\s+/g, ' ').trim());

test('grouped rows show the value + count, collapsed; expanding shows the rows', () => {
    const r = mount({ initialState: { grouping: ['team'] } });
    assert.deepEqual(labels(r.container), ['Red(3)', 'Blue(2)']);
    assert.deepEqual(columnText(r.container, 'name').filter(Boolean), [], 'collapsed: no data rows yet');
    fireEvent.click(r.getAllByRole('button', { name: 'Expand row' })[0]);
    assert.deepEqual(columnText(r.container, 'name').filter(Boolean), ['Ann', 'Ben', 'Cal']);
    assert.equal(groupRows(r.container)[0].getAttribute('aria-expanded'), 'true');
});

test('group rows show subtotals from the column aggregation; other cells stay empty', () => {
    const r = mount({ initialState: { grouping: ['team'] } });
    const [red, blue] = groupRows(r.container);
    const cell = (row, id) => row.querySelector(`[data-col-id="${id}"]`).textContent;
    assert.equal(cell(red, 'score'), '35');
    assert.equal(cell(blue, 'score'), '7', 'an empty score is skipped, like the footer total');
    assert.equal(cell(red, 'name'), '', "no borrowed child data in the group row");
    assert.equal(cell(red, 'city'), '');
});

test('the grouped column moves to the start; nested groups indent', () => {
    const r = mount({ initialState: { grouping: ['team', 'city'], expanded: true } });
    const header = [...r.container.querySelectorAll('[role="columnheader"]')].map((h) => h.getAttribute('data-col-id'));
    assert.deepEqual(header.slice(0, 2), ['team', 'city']);
    assert.deepEqual(labels(r.container), ['Red(3)', 'Pune(2)', 'Goa(1)', 'Blue(2)', 'Goa(1)', 'Pune(1)']);
});

test('footer totals count the underlying rows, not the group rows', () => {
    const r = mount({ initialState: { grouping: ['team'] }, enableAggregation: true });
    const footer = r.container.querySelector('[data-summary-row] [data-col-id="score"]');
    assert.equal(footer.textContent, '42');
});

test("a group's checkbox selects every row in the group; group rows never enter the selection", () => {
    const r = mount({ initialState: { grouping: ['team'] }, enableRowSelection: true, enableBulkActions: true });
    fireEvent.click(r.getAllByRole('checkbox', { name: 'Select group' })[0]);
    assert.deepEqual([...r.api().selection.getSelectionState().ids].sort(), ['1', '2', '3']);
    assert.match(r.container.textContent, /3 selected/);
    fireEvent.click(r.getAllByRole('checkbox', { name: 'Select group' })[0]);
    assert.deepEqual(r.api().selection.getSelectionState().ids, []);
    // header "select all" (page mode) = every row in the visible groups
    fireEvent.click(r.getByRole('checkbox', { name: 'Select all rows' }));
    assert.deepEqual([...r.api().selection.getSelectionState().ids].sort(), ['1', '2', '3', '4', '5']);
});

test('clicking a group row does not fire onRowClick; rows actions skip group rows', () => {
    const clicks = [];
    const actionsFor = [];
    const r = mount({
        initialState: { grouping: ['team'], expanded: true },
        onRowClick: (_e, row) => clicks.push(row.original.name),
        getRowActions: (row) => { actionsFor.push(row.id); return [{ label: 'Open', onClick: () => {} }]; },
    });
    fireEvent.click(groupRows(r.container)[0].querySelector('[data-col-id="score"]'));
    assert.deepEqual(clicks, []);
    assert.ok(actionsFor.every((id) => /^\d+$/.test(id)), `getRowActions only saw data rows: ${actionsFor}`);
});

test('the column menu groups and ungroups', async () => {
    const r = mount({});
    assert.equal(groupRows(r.container).length, 0);
    const kebab = r.container.querySelector('[role="columnheader"][data-col-id="city"] button[aria-haspopup]') ||
        r.container.querySelector('[role="columnheader"][data-col-id="city"] button');
    fireEvent.click(kebab);
    fireEvent.click(await waitFor(() => r.getByRole('menuitem', { name: 'Group by this column' })));
    await waitFor(() => assert.deepEqual(labels(r.container), ['Pune(3)', 'Goa(2)']));
    assert.deepEqual(r.api().grouping.getGrouping(), ['city']);
    act(() => r.api().grouping.clearGrouping());
    assert.equal(groupRows(r.container).length, 0);
});

test('expandAllGroups opens and closes every group', () => {
    const r = mount({ initialState: { grouping: ['team'] } });
    act(() => r.api().grouping.expandAllGroups(true));
    assert.equal(columnText(r.container, 'name').filter(Boolean).length, 5);
    act(() => r.api().grouping.expandAllGroups(false));
    assert.equal(columnText(r.container, 'name').filter(Boolean).length, 0);
});

test('server data ignores grouping (a page of rows cannot be grouped correctly)', async () => {
    const r = mount({
        initialState: { grouping: ['team'] },
        dataMode: 'server',
        onFetchData: async () => ({ data, total: data.length }),
    });
    await waitFor(() => assert.equal(columnText(r.container, 'name').length, 5));
    assert.equal(groupRows(r.container).length, 0);
});

test('saved views: grouping is saved, and a view without grouping ungroups on apply', () => {
    const r = mount({ enableSavedViews: true });
    act(() => r.api().views.saveView('Flat'));
    assert.equal('grouping' in r.api().layout.saveLayout(), false, 'no grouping key when nothing is grouped');
    act(() => r.api().grouping.setGrouping(['team']));
    act(() => r.api().views.saveView('By team'));
    assert.deepEqual(r.api().views.getActiveView().state.grouping, ['team']);
    const flat = r.api().views.listViews().find((v) => v.name === 'Flat');
    act(() => r.api().views.applyView(flat.id));
    assert.deepEqual(r.api().grouping.getGrouping(), []);
});

test('CSV export of a grouped grid contains the data rows, not group rows', async () => {
    let blob = null;
    const original = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return 'blob:test'; };
    try {
        const r = mount({ initialState: { grouping: ['team'] }, enableExport: true, exportSink: 'blob' });
        await act(() => r.api().export.exportCSV());
        await waitFor(() => assert.ok(blob));
        const lines = (await blob.text()).trim().split('\n');
        assert.equal(lines.length, 6, 'header + 5 data rows');
        assert.match(lines[1], /^Red,Ann|^Ann/);
    } finally {
        URL.createObjectURL = original;
    }
});

test('the checkbox column stays first; grouped columns come right after it', () => {
    const r = mount({ initialState: { grouping: ['city'] }, enableRowSelection: true });
    const ids = [...r.container.querySelectorAll('[role="columnheader"]')].map((x) => x.getAttribute('data-col-id'));
    assert.deepEqual(ids, ['_selection', 'city', 'name', 'team', 'score']);
});

test('grouped columns keep the user column order for the rest', () => {
    const r = mount({ initialState: { grouping: ['city'], columnOrder: ['score', 'team', 'name', 'city'] }, enableColumnReordering: true });
    const ids = [...r.container.querySelectorAll('[role="columnheader"]')].map((x) => x.getAttribute('data-col-id'));
    assert.deepEqual(ids, ['city', 'score', 'team', 'name']);
    // Grouping doesn't rewrite the user's own order: ungrouping puts it back.
    act(() => r.api().grouping.clearGrouping());
    const after = [...r.container.querySelectorAll('[role="columnheader"]')].map((x) => x.getAttribute('data-col-id'));
    assert.deepEqual(after, ['score', 'team', 'name', 'city']);
});

test('subtotals use the grid number format; number columns without aggregation stay empty', () => {
    const big = [
        { id: 1, team: 'Red', amount: 50000, qty: 3 },
        { id: 2, team: 'Red', amount: 35840, qty: 4 },
    ];
    const cols = [
        { accessorKey: 'team', header: 'Team' },
        { accessorKey: 'amount', header: 'Amount', type: 'number', aggregation: 'sum' },
        { accessorKey: 'qty', header: 'Qty', type: 'number' }, // no aggregation → no subtotal
    ];
    const r = mount({ columns: cols, data: big, initialState: { grouping: ['team'] } });
    const cells = [...groupRows(r.container)[0].querySelectorAll('[role="gridcell"]')].map((c) => `${c.getAttribute('data-col-id')}=${c.textContent}`);
    assert.deepEqual(cells, ['team=Red(2)', `amount=${(85840).toLocaleString()}`, 'qty=']);
});
