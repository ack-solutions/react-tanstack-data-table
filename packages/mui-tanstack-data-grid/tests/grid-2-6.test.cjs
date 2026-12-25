// 2.6.0 (#32–#44). happy-dom has no layout: sizes are stubbed here, real alignment and sticky
// positions are checked in a browser.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { React, DataTable, renderGrid, render, act, cleanup, fireEvent, waitFor } = h;
const { dataTableClasses } = require('../dist/esm/index.js');

const observers = new Set();
globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe() { observers.add(this); }
    unobserve() {}
    disconnect() { observers.delete(this); }
};
let width = 1200;
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const resize = async (w) => { width = w; await act(async () => { for (const o of [...observers]) o.cb([]); }); await wait(); };
test.afterEach(() => { cleanup(); width = 1200; localStorage.clear(); });

const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `R${i + 1}`, amount: i }));
const columns = [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'amount', header: 'Amount', type: 'number', align: 'right' }];
const q = (r, s) => r.container.querySelector(s);
const qa = (r, s) => [...r.container.querySelectorAll(s)];
const root = (r) => q(r, '[data-density]');
const grid = (r) => q(r, '[role="grid"]');
const live = (r) => q(r, '[aria-live="polite"][aria-atomic="true"]').textContent;
const header = (r, id) => q(r, `[role="columnheader"][data-col-id="${id}"]`);

/** Every message the live region has said. */
function spoken(r) {
    const said = [];
    new MutationObserver(() => said.push(live(r))).observe(q(r, '[aria-live="polite"][aria-atomic="true"]'), { childList: true, characterData: true, subtree: true });
    return said;
}

// ── #32 ──────────────────────────────────────────────────────────────────────────────────
test('#32 every relative import in the published modules and declarations is fully specified', () => {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const dist = path.join(__dirname, '..', 'dist');
    for (const file of walk(dist).filter((f) => /\.(js|d\.ts)$/.test(f))) {
        for (const [, spec] of fs.readFileSync(file, 'utf8').matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["'](\.[^"']+)["']/g)) {
            assert.match(spec, /\.js$/, `${path.relative(dist, file)}: ${spec}`);
            const target = path.resolve(path.dirname(file), spec);
            assert.ok(fs.existsSync(file.endsWith('.d.ts') ? target.replace(/\.js$/, '.d.ts') : target), `${file}: ${spec} exists`);
        }
    }
});

// ── #33 + #36 ────────────────────────────────────────────────────────────────────────────
test('#33/#36 messages instead of rows: one gridcell across the columns, in a size container', async () => {
    const r = renderGrid({ columns, data: [] });
    const cell = q(r, `.${dataTableClasses.noRowsOverlay}`);
    assert.equal(cell.getAttribute('role'), 'gridcell');
    assert.equal(cell.getAttribute('aria-colspan'), '2');
    assert.equal(cell.parentElement.getAttribute('role'), 'row');
    assert.equal(getComputedStyle(cell).position, 'sticky');
    assert.equal(grid(r).style.containerType, 'inline-size');
    assert.ok(root(r).classList.contains(dataTableClasses.empty));
    r.rerender(React.createElement(DataTable, { columns, data: rows(2) }));
    assert.ok(!grid(r).style.containerType, 'no containment with rows');
    assert.ok(!root(r).classList.contains(dataTableClasses.empty));

    const custom = renderGrid({ columns, data: [], loading: true, slots: { loadingOverlay: () => React.createElement('b', null, 'wait') } });
    assert.equal(q(custom, `.${dataTableClasses.loadingOverlay}`).getAttribute('role'), 'gridcell');
});

test('#33/#36 a failed load: the alert sits in a gridcell', async () => {
    const r = renderGrid({ columns, dataMode: 'server', onFetchData: async () => { throw new Error('no'); }, onFetchError: () => {} });
    await waitFor(() => assert.ok(q(r, '[role="alert"]')));
    assert.equal(q(r, '[role="alert"]').parentElement.getAttribute('role'), 'gridcell');
    assert.ok(root(r).classList.contains(dataTableClasses.loadError));
});

test('#36 aria-busy, hidden skeletons and an accessible name', () => {
    const r = renderGrid({ columns, data: [], loading: true, 'aria-label': 'Invoices' });
    assert.equal(grid(r).getAttribute('aria-busy'), 'true');
    assert.equal(grid(r).getAttribute('aria-label'), 'Invoices');
    assert.equal(qa(r, '[role="row"][aria-hidden="true"]').length, 5);
    cleanup();
    const named = renderGrid({ columns, data: rows(1), 'aria-labelledby': 'title', slotProps: { scroller: { 'aria-label': 'Kept' } } });
    assert.equal(grid(named).getAttribute('aria-labelledby'), 'title');
    assert.equal(grid(named).getAttribute('aria-label'), 'Kept');
    assert.ok(!grid(named).hasAttribute('aria-busy'));
});

