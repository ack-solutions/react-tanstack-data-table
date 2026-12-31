// #45–#48. The keyboard checks that need real focus and scrolling are also done in a browser.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, renderGrid, render, act, cleanup, fireEvent, waitFor } = h;
const { GridFilterChips, rowsToDelimitedText, buildExportRequest, LAYOUT_KEYS } = require('../dist/esm/index.js');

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
test.afterEach(() => { cleanup(); width = 1200; localStorage.clear(); history.replaceState(null, '', '/'); });

const e = React.createElement;
const data = [{ id: 1, name: 'Ann', city: 'Pune', due: '2026-12-25' }, { id: 2, name: 'Ben', city: 'Surat', due: '2026-12-26' }, { id: 3, name: 'Cid', city: 'Pune', due: '2027-01-02' }];
const columns = [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'city', header: 'City', minGridWidth: 800 }, { accessorKey: 'due', header: 'Due', type: 'date' }];
const cell = (r, row, id) => r.container.querySelector(`[data-r="${row}"][data-col-id="${id}"]`);
const heads = (r) => [...r.container.querySelectorAll('[role="columnheader"]')].map((c) => c.getAttribute('data-col-id'));
const key = (el, k, more) => fireEvent.keyDown(el, { key: k, ...more });
const focusName = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName;
const rule = (id, columnId, operator, value) => ({ id, columnId, operator, value });
const applied = (...filters) => ({ columnFilter: { filters, logic: 'AND', pendingFilters: filters, pendingLogic: 'AND' } });
const chips = (r) => [...r.container.querySelectorAll('[data-chip]')].map((c) => c.textContent);

// ── #47 ──────────────────────────────────────────────────────────────────────────────────
test('#47 a narrow visit never stores, reports or snapshots a stepped-aside column as hidden', async () => {
    width = 500;
    const states = [];
    const props = { columns, data, stateKey: 's47', enableSavedViews: true, onDataStateChange: (s) => states.push(s) };
    const r = renderGrid(props);
    await wait();
    assert.deepEqual(heads(r), ['name', 'due'], 'City steps aside');
    await act(async () => { r.api().columnVisibility.hideColumn('due'); });
    await wait(400);
    const stored = JSON.parse(localStorage.getItem('dt:s47'));
    assert.deepEqual(stored.columnVisibility, { due: false }, 'only the choice made');
    assert.deepEqual(states.at(-1).columnVisibility, { due: false });
    assert.deepEqual(r.api().layout.saveLayout().columnVisibility, { due: false });
    await act(async () => { r.api().views.saveView('v'); });
    await resize(1200);
    assert.equal(r.api().views.isDirty(), false, 'a wider grid is not a changed view');
    cleanup();

    const again = renderGrid(props);
    await wait();
    assert.deepEqual(heads(again), ['name', 'city'], 'City is back, Due stays hidden');
});

// ── #48 ──────────────────────────────────────────────────────────────────────────────────
test('#48 exports and Copy hold the same columns from a narrow and a wide grid', async () => {
    const r = renderGrid({ columns, data, enableColumnPinning: true, enableColumnReordering: true, initialState: { columnOrder: ['due', 'city', 'name'] } });
    const table = () => r.api().table.getTable();
    const file = () => buildExportRequest(table(), { format: 'csv', filename: 'f' }).request.columns.map((c) => c.id);
    const copy = () => rowsToDelimitedText(table(), table().getRowModel().rows);
    await wait();
    const wide = [file(), copy()];
    assert.deepEqual(wide[0], ['due', 'city', 'name']);
    await resize(500);
    assert.deepEqual(heads(r), ['due', 'name']);
    assert.deepEqual([file(), copy()], wide);
    assert.match(copy(), /Pune/);
    await act(async () => { r.api().columnVisibility.hideColumn('city'); });
    assert.deepEqual(file(), ['due', 'name'], 'a column the person hid stays out');
});

