// #16: token overrides, row state, reset after a reload, pending persistence writes, and
// the quick-search timing. happy-dom runs the CSS cascade on the root element, so the token
// tests read real computed values (custom properties are not inherited by children there,
// so they are read on the root).
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ThemeProvider, createTheme } = require(require.resolve('@mui/material/styles', { paths: [process.cwd()] }));

const { React, DataTable, render, fireEvent, act, cleanup } = h;
test.afterEach(() => { cleanup(); localStorage.clear(); });

const columns = [{ accessorKey: 'a', header: 'A' }, { accessorKey: 'b', header: 'B' }];
const data = [{ id: 1, a: 'x', b: 'y' }, { id: 2, a: 'z', b: 'w' }];
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));

function mount(props = {}, theme) {
    const apiRef = React.createRef();
    const el = (p) => {
        const grid = React.createElement(DataTable, { apiRef, columns, data, ...p });
        return theme ? React.createElement(ThemeProvider, { theme }, grid) : grid;
    };
    const r = render(el(props));
    const root = () => r.container.querySelector('[data-density]');
    const token = (name) => getComputedStyle(root()).getPropertyValue(name).trim();
    return { ...r, api: () => apiRef.current, root, token, update: (p) => r.rerender(el(p)) };
}

// ── 1. Token priority ────────────────────────────────────────────────────────────────

test('token defaults come from the theme and are not inline on the root', () => {
    const t = createTheme({ palette: { primary: { main: '#7b1fa2' } } });
    const r = mount({}, t);
    assert.match(r.token('--dt-bulkbar-bg'), /#7b1fa2/, 'the bulk bar tint follows the primary colour');
    assert.equal(r.token('--dt-row-height'), '48px');
    assert.doesNotMatch(r.root().getAttribute('style') ?? '', /--dt-(border-color|bulkbar-bg|row-height)/, 'no token defaults inline');
});

test('each density sets its own tokens through data-density', () => {
    for (const [density, row, header] of [['compact', '36px', '36px'], ['standard', '48px', '44px'], ['comfortable', '60px', '52px']]) {
        const r = mount({ density });
        assert.equal(r.root().getAttribute('data-density'), density);
        assert.equal(r.token('--dt-row-height'), row, `${density} row height`);
        assert.equal(r.token('--dt-header-height'), header, `${density} header height`);
        cleanup();
    }
});

test('palette.tanstackDataGrid sets a token', () => {
    const t = createTheme({ palette: { tanstackDataGrid: { borderColor: 'rgb(1, 2, 3)', headerBg: 'rgb(4, 5, 6)' } } });
    const r = mount({}, t);
    assert.equal(r.token('--dt-border-color'), 'rgb(1, 2, 3)');
    assert.equal(r.token('--dt-header-bg'), 'rgb(4, 5, 6)');
});

test('styleOverrides.root beats the defaults, including a density token in every density', () => {
    const t = createTheme({ components: { MuiTanstackDataGrid: { styleOverrides: { root: { '--dt-border-color': 'red', '--dt-header-height': '50px' } } } } });
    for (const density of ['compact', 'standard', 'comfortable']) {
        const r = mount({ density }, t);
        assert.equal(r.token('--dt-border-color'), 'red');
        assert.equal(r.token('--dt-header-height'), '50px', `a plain override wins over the ${density} block`);
        cleanup();
    }
});

test('a per-density styleOverrides rule applies to that density only', () => {
    const t = createTheme({ components: { MuiTanstackDataGrid: { styleOverrides: { root: { '&[data-density="compact"]': { '--dt-header-height': '41px' } } } } } });
    assert.equal(mount({ density: 'compact' }, t).token('--dt-header-height'), '41px');
    cleanup();
    assert.equal(mount({ density: 'standard' }, t).token('--dt-header-height'), '44px');
});

test('sx beats styleOverrides, and slotProps.root.style beats sx', () => {
    const t = createTheme({ components: { MuiTanstackDataGrid: { styleOverrides: { root: { '--dt-bulkbar-bg': 'red', '--dt-radius': '2px' } } } } });
    const r = mount({ sx: { '--dt-bulkbar-bg': 'green', '--dt-radius': '3px' }, slotProps: { root: { style: { '--dt-radius': '4px' } } } }, t);
    assert.equal(r.token('--dt-bulkbar-bg'), 'green', 'sx over styleOverrides');
    assert.equal(r.token('--dt-radius'), '4px', 'slotProps.root.style over sx');
});

test('the rowHeight prop sets the row height, and slotProps.root.style can still override it', () => {
    assert.equal(mount({ rowHeight: 72, density: 'compact' }).token('--dt-row-height'), '72px');
    cleanup();
    assert.equal(mount({ rowHeight: 72, slotProps: { root: { style: { '--dt-row-height': '80px' } } } }).token('--dt-row-height'), '80px');
});

test('dark scheme defaults apply, and a palette override still wins in dark mode', () => {
    const dark = createTheme({ palette: { mode: 'dark' } });
    const r = mount({}, dark);
    assert.equal(r.token('--dt-header-bg'), dark.palette.grey[900]);
    assert.equal(r.token('--dt-row-bg-stripe'), 'rgba(255,255,255,0.03)');
    cleanup();
    const custom = createTheme({ palette: { mode: 'dark', tanstackDataGrid: { headerBg: 'rgb(9, 9, 9)' } } });
    assert.equal(mount({}, custom).token('--dt-header-bg'), 'rgb(9, 9, 9)');
});

// ── 3 / 4. Row state from data attributes ─────────────────────────────────────────────

test('rows carry their state as data attributes, not a per-row sx class', () => {
    const r = mount({ enableRowSelection: true, striped: true, onRowClick: () => {}, initialState: { selectionState: { ids: ['2'], type: 'include' } } });
    const rows = [...r.container.querySelectorAll('[role="row"]')].filter((row) => row.querySelector('[role="gridcell"]'));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].getAttribute('data-selected'), null);
    assert.equal(rows[1].getAttribute('data-selected'), 'true');
    assert.equal(rows[1].getAttribute('data-stripe'), 'true');
    assert.ok(rows.every((row) => row.getAttribute('data-hover') === 'true' && row.getAttribute('data-clickable') === 'true'));
    assert.equal(rows[0].className, rows[1].className, 'a selected row has the same classes (no per-row style object)');
});