test('#36 a load that ends with no rows is announced', async () => {
    const r = renderGrid({ columns, data: [], loading: true });
    r.rerender(React.createElement(DataTable, { columns, data: [], loading: false }));
    await waitFor(() => assert.equal(live(r), q(r, `.${dataTableClasses.noRowsOverlay}`).textContent));
});

// ── #34 ──────────────────────────────────────────────────────────────────────────────────
const server = (answer) => async (filters) => {
    await new Promise((res) => setTimeout(res, 30));
    return filters.columnFilter?.filters?.length || filters.globalFilter ? answer() : { data: rows(10), total: 40 };
};
const serverGrid = (answer, extra) => renderGrid({ columns, dataMode: 'server', enablePagination: true, enableColumnFilter: true, onFetchData: server(answer), onFetchError: () => {}, ...extra });

test('#34 server filter: the count waits for the answer and is the server total', async () => {
    const r = serverGrid(() => ({ data: rows(3), total: 3 }));
    await waitFor(() => assert.equal(qa(r, '[data-row-id]').length, 10));
    const said = spoken(r);
    await act(async () => { r.api().filtering.addColumnFilter('name', 'contains', 'R'); });
    await waitFor(() => assert.equal(live(r), '3 rows after filter'), { timeout: 3000 });
    assert.ok(!said.some((m) => m.includes('10')), JSON.stringify(said));
});

test('#34 server filter: nothing found, and a failed read', async () => {
    const r = serverGrid(() => ({ data: [], total: 0 }));
    await waitFor(() => assert.equal(qa(r, '[data-row-id]').length, 10));
    await act(async () => { r.api().filtering.addColumnFilter('name', 'contains', 'zzz'); });
    await waitFor(() => assert.equal(live(r), q(r, `.${dataTableClasses.noRowsOverlay}`)?.textContent), { timeout: 3000 });
    cleanup();

    const f = serverGrid(() => { throw new Error('down'); });
    await waitFor(() => assert.equal(qa(f, '[data-row-id]').length, 10));
    const said = spoken(f);
    await act(async () => { f.api().filtering.addColumnFilter('name', 'contains', 'x'); });
    await wait(300);
    assert.ok(!said.some((m) => /\d/.test(m)), JSON.stringify(said));
});

test('#34 app-run server data: new rows are the answer; with no total there is no number', async () => {
    const props = { columns, dataMode: 'server', enablePagination: true, enableColumnFilter: true, data: rows(10) };
    const r = renderGrid(props);
    await act(async () => { r.api().filtering.addColumnFilter('name', 'contains', 'R'); });
    await wait(120);
    assert.equal(live(r), '', 'still the old rows');
    r.rerender(React.createElement(DataTable, { ...props, data: rows(4) }));
    await waitFor(() => assert.equal(live(r), 'Results updated'));
});

// ── #35 ──────────────────────────────────────────────────────────────────────────────────
test('#35 right-aligned heading: the arrow and the menu are laid out before the title', () => {
    for (const columnMenuOverlay of [false, true]) {
        const r = renderGrid({ columns, data: rows(2), columnMenuOverlay });
        const right = header(r, 'amount');
        assert.equal(right.style.flexDirection, 'row-reverse');
        assert.equal(getComputedStyle(right.querySelector('[data-header-main]')).flexDirection, 'row-reverse');
        assert.ok(!header(r, 'name').style.flexDirection);
        if (columnMenuOverlay) assert.equal(getComputedStyle(right.querySelector('[data-column-menu]')).insetInlineStart, '6px');
        cleanup();
    }
});

test('#35 first-cell expander: the first heading leaves the arrow its room', () => {
    const pad = (r, id) => getComputedStyle(header(r, id).querySelector('[data-header-main]')).paddingInlineStart;
    const r = renderGrid({ columns, data: rows(2), enableRowExpansion: true, enableRowSelection: true, expandPlacement: 'first-cell', renderDetailPanel: () => 'x' });
    assert.match(pad(r, 'name'), /24px/);
    assert.ok(!/24px/.test(pad(r, 'amount')));
});