// ── #46 ──────────────────────────────────────────────────────────────────────────────────
test('#46.1 keys in the column menu and in row actions do not move or activate the grid', async () => {
    const r = renderGrid({ columns, data, enableRowSelection: true, rowActionsDisplay: 'menu', getRowActions: () => [{ label: 'Open', onClick: () => {} }, { label: 'Close', onClick: () => {} }] });
    const at = () => r.container.querySelector('[data-r][tabindex="0"]').getAttribute('data-col-id') + r.container.querySelector('[data-r][tabindex="0"]').getAttribute('data-r');
    for (const open of [() => cell(r, 0, 'name').querySelector('[data-column-menu] button'), () => cell(r, 1, '_actions').querySelector('button')]) {
        act(() => cell(r, 1, 'name').focus());
        fireEvent.click(open());
        await waitFor(() => assert.equal(document.activeElement?.getAttribute('role'), 'menuitem'));
        const before = at();
        for (const k of ['ArrowDown', 'ArrowRight', 'End', 'PageDown']) {
            key(document.activeElement, k);
            assert.equal(document.activeElement.getAttribute('role'), 'menuitem', `${k}: the focus stays in the menu`);
        }
        assert.equal(at(), before);
        assert.deepEqual(r.api().selection.getSelectionState().ids, []);
        key(document.querySelector('[role="menu"]'), 'Escape');
        await waitFor(() => assert.ok(!document.querySelector('[role="menuitem"]')));
    }
});

test('#46.1 Enter belongs to the focused button: a second action, a detail panel, Retry', async () => {
    const r = renderGrid({
        columns, data, enableRowExpansion: true, renderDetailPanel: () => e('button', { id: 'inner' }, 'Inner'),
        getRowActions: () => [{ label: 'A', icon: () => 'a', onClick: () => {} }, { label: 'B', icon: () => 'b', onClick: () => {} }],
    });
    // Not prevented → the browser presses the button itself.
    assert.equal(key(r.getAllByRole('button', { name: 'B' })[0], 'Enter'), true);
    fireEvent.click(r.getAllByRole('button', { name: 'Expand row' })[0]);
    const inner = r.container.querySelector('#inner');
    assert.equal(key(inner, 'Enter'), true);
    assert.equal(key(inner, 'ArrowDown'), true);
    cleanup();
    const f = renderGrid({ columns, dataMode: 'server', onFetchData: async () => { throw new Error('x'); }, onFetchError: () => {} });
    const retry = await waitFor(() => f.getByRole('button', { name: 'Retry' }));
    assert.equal(key(retry, 'Enter'), true);
});

test('#46.1 a grid in a detail panel keeps its keys to itself', () => {
    const r = renderGrid({ columns, data, enableRowExpansion: true, renderDetailPanel: () => e('div', { id: 'nested' }, e(DataTable, { columns, data })) });
    fireEvent.click(r.getAllByRole('button', { name: 'Expand row' })[0]);
    const inside = r.container.querySelector('#nested [data-r="1"][data-col-id="name"]');
    act(() => inside.focus());
    key(inside, 'ArrowDown');
    assert.equal(document.activeElement, r.container.querySelector('#nested [data-r="2"][data-col-id="name"]'));
    const outer = [...r.container.querySelectorAll('[data-r][tabindex="0"]')].find((c) => !c.closest('#nested'));
    assert.equal(outer.getAttribute('data-r'), '0', 'the outer grid has not moved');
});