test('a hovered selected row keeps the selected colour', () => {
    mount({ enableRowSelection: true });
    const rules = [...document.styleSheets].flatMap((ss) => [...ss.cssRules].map((rule) => rule.cssText));
    const hover = rules.findIndex((t) => /:where\(\[data-hover\]\):hover/.test(t) && t.includes('var(--dt-row-bg-hover)'));
    const selectedHover = rules.findIndex((t) => /:where\(\[data-selected\]\):hover/.test(t) && t.includes('var(--dt-row-bg-selected)'));
    assert.ok(hover >= 0 && selectedHover >= 0, 'both rules exist');
    assert.ok(selectedHover > hover, 'the selected + hover rule comes after the hover rule (same weight, so it wins)');
});

// ── 2. Reset after a reload, pending writes ───────────────────────────────────────────

const headerOrder = (c) => [...c.querySelectorAll('[role="columnheader"][data-col-id]')].map((el) => el.getAttribute('data-col-id'));

test('Reset layout returns to the original layout after a reload, not the saved one', () => {
    localStorage.setItem('dt:orders', JSON.stringify({ columnOrder: ['b', 'a'], columnSizing: { a: 300 }, columnVisibility: { b: true } }));
    const r = mount({ stateKey: 'orders', enableColumnReordering: true });
    assert.deepEqual(headerOrder(r.container), ['b', 'a'], 'the saved order is restored on mount');
    act(() => r.api().layout.reset());
    assert.deepEqual(headerOrder(r.container), ['a', 'b'], 'reset goes back to the original order');
    act(() => r.api().layout.resetLayout());
    assert.deepEqual(headerOrder(r.container), ['a', 'b']);
});

