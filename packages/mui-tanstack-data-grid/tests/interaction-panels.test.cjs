// Standalone panels (#15): <GridColumnsPanel> / <GridFilterPanel> / useGridApi, placed outside
// the grid and kept in sync with it through apiRef.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, cleanup, screen, columnText } = h;
const { GridColumnsPanel, GridFilterPanel, useGridApi } = require('../dist/cjs/index.js');
test.afterEach(() => cleanup());

const data = [
    { id: 1, name: 'Ada', city: 'London' },
    { id: 2, name: 'Linus', city: 'Helsinki' },
    { id: 3, name: 'Grace', city: 'New York' },
];
const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'city', header: 'City' },
];
const gridFlags = { enableColumnVisibility: true, enableColumnPinning: true, enableColumnReordering: true, enableColumnFilter: true };

/** Panel FIRST (a sibling before the grid), so it mounts before the grid's API is installed. */
function mount(panel, gridProps = {}, panelProps = {}) {
    const apiRef = React.createRef();
    const r = render(
        React.createElement(React.Fragment, null,
            React.createElement('aside', { 'data-testid': 'side' }, React.createElement(panel, { apiRef, ...panelProps })),
            React.createElement(DataTable, { apiRef, columns, data, ...gridFlags, ...gridProps }),
        ),
    );
    return { ...r, api: () => apiRef.current, side: () => r.getByTestId('side') };
}
const headers = (c) => [...c.querySelectorAll('[role="columnheader"]')].map((x) => x.textContent.trim()).filter(Boolean);
const named = (root, name) => [...root.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') === name);

test('GridColumnsPanel mounted before the grid lists its columns', () => {
    const r = mount(GridColumnsPanel);
    const text = r.side().textContent;
    assert.ok(text.includes('Name') && text.includes('City'), text);
});

test('hiding a column in the panel hides it in the grid, and the API updates the panel', () => {
    const r = mount(GridColumnsPanel);
    const L = r.api().state.getLocaleText();
    assert.equal(named(r.side(), L.hideColumn).length, 2);
    fireEvent.click(named(r.side(), L.hideColumn)[1]); // City
    assert.deepEqual(headers(r.container).filter((x) => x !== ''), ['Name']);
    assert.equal(named(r.side(), L.showColumn).length, 1);
    act(() => r.api().columnVisibility.showAllColumns());
    assert.equal(named(r.side(), L.showColumn).length, 0);
    assert.ok(headers(r.container).includes('City'));
});

test('pinning from the panel pins the grid column', () => {
    const r = mount(GridColumnsPanel);
    const L = r.api().state.getLocaleText();
    fireEvent.click(named(r.side(), L.pinRight)[0]); // Name → right
    assert.deepEqual(r.api().table.getTable().getState().columnPinning.right, ['name']);
    assert.equal(named(r.side(), L.unpin).length, 1);
});

test('features the grid has off are off in the panel; props can turn more off', () => {
    let r = mount(GridColumnsPanel, { enableColumnPinning: false });
    let L = r.api().state.getLocaleText();
    assert.equal(named(r.side(), L.pinLeft).length, 0);
    assert.equal(named(r.side(), L.hideColumn).length, 2);
    cleanup();
    r = mount(GridColumnsPanel, {}, { enableColumnVisibility: false });
    L = r.api().state.getLocaleText();
    assert.equal(named(r.side(), L.hideColumn).length, 0);
    assert.equal(named(r.side(), L.pinLeft).length, 2);
});

test('GridColumnsPanel shows Done only with onDone', () => {
    let done = 0;
    const r = mount(GridColumnsPanel, {}, { onDone: () => { done += 1; } });
    const L = r.api().state.getLocaleText();
    fireEvent.click(screen.getByRole('button', { name: L.columnsDone }));
    assert.equal(done, 1);
});

test('GridFilterPanel edits and applies the grid filter; Clear all removes it', () => {
    let done = 0;
    const r = mount(GridFilterPanel, {}, { onDone: () => { done += 1; } });
    const L = r.api().state.getLocaleText();
    act(() => r.api().table.getTable().addPendingColumnFilter('city', 'contains', ''));
    const input = screen.getByLabelText(L.filterValue);
    fireEvent.change(input, { target: { value: 'lon' } });
    fireEvent.click(screen.getByRole('button', { name: L.filterApply }));
    assert.deepEqual(columnText(r.container, 'name'), ['Ada']);
    assert.equal(done, 1);
    assert.equal(r.api().table.getTable().getActiveColumnFilters().length, 1);
    fireEvent.click(screen.getByRole('button', { name: L.filterClearAll }));
    assert.deepEqual(columnText(r.container, 'name'), ['Ada', 'Linus', 'Grace']);
});

test('GridFilterPanel follows filters set elsewhere (API / toolbar)', () => {
    const r = mount(GridFilterPanel);
    const L = r.api().state.getLocaleText();
    assert.equal(r.side().querySelectorAll(`[aria-label="${L.filterRemove}"]`).length, 0);
    act(() => r.api().table.getTable().addPendingColumnFilter('name', 'contains', 'a'));
    assert.equal(r.side().querySelectorAll(`[aria-label="${L.filterRemove}"]`).length, 1);
});

test('GridFilterPanel renders nothing when the grid has column filtering off', () => {
    const r = mount(GridFilterPanel, { enableColumnFilter: false });
    assert.equal(r.side().childElementCount, 0);
});

test('useGridApi re-renders its component on grid changes', () => {
    function Count({ apiRef }) {
        const api = useGridApi(apiRef);
        return React.createElement('span', { 'data-testid': 'count' }, api ? String(api.data.getFilteredDataCount()) : 'none');
    }
    const r = mount(Count, { enableGlobalFilter: true });
    assert.equal(screen.getByTestId('count').textContent, '3');
    act(() => r.api().filtering.setGlobalFilter('Ada'));
    assert.equal(screen.getByTestId('count').textContent, '1');
});

test('a panel finds a grid that mounts later', async () => {
    const apiRef = React.createRef();
    const panel = React.createElement('aside', { 'data-testid': 'side', key: 'p' }, React.createElement(GridColumnsPanel, { apiRef }));
    const r = render(React.createElement(React.Fragment, null, panel));
    assert.equal(r.getByTestId('side').childElementCount, 0);
    r.rerender(React.createElement(React.Fragment, null, panel, React.createElement(DataTable, { key: 'g', apiRef, columns, data, ...gridFlags })));
    await h.waitFor(() => assert.ok(r.getByTestId('side').textContent.includes('City')));
});