test('#46.2 Enter in a value box applies the filter: the panel and the chip editor', async () => {
    const r = renderGrid({ columns, data, enableColumnFilter: true, enableFilterChips: true });
    await act(async () => { r.api().filtering.openColumnFilter('name'); });
    const box = await waitFor(() => r.getByRole('textbox', { name: 'Value' }));
    key(box, 'Enter');
    assert.ok(document.contains(box), 'nothing typed: nothing to apply');
    fireEvent.change(box, { target: { value: 'an' } });
    key(box, 'Enter', { isComposing: true });
    assert.deepEqual(chips(r), [], 'an input method is still composing');
    assert.equal(key(box, 'Enter'), false, 'prevented, so it presses nothing else');
    await waitFor(() => assert.deepEqual(chips(r), ['Name Contains an']));
    await waitFor(() => assert.ok(!document.querySelector('.MuiPopover-root')));

    fireEvent.click(r.getByRole('button', { name: 'Edit filter: Name Contains an' }));
    const edit = await waitFor(() => r.getByRole('textbox', { name: 'Value' }));
    fireEvent.change(edit, { target: { value: 'be' } });
    key(edit, 'Enter');
    await waitFor(() => assert.deepEqual(chips(r), ['Name Contains be']));
});

test('#46.3 Space ticks a row and the header box, and only there', () => {
    const r = renderGrid({ columns, data, enableRowSelection: true, isRowSelectable: ({ row }) => row.id !== 3 });
    const ids = () => r.api().selection.getSelectionState().ids;
    act(() => cell(r, 2, '_selection').focus());
    assert.equal(key(document.activeElement, ' '), false, 'the page does not scroll');
    assert.deepEqual(ids(), ['2']);
    key(document.activeElement, ' ');
    assert.deepEqual(ids(), []);
    key(cell(r, 1, 'name'), ' ');
    assert.deepEqual(ids(), []);
    key(cell(r, 0, '_selection'), ' ');
    assert.ok(ids().length >= 2);
});

test('#46.4 focus after a remove: waits for the app, then the next chip', async () => {
    function App() {
        const [ext, setExt] = React.useState(['a', 'b']);
        const [, tick] = React.useState(0);
        return e(DataTable, { columns, data, enableFilterChips: true, externalFilters: ext.map((id) => ({ id, label: id, onRemove: () => { tick((n) => n + 1); setTimeout(() => act(() => setExt((x) => x.filter((v) => v !== id))), 40); } })) });
    }
    const r = render(e(App));
    const remove = r.getByRole('button', { name: 'Remove filter: a' });
    remove.focus();
    fireEvent.click(remove);
    await wait(80);
    assert.deepEqual(chips(r), ['b']);
    assert.equal(focusName(), 'Remove filter: b');
});

test('#46.4 with no Filter button, or a strip outside the grid, focus goes into the grid', async () => {
    const custom = renderGrid({ columns, data, enableColumnFilter: true, enableFilterChips: true, initialState: applied(rule('1', 'name', 'contains', 'n')), slots: { columnFilterControl: () => null } });
    fireEvent.click(custom.getByRole('button', { name: /Remove filter/ }));
    assert.ok(document.activeElement.matches('[role="grid"] [data-r]'), focusName());
    cleanup();

    const apiRef = React.createRef();
    const out = render(e('div', null, e(GridFilterChips, { apiRef }), e(DataTable, { apiRef, columns, data, enableColumnFilter: true, initialState: applied(rule('1', 'name', 'contains', 'n')) })));
    const remove = await waitFor(() => out.getByRole('button', { name: /Remove filter/ }));
    fireEvent.click(remove);
    await wait();
    assert.ok(document.activeElement.closest('[data-filter-button]'), focusName());
});