test('reset returns to initialState (the factory state), and query resets ignore the saved snapshot', () => {
    localStorage.setItem('dt:q', JSON.stringify({ columnOrder: ['b', 'a'], sorting: [{ id: 'b', desc: true }] }));
    const r = mount({ stateKey: 'q', enableColumnReordering: true, enableSorting: true, initialState: { columnOrder: ['a', 'b'], sorting: [{ id: 'a', desc: false }] } });
    assert.deepEqual(r.api().state.getTableState().sorting, [{ id: 'b', desc: true }], 'the saved sorting seeds the grid');
    act(() => r.api().sorting.resetSorting());
    assert.deepEqual(r.api().state.getTableState().sorting, [{ id: 'a', desc: false }], 'resetSorting returns to initialState, not the saved sorting');
});

test('a reset inside the debounce window is not overwritten by the older pending write', async () => {
    const r = mount({ stateKey: 'w', enableColumnReordering: true, persist: { debounceMs: 100 } });
    act(() => r.api().columnOrdering.setColumnOrder(['b', 'a']));
    act(() => r.api().layout.reset());
    await wait(200);
    const saved = JSON.parse(localStorage.getItem('dt:w'));
    assert.notDeepEqual(saved.columnOrder, ['b', 'a']);
});

test('a change made just before unmount is written, not dropped', () => {
    const r = mount({ stateKey: 'u', enableColumnReordering: true, persist: { debounceMs: 5000 } });
    act(() => r.api().columnOrdering.setColumnOrder(['b', 'a']));
    r.unmount();
    assert.deepEqual(JSON.parse(localStorage.getItem('dt:u')).columnOrder, ['b', 'a']);
});

// ── 5. Quick search timing ─────────────────────────────────────────────────────────────

// The default search is a visible field (2.1); the collapsed one opens from its icon button.
async function openSearch(r) {
    const button = r.queryByRole('button', { name: 'Search' });
    if (button) {
        fireEvent.click(button);
        await wait(10);
    }
    return r.getByRole('textbox', { name: 'Search' });
}

test('client mode: typing filters once after the wait; Enter and clear apply at once', async () => {
    const calls = [];
    const r = mount({ enableGlobalFilter: true, searchDebounceMs: 80, onGlobalFilterChange: (v) => calls.push(v) });
    const input = await openSearch(r);
    for (const v of ['x', 'xy', 'xyz']) fireEvent.change(input, { target: { value: v } });
    assert.deepEqual(calls, [], 'nothing yet');
    assert.equal(input.value, 'xyz', 'the field shows every key');
    await wait(150);
    assert.deepEqual(calls, ['xyz'], 'one engine update with the last value');
    fireEvent.change(input, { target: { value: 'q' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    assert.deepEqual(calls, ['xyz', 'q'], 'Enter applies at once');
    fireEvent.click(r.getByRole('button', { name: 'Clear search' }));
    assert.deepEqual(calls, ['xyz', 'q', ''], 'clear applies at once');
    await wait(150);
    assert.deepEqual(calls, ['xyz', 'q', ''], 'and nothing is applied twice');
});

test('searchDebounceMs={0} filters on every key (2.0 timing)', async () => {
    const calls = [];
    const r = mount({ enableGlobalFilter: true, searchDebounceMs: 0, onGlobalFilterChange: (v) => calls.push(v) });
    const input = await openSearch(r);
    for (const v of ['x', 'xy']) fireEvent.change(input, { target: { value: v } });
    assert.deepEqual(calls, ['x', 'xy']);
});

test('server mode adds no wait of its own (the fetch delay is the only one)', async () => {
    const calls = [];
    const r = mount({ enableGlobalFilter: true, dataMode: 'server', initialLoadData: false, onFetchData: async () => ({ data, total: 2 }), onGlobalFilterChange: (v) => calls.push(v) });
    const input = await openSearch(r);
    fireEvent.change(input, { target: { value: 'x' } });
    assert.deepEqual(calls, ['x'], 'passed straight to the engine');
});

test('a global filter set from outside replaces the field value', async () => {
    const r = mount({ enableGlobalFilter: true });
    const input = await openSearch(r);
    act(() => r.api().filtering.setGlobalFilter('from-api'));
    assert.equal(r.container.querySelector('input').value, 'from-api');
    assert.ok(input);
});