// ── #37 ──────────────────────────────────────────────────────────────────────────────────
test('#37 keepRowsWhileLoading: rows stay, faded, with the line; skeletons only with no rows', () => {
    const props = { columns, data: rows(3), enablePagination: true };
    const r = renderGrid({ ...props, loading: true });
    assert.equal(qa(r, '[data-row-id]').length, 0, 'off by default: skeletons');
    r.rerender(React.createElement(DataTable, { ...props, loading: true, keepRowsWhileLoading: true }));
    assert.equal(qa(r, '[data-row-id]').length, 3);
    assert.ok(root(r).hasAttribute('data-refreshing') && root(r).classList.contains(dataTableClasses.refreshing));
    assert.equal(grid(r).getAttribute('aria-busy'), 'true');
    assert.ok(q(r, `.${dataTableClasses.header} .${dataTableClasses.refreshIndicator}`));
    r.rerender(React.createElement(DataTable, { ...props, keepRowsWhileLoading: true }));
    assert.ok(!q(r, `.${dataTableClasses.refreshIndicator}`) && !root(r).hasAttribute('data-refreshing'));
    r.rerender(React.createElement(DataTable, { ...props, data: [], loading: true, keepRowsWhileLoading: true }));
    assert.equal(qa(r, '[role="row"][aria-hidden="true"]').length, 5);
    r.rerender(React.createElement(DataTable, { ...props, loading: true, keepRowsWhileLoading: true, listView: true, renderListItem: ({ row }) => row.name }));
    assert.ok(q(r, `.${dataTableClasses.refreshIndicator}`), 'list view has it too');
});

test('#37 it follows the grid\'s own onFetchData reads', async () => {
    const r = serverGrid(() => ({ data: rows(3), total: 3 }), { keepRowsWhileLoading: true });
    assert.equal(qa(r, '[role="row"][aria-hidden="true"]').length, 5, 'first read: skeletons');
    await waitFor(() => assert.equal(qa(r, '[data-row-id]').length, 10));
    await act(async () => { r.api().data.refresh(); });
    assert.ok(root(r).hasAttribute('data-refreshing'));
    assert.equal(qa(r, '[data-row-id]').length, 10);
    await waitFor(() => assert.ok(!root(r).hasAttribute('data-refreshing')));
});

// ── #38 ──────────────────────────────────────────────────────────────────────────────────
test('#38 stable class names are on the parts, next to the app\'s own', () => {
    const r = renderGrid({ columns, data: rows(2), enablePagination: true, enableGlobalFilter: true, className: 'mine', slotProps: { row: { className: 'my-row' } } });
    assert.equal(dataTableClasses.row, 'MuiTanstackDataGrid-row');
    for (const key of ['root', 'toolbar', 'scroller', 'grid', 'header', 'headerRow', 'headerCell', 'body', 'row', 'cell', 'cellContent', 'footer', 'pagination']) {
        assert.ok(q(r, `.${dataTableClasses[key]}`), key);
    }
    assert.ok(root(r).classList.contains('mine'));
    assert.equal(qa(r, `.${dataTableClasses.row}.my-row`).length, 2);
});

// ── #39 ──────────────────────────────────────────────────────────────────────────────────
test('#39 a changed defaultDensity is followed until another density is picked', async () => {
    const at = (defaultDensity) => React.createElement(DataTable, { columns, data: rows(1), defaultDensity, enableDensitySelector: true, stateKey: 'd39', apiRef });
    const apiRef = React.createRef();
    const r = render(at('standard'));
    const density = () => root(r).getAttribute('data-density');
    r.rerender(at('compact'));
    assert.equal(density(), 'compact');
    assert.equal(apiRef.current.layout.isDirty(), false);
    await wait(400);
    assert.ok(!Object.values({ ...localStorage }).some((v) => /"density"/.test(v)), 'following is not a saved choice');

    fireEvent.click(q(r, 'button[aria-label="Density"]'));
    fireEvent.click([...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === 'Comfortable'));
    assert.equal(density(), 'comfortable');
    r.rerender(at('comfortable'));
    r.rerender(at('standard'));
    assert.equal(density(), 'comfortable', 'a pick stays, even after the default passed over it');
});