test('#46.5 dates in chips: valueFormatter, filterValueFormatter, the default', () => {
    const label = (due, r0 = rule('1', 'due', 'after', '2026-12-25')) => {
        const r = renderGrid({ columns: [columns[0], { accessorKey: 'due', header: 'Due', type: 'date', ...due }], data, enableColumnFilter: true, enableFilterChips: true, initialState: applied(r0) });
        const text = chips(r)[0];
        cleanup();
        return text;
    };
    const dmy = ({ value }) => { const d = new Date(value); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
    assert.equal(label({}), 'Due After Dec 25, 2026');
    assert.equal(label({ valueFormatter: dmy }), 'Due After 25/12/2026');
    assert.equal(label({ valueFormatter: dmy }, rule('1', 'due', 'between', { from: '2026-12-25', to: '2027-01-02' })), 'Due Between 25/12/2026 – 2/1/2027');
    assert.equal(label({ valueFormatter: ({ row }) => row.name }), 'Due After Dec 25, 2026', 'one that needs the row is not used');
    assert.equal(label({ valueFormatter: dmy, filterValueFormatter: (v) => `day ${v}` }), 'Due After day 2026-12-25');
});

// ── #45: the documented recipe (docs: State → Keep the view in the page address) ──────────
test('#45 recipe: view in the address, link wins over storage, Back restores, bad values ignored', async () => {
    const ids = new Set(columns.map((c) => c.accessorKey));
    const readView = () => {
        let v = {};
        try { v = JSON.parse(new URLSearchParams(location.search).get('grid') ?? '{}') ?? {}; } catch { /* a broken link: the plain list */ }
        const list = (x) => (Array.isArray(x) ? x : []);
        const filters = list(v.filters).filter((f) => ids.has(f?.columnId) && typeof f.operator === 'string').map((f, i) => ({ id: `url-${i}`, columnId: f.columnId, operator: f.operator, value: f.value ?? '' }));
        const logic = v.logic === 'OR' ? 'OR' : 'AND';
        return {
            columnFilter: { filters, logic, pendingFilters: filters, pendingLogic: logic },
            sorting: list(v.sorting).filter((s) => ids.has(s?.id)).map((s) => ({ id: s.id, desc: s.desc === true })),
            globalFilter: typeof v.search === 'string' ? v.search : '',
            pagination: { pageIndex: Number.isInteger(v.page) && v.page > 0 ? v.page : 0, pageSize: [1, 10, 25].includes(v.size) ? v.size : 10 },
        };
    };
    const writeView = (s) => {
        const view = {
            ...(s.columnFilter?.filters.length ? { filters: s.columnFilter.filters.map(({ columnId, operator, value }) => ({ columnId, operator, value })), logic: s.columnFilter.logic } : {}),
            ...(s.sorting?.length ? { sorting: s.sorting } : {}),
            ...(s.globalFilter ? { search: s.globalFilter } : {}),
            ...(s.pagination?.pageIndex ? { page: s.pagination.pageIndex } : {}),
            ...(s.pagination && s.pagination.pageSize !== 10 ? { size: s.pagination.pageSize } : {}),
        };
        const url = new URL(location.href);
        if (Object.keys(view).length) url.searchParams.set('grid', JSON.stringify(view)); else url.searchParams.delete('grid');
        if (url.href !== location.href) history.pushState(history.state, '', url);
    };
    const mount = () => renderGrid({ columns, data, enableColumnFilter: true, enablePagination: true, stateKey: 's45', persist: { include: [...LAYOUT_KEYS], debounceMs: 0 }, initialState: readView(), onDataStateChange: writeView });
    const names = (r) => h.columnText(r.container, 'name');

    const r = mount();
    assert.equal(location.search, '');
    await act(async () => { r.api().filtering.setColumnFilters({ filters: [rule('x', 'city', 'contains', 'Pune')], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' }, true); });
    await act(async () => { r.api().sorting.sortColumn('name', 'desc'); });
    assert.deepEqual(names(r), ['Cid', 'Ann']);
    const link = location.search;
    await wait();
    cleanup();

    history.replaceState(null, '', `/${link}`);
    const opened = mount();
    assert.deepEqual(names(opened), ['Cid', 'Ann'], 'the link opens the same list');
    history.replaceState(null, '', '/');
    await act(async () => { opened.api().layout.restoreLayout(readView()); }); // what the popstate handler does
    assert.deepEqual(names(opened), ['Ann', 'Ben', 'Cid']);
    assert.equal(location.search, '');
    cleanup();

    for (const bad of ['{', 'null', '{"filters":[{"columnId":"nope","operator":"equals"}],"sorting":5,"page":-3,"size":1e9}']) {
        history.replaceState(null, '', `/?grid=${encodeURIComponent(bad)}`);
        assert.equal(names(mount()).length, 3, bad);
        cleanup();
    }
});