// ── #40 ──────────────────────────────────────────────────────────────────────────────────
test('#40 filter rules carry the column type: api, column change, initial state', async () => {
    const seen = [];
    const r = renderGrid({
        columns, data: rows(5), enableColumnFilter: true, dataMode: 'server', enablePagination: true,
        onFetchData: async (f) => { seen.push(f.columnFilter.filters); return { data: rows(5), total: 5 }; },
        initialState: { columnFilter: { filters: [{ id: 'a', columnId: 'amount', operator: 'equals', value: 1 }, { id: 'b', columnId: 'name', operator: 'equals', value: 'x', columnType: 'uuid' }], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' } },
    });
    await waitFor(() => assert.ok(seen.length));
    assert.deepEqual(seen[0].map((f) => f.columnType), ['number', 'uuid']);
    const table = r.api().table.getTable();
    await act(async () => { table.addPendingColumnFilter('name', 'contains', 'a'); });
    const pending = () => table.getColumnFilterState().pendingFilters[0];
    assert.equal(pending().columnType, 'text');
    await act(async () => { table.updatePendingColumnFilter(pending().id, { columnId: 'amount' }); });
    assert.equal(pending().columnType, 'number');
    await act(async () => { r.api().filtering.addColumnFilter('amount', 'equals', 2); });
    assert.equal(table.getColumnFilterState().filters.at(-1).columnType, 'number');
});

test('#40 a view saved before rules had a type does not read as changed', async () => {
    const filter = { filters: [{ id: 'a', columnId: 'amount', operator: 'equals', value: 1 }], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' };
    const r = renderGrid({ columns, data: rows(5), enableColumnFilter: true, enableSavedViews: true });
    await act(async () => { r.api().filtering.setColumnFilters(filter, true); });
    let view;
    await act(async () => { view = r.api().views.saveView('v'); });
    assert.equal(view.state.columnFilter.filters[0].columnType, 'number');
    delete view.state.columnFilter.filters[0].columnType;
    assert.equal(r.api().views.isDirty(), false);
});

// ── #41 ──────────────────────────────────────────────────────────────────────────────────
test('#41 fitHeadings raises a column to its heading, for drawing, resizing and Autosize', async () => {
    const scrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth') ?? Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth');
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get() { return this.hasAttribute('data-cell-content') ? this.textContent.length * 10 : 0; } });
    try {
        const cols = [
            { accessorKey: 'name', header: 'A long heading here', size: 60, minSize: 40 },
            { accessorKey: 'amount', header: 'Amt', size: 200, minSize: 150 },
            { accessorKey: 'id', header: 'Another long heading', size: 60, minSize: 40, fitHeadings: false },
        ];
        const size = (r, id) => r.api().table.getTable().getColumn(id).getSize();
        const r = renderGrid({ columns: cols, data: rows(2), fitHeadings: true, enableColumnResizing: true, stateKey: 'fit' });
        await wait();
        assert.ok(size(r, 'name') >= 191, String(size(r, 'name')));
        assert.equal(size(r, 'amount'), 200, 'never lowered');
        assert.equal(size(r, 'id'), 60, 'opted out');
        await act(async () => { r.api().columnResizing.resizeColumn('name', 50); });
        assert.ok(size(r, 'name') >= 191, 'resizing stops at the heading');
        await act(async () => { r.api().columnResizing.resetColumnSizing(); });
        assert.deepEqual(r.api().layout.saveLayout().columnSizing, {}, 'nothing saved');
        r.rerender(React.createElement(DataTable, { columns: cols, data: rows(2), apiRef: r.apiRef }));
        await wait();
        assert.equal(size(r, 'name'), 60, 'off again');
    } finally {
        if (scrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', scrollWidth);
    }
});

// ── #42 ──────────────────────────────────────────────────────────────────────────────────
test('#42 toolbarOverflow.belowWidth and footerCompact="label"', async () => {
    const r = renderGrid({ columns, data: rows(30), enablePagination: true, enableExport: true, enableDensitySelector: true, toolbarOverflow: { keep: ['density'], belowWidth: 600 }, footerCompactBelowWidth: 600, footerCompact: 'label' });
    await wait();
    const more = () => q(r, 'button[aria-label="More"]');
    const select = () => q(r, `.${dataTableClasses.pagination} [role="combobox"]`);
    assert.ok(!more() && q(r, 'button[aria-label="Export"]'));
    await resize(500);
    assert.ok(more() && !q(r, 'button[aria-label="Export"]') && q(r, 'button[aria-label="Density"]'));
    assert.ok(select(), 'the page size can still be changed');
    assert.ok(r.getByRole('combobox', { name: /Rows per page/ }), 'and still has its name');
    assert.equal(getComputedStyle(r.getByText('Rows per page:')).width, '1px', 'the words are not drawn');
});

// ── #43 ──────────────────────────────────────────────────────────────────────────────────
test('#43 the checkboxes carry no aria-checked; a half-ticked one is indeterminate for real', async () => {
    const r = renderGrid({ columns, data: rows(3), enableRowSelection: true });
    const all = () => header(r, '_selection').querySelector('input');
    assert.equal(qa(r, '[aria-checked]').length, 0);
    assert.equal(all().indeterminate, false);
    await act(async () => { r.api().selection.selectRow('1'); });
    assert.equal(all().indeterminate, true);
    await act(async () => { r.api().selection.selectAll(); });
    assert.equal(all().indeterminate, false);
    assert.equal(all().checked, true);
});

// ── #44 ──────────────────────────────────────────────────────────────────────────────────
test('#44 a changed size or minSize in the definitions is drawn', () => {
    const at = (size, minSize) => React.createElement(DataTable, { columns: [{ ...columns[0], size, minSize }, columns[1]], data: rows(1) });
    const r = render(at(120, 40));
    const drawn = () => q(r, `.${dataTableClasses.grid}`).style.getPropertyValue('--col-name-size');
    assert.equal(drawn(), '120px');
    r.rerender(at(260, 40));
    assert.equal(drawn(), '260px');
    r.rerender(at(260, 300));
    assert.equal(drawn(), '300px');
});
