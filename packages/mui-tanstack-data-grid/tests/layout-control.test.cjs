// #19: the Layout control — one saved layout on the views engine and the existing writer.
// Auto / manual saving, browser storage and a backend (onLayoutSave), save failures, one save
// in flight, stale responses, a controlled `savedLayout`, Restore original after a reload,
// and layout state kept apart from query state.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, waitFor, cleanup } = h;
test.afterEach(() => { cleanup(); localStorage.clear(); });

const columns = [
    { accessorKey: 'a', header: 'A' },
    { accessorKey: 'b', header: 'B' },
    { accessorKey: 'c', header: 'C' },
];
const data = [{ id: 1, a: 'x', b: 'y', c: 'z' }, { id: 2, a: 'p', b: 'q', c: 'r' }];
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const stored = (key) => JSON.parse(localStorage.getItem(`dt:${key}`) ?? 'null');

function mount(props = {}) {
    const apiRef = React.createRef();
    const el = (p) => React.createElement(DataTable, { apiRef, columns, data, enableColumnVisibility: true, enableSorting: true, ...p });
    const r = render(el(props));
    const button = () => r.container.querySelector('button[aria-label^="Layout"]');
    const openMenu = async () => {
        fireEvent.click(button());
        await wait(10);
        return [...document.querySelectorAll('[role="menu"] [role="menuitem"]')];
    };
    const item = (items, name) => items.find((i) => i.textContent === name);
    const menuText = () => document.querySelector('[role="menu"]')?.textContent ?? '';
    return { ...r, api: () => apiRef.current, button, openMenu, item, menuText, update: (p) => r.rerender(el({ ...props, ...p })) };
}
const hide = (r, id) => act(() => r.api().columnVisibility.hideColumn(id));
const visibleHeaders = (c) => [...c.querySelectorAll('[role="columnheader"][data-col-id]')].map((el) => el.getAttribute('data-col-id'));

// ── When the control shows ─────────────────────────────────────────────────────────────

test('shown when the grid can save and the toolbar is on; hidden otherwise, and with saved views', () => {
    assert.ok(mount({ stateKey: 'g1' }).button(), 'stateKey + toolbar');
    cleanup();
    assert.equal(mount({}).button(), null, 'nothing to save to');
    cleanup();
    assert.equal(mount({ stateKey: 'g2', enableSavedViews: true }).button(), null, 'the Views control instead');
    cleanup();
    assert.equal(mount({ stateKey: 'g3', enableLayoutControl: false }).button(), null, 'opt out');
    cleanup();
    const r = mount({ enableColumnVisibility: false, enableSorting: false, enableGlobalFilter: false, enableLayoutControl: true, onLayoutSave: () => {} });
    assert.ok(r.button(), 'true shows the toolbar for it');
});

// ── Auto mode ──────────────────────────────────────────────────────────────────────────

test('auto + storage: every change is kept, the menu says so and offers only Restore original', async () => {
    const r = mount({ stateKey: 'auto', persist: { debounceMs: 20 } });
    hide(r, 'b');
    await wait(60);
    assert.deepEqual(stored('auto').columnVisibility, { b: false });
    const items = await r.openMenu();
    assert.match(r.menuText(), /Saved automatically/);
    assert.deepEqual(items.map((i) => i.textContent), ['Restore original layout']);
    assert.equal(r.button().getAttribute('aria-label'), 'Layout', 'no unsaved badge in auto mode');
});

test('auto + backend: one debounced save per pause, with the layout only (no query state)', async () => {
    const saves = [];
    const r = mount({ onLayoutSave: (l) => { saves.push(l); }, persist: { debounceMs: 30 } });
    hide(r, 'a');
    act(() => r.api().columnResizing.resizeColumn('b', 222));
    act(() => r.api().sorting.setSorting([{ id: 'c', desc: true }]));
    await wait(80);
    assert.equal(saves.length, 1, 'one save for the burst');
    assert.deepEqual(saves[0].columnVisibility, { a: false });
    assert.equal(saves[0].columnSizing.b, 222);
    assert.ok(!('sorting' in saves[0]) && !('columnFilter' in saves[0]) && !('pagination' in saves[0]), 'query state is not part of the layout');
    act(() => r.api().sorting.setSorting([{ id: 'a', desc: false }]));
    await wait(80);
    assert.equal(saves.length, 1, 'a sorting change alone does not save the layout');
});

test('auto + backend: one save in flight; changes meanwhile go out as one trailing save, in order', async () => {
    const calls = [];
    let release;
    const r = mount({ persist: { debounceMs: 10 }, onLayoutSave: (l) => { calls.push(l); return new Promise((res) => { release = res; }); } });
    hide(r, 'a');
    await wait(40);
    assert.equal(calls.length, 1);
    assert.equal(r.api().layout.getSaveStatus(), 'saving');
    hide(r, 'b');
    await wait(40);
    hide(r, 'c');
    await wait(40);
    assert.equal(calls.length, 1, 'nothing else is sent while the first save is pending');
    await act(async () => { release(); await Promise.resolve(); });
    await wait(10);
    assert.equal(calls.length, 2, 'one trailing save');
    assert.deepEqual(calls[1].columnVisibility, { a: false, b: false, c: false }, 'with the latest layout');
    await act(async () => { release(); await Promise.resolve(); });
    await wait(10);
    assert.equal(r.api().layout.getSaveStatus(), 'saved');
    assert.equal(r.api().layout.isDirty(), false);
});

test('auto + backend: a failed save keeps the layout unsaved and offers Try again', async () => {
    let fail = true;
    const r = mount({ persist: { debounceMs: 10 }, onLayoutSave: () => (fail ? Promise.reject(new Error('offline')) : Promise.resolve()) });
    hide(r, 'a');
    await wait(40);
    assert.equal(r.api().layout.getSaveStatus(), 'error');
    assert.equal(r.api().layout.isDirty(), true, 'never marked saved');
    assert.equal(r.button().getAttribute('aria-label'), 'Layout, unsaved changes');
    const items = await r.openMenu();
    assert.match(r.menuText(), /Couldn't save the layout/);
    fail = false;
    fireEvent.click(r.item(items, 'Try again'));
    await wait(20);
    assert.equal(r.api().layout.getSaveStatus(), 'saved');
    assert.equal(r.api().layout.isDirty(), false);
});

test('a save that resolves after unmount is ignored (no state update on an unmounted grid)', async () => {
    let release;
    const errors = [];
    const orig = console.error;
    console.error = (...a) => errors.push(a.join(' '));
    try {
        const r = mount({ layoutSave: 'manual', onLayoutSave: () => new Promise((res) => { release = res; }) });
        hide(r, 'a');
        act(() => r.api().layout.save());
        r.unmount();
        await act(async () => { release(); await Promise.resolve(); });
        assert.deepEqual(errors.filter((e) => /unmounted/.test(e)), []);
    } finally {
        console.error = orig;
    }
});

// ── Manual mode ────────────────────────────────────────────────────────────────────────

test('manual + storage: an unsaved change never reaches storage; Save writes it', async () => {
    const r = mount({ stateKey: 'man', layoutSave: 'manual', persist: { debounceMs: 20 } });
    hide(r, 'b');
    act(() => r.api().sorting.setSorting([{ id: 'a', desc: true }]));
    await wait(60);
    const before = stored('man');
    assert.deepEqual(before.columnVisibility ?? {}, {}, 'the hidden column is not stored yet');
    assert.deepEqual(before.sorting, [{ id: 'a', desc: true }], 'query state persists as before');
    assert.equal(r.button().getAttribute('aria-label'), 'Layout, unsaved changes');
    const items = await r.openMenu();
    assert.match(r.menuText(), /Unsaved changes/);
    assert.match(r.menuText(), /Hidden columns/, 'what changed');
    fireEvent.click(r.item(items, 'Save layout'));
    await wait(60);
    assert.deepEqual(stored('man').columnVisibility, { b: false });
    assert.equal(r.api().layout.getSaveStatus(), 'saved');
    assert.equal(r.button().getAttribute('aria-label'), 'Layout');
});

test('manual: Discard goes back to the saved layout; it never writes', async () => {
    const saves = [];
    const r = mount({ layoutSave: 'manual', savedLayout: { columnVisibility: { c: false } }, onLayoutSave: (l) => { saves.push(l); } });
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b'], 'the saved layout is applied');
    hide(r, 'a');
    assert.deepEqual(visibleHeaders(r.container), ['b']);
    const items = await r.openMenu();
    fireEvent.click(r.item(items, 'Discard changes'));
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b']);
    assert.equal(saves.length, 0);
    assert.equal(r.api().layout.isDirty(), false);
});

test('manual + backend: a failed Save keeps the baseline; the reload still shows the old layout', async () => {
    const r = mount({ layoutSave: 'manual', stateKey: 'mf', persist: { debounceMs: 10 }, onLayoutSave: () => Promise.reject(new Error('500')) });
    hide(r, 'a');
    act(() => r.api().layout.save());
    await wait(40);
    assert.equal(r.api().layout.getSaveStatus(), 'error');
    assert.equal(r.api().layout.isDirty(), true);
    assert.deepEqual(r.api().layout.getSavedLayout().columnVisibility, {}, 'the saved layout is unchanged');
    assert.deepEqual(stored('mf')?.columnVisibility ?? {}, {}, 'storage mirrors the saved layout, not the failed one');
});

test('manual + storage: a refused storage write is reported, not marked saved', async () => {
    let refuse = false;
    const mem = new Map();
    const storage = {
        getItem: (k) => mem.get(k) ?? null,
        setItem: (k, v) => { if (refuse) throw new Error('QuotaExceededError'); mem.set(k, v); },
        removeItem: (k) => mem.delete(k),
    };
    const r = mount({ stateKey: 'full', layoutSave: 'manual', persist: { debounceMs: 10, storage } });
    hide(r, 'a');
    refuse = true;
    act(() => r.api().layout.save());
    await wait(40);
    assert.equal(r.api().layout.getSaveStatus(), 'error');
    assert.equal(r.api().layout.isDirty(), true);
    assert.deepEqual(r.api().layout.getSavedLayout().columnVisibility, {}, 'the baseline is put back');
});

test('Save is off in pivot mode', async () => {
    const saves = [];
    const r = mount({ layoutSave: 'manual', onLayoutSave: (l) => saves.push(l), enablePivoting: true, columns: [...columns, { accessorKey: 'n', header: 'N', type: 'number' }] });
    hide(r, 'a');
    act(() => r.api().pivot.setPivotModel({ rows: ['a'], columns: ['b'], values: [{ field: 'n', aggregation: 'sum' }] }));
    await wait(10);
    act(() => r.api().layout.save());
    await wait(10);
    assert.equal(saves.length, 0);
});

// ── savedLayout from a backend ─────────────────────────────────────────────────────────

test('savedLayout loaded later is applied when the user has not changed anything', async () => {
    const r = mount({ layoutSave: 'manual', savedLayout: undefined, onLayoutSave: () => {} });
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b', 'c']);
    r.update({ savedLayout: { columnVisibility: { b: false } } });
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'c']);
    assert.equal(r.api().layout.isDirty(), false);
});

test('savedLayout arriving after a user change only moves the baseline (nothing is lost)', async () => {
    const r = mount({ layoutSave: 'manual', savedLayout: undefined, onLayoutSave: () => {} });
    hide(r, 'a');
    r.update({ savedLayout: { columnVisibility: { c: false } } });
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['b', 'c'], "the user's change stays");
    assert.deepEqual(r.api().layout.getSavedLayout().columnVisibility, { c: false });
    assert.equal(r.api().layout.isDirty(), true);
});

test('savedLayout: null means nothing saved; an equal new object is not re-applied', async () => {
    const r = mount({ layoutSave: 'manual', savedLayout: null, onLayoutSave: () => {} });
    assert.equal(r.api().layout.isDirty(), false);
    r.update({ savedLayout: { columnVisibility: { b: false } } });
    await wait(10);
    hide(r, 'a');
    r.update({ savedLayout: { columnVisibility: { b: false } } }); // same value, new object
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['c'], 'the user change is kept');
});

test('dirty compares by value: undoing a change clears it; onLayoutDirtyChange fires on flips only', async () => {
    const flips = [];
    const r = mount({ layoutSave: 'manual', onLayoutSave: () => {}, onLayoutDirtyChange: (d) => flips.push(d) });
    hide(r, 'a');
    hide(r, 'b');
    act(() => r.api().columnVisibility.showColumn('a'));
    act(() => r.api().columnVisibility.showColumn('b'));
    await wait(10);
    assert.equal(r.api().layout.isDirty(), false);
    assert.deepEqual(flips, [true, false]);
});

// ── Restore original + reload ──────────────────────────────────────────────────────────

test('Restore original after a reload: back to initialState, hidden columns and density included; query kept', async () => {
    localStorage.setItem('dt:ro', JSON.stringify({ columnVisibility: { a: false }, density: 'compact', sorting: [{ id: 'b', desc: true }] }));
    const r = mount({ stateKey: 'ro', persist: { debounceMs: 20 }, initialState: { columnVisibility: { c: false } } });
    assert.deepEqual(visibleHeaders(r.container), ['b', 'c'], 'the stored layout seeds the grid');
    const items = await r.openMenu();
    fireEvent.click(r.item(items, 'Restore original layout'));
    await wait(60);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b'], 'initialState, not the stored layout');
    assert.equal(r.container.querySelector('[data-density]').getAttribute('data-density'), 'standard');
    assert.deepEqual(r.api().state.getTableState().sorting, [{ id: 'b', desc: true }], 'sorting is query state: kept');
    const s = stored('ro');
    assert.ok(s.columnVisibility.c === false && s.columnVisibility.a !== false, 'auto mode stores the restored layout');
    assert.equal(s.density, undefined, 'the default density is not stored (#24): a reload uses the default');
});

test('manual: Restore original stays unsaved until Save (one click cannot destroy the saved layout)', async () => {
    localStorage.setItem('dt:rm', JSON.stringify({ columnVisibility: { a: false } }));
    const r = mount({ stateKey: 'rm', layoutSave: 'manual', persist: { debounceMs: 20 } });
    act(() => r.api().layout.restoreOriginal());
    await wait(60);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b', 'c']);
    assert.equal(r.api().layout.isDirty(), true);
    assert.deepEqual(stored('rm').columnVisibility, { a: false }, 'storage still has the saved layout');
});

test('Restore original right after a change is not overwritten by the pending write', async () => {
    const r = mount({ stateKey: 'rp', persist: { debounceMs: 50 } });
    hide(r, 'a');
    act(() => r.api().layout.restoreOriginal());
    await wait(120);
    assert.notEqual(stored('rp')?.columnVisibility?.a, false);
});

test('Restore original is disabled at the original layout; the menu lists Save / Discard only in manual', async () => {
    const r = mount({ layoutSave: 'manual', onLayoutSave: () => {} });
    const items = await r.openMenu();
    assert.deepEqual(items.map((i) => i.textContent), ['Save layout', 'Discard changes', 'Restore original layout']);
    assert.ok(items.every((i) => i.getAttribute('aria-disabled') === 'true'), 'nothing to do yet');
});

// ── Customisation ──────────────────────────────────────────────────────────────────────

test('locale, slot and renderToolbar placement', () => {
    const Custom = ({ engine }) => React.createElement('span', { 'data-testid': 'lc' }, String(engine.derived.layout.dirty));
    let r = mount({ stateKey: 'l1', localeText: { toolbarLayout: 'Disposition' } });
    assert.ok(r.container.querySelector('button[aria-label="Disposition"]'));
    cleanup();
    r = mount({ stateKey: 'l2', slots: { layoutControl: Custom } });
    assert.equal(r.getByTestId('lc').textContent, 'false');
    cleanup();
    r = mount({ stateKey: 'l3', renderToolbar: (c) => React.createElement('div', { 'data-testid': 'tb' }, c.layout) });
    assert.ok(r.getByTestId('tb').querySelector('button[aria-label="Layout"]'));
});

test('RTL: popups portaled to <body> follow the theme direction (no dir on the page needed)', async () => {
    const { ThemeProvider, createTheme } = require(require.resolve('@mui/material/styles', { paths: [process.cwd()] }));
    const r = render(React.createElement(ThemeProvider, { theme: createTheme({ direction: 'rtl' }) },
        React.createElement(DataTable, { columns, data, stateKey: 'rtl', enableColumnFilter: true, enableDensitySelector: true, enableColumnVisibility: true })));
    for (const name of ['Layout', 'Density', 'Filter', 'Columns']) {
        const button = r.container.querySelector(`button[aria-label^="${name}"]`);
        assert.ok(button, name);
        fireEvent.click(button);
        await wait(10);
        const popup = [...document.body.children].filter((el) => el.getAttribute('role') === 'presentation').pop();
        assert.equal(popup?.getAttribute('dir'), 'rtl', `${name} popup`);
        fireEvent.keyDown(popup, { key: 'Escape' });
        await wait(10);
    }
});

test('manual: sorting, filtering and paging never make the layout dirty', async () => {
    const r = mount({ layoutSave: 'manual', onLayoutSave: () => {}, enablePagination: true });
    act(() => r.api().sorting.setSorting([{ id: 'a', desc: true }]));
    act(() => r.api().filtering.setGlobalFilter('x'));
    await wait(10);
    assert.equal(r.api().layout.isDirty(), false);
    assert.equal(r.button().getAttribute('aria-label'), 'Layout');
});

test('a saved layout naming an unknown column is applied without it', async () => {
    const r = mount({ layoutSave: 'manual', onLayoutSave: () => {}, savedLayout: { columnVisibility: { b: false, gone: false }, columnSizing: { gone: 300 } } });
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'c']);
});

test('the app echoing the saved layout back into savedLayout causes no extra apply or save', async () => {
    const saves = [];
    let saved;
    const r = mount({ layoutSave: 'manual', savedLayout: null, onLayoutSave: (l) => { saves.push(l); saved = l; } });
    hide(r, 'a');
    act(() => r.api().layout.save());
    await wait(10);
    hide(r, 'b'); // a change after the save, before the echo arrives
    r.update({ savedLayout: JSON.parse(JSON.stringify(saved)) });
    await wait(10);
    assert.equal(saves.length, 1);
    assert.deepEqual(visibleHeaders(r.container), ['c'], 'the newer change is not undone by the echo');
    assert.equal(r.api().layout.isDirty(), true);
});

test('auto + backend: Restore original inside the debounce window is the last save', async () => {
    const saves = [];
    const r = mount({ persist: { debounceMs: 40 }, initialState: { columnVisibility: { c: false } }, onLayoutSave: (l) => { saves.push(l); } });
    hide(r, 'a');
    act(() => r.api().layout.restoreOriginal());
    await wait(100);
    assert.deepEqual(saves.at(-1)?.columnVisibility ?? { c: false }, { c: false });
    assert.ok(!saves.some((l) => l.columnVisibility.a === false), 'the superseded change was never sent');
});

test('a controlled density prop is not part of the layout', async () => {
    const saves = [];
    const r = mount({ density: 'compact', layoutSave: 'manual', onLayoutSave: (l) => { saves.push(l); } });
    hide(r, 'a');
    act(() => r.api().layout.save());
    await wait(10);
    assert.ok(!('density' in saves[0]));
});

test('pivot mode: Save stays reachable by keyboard and says why it is off', async () => {
    const r = mount({ layoutSave: 'manual', onLayoutSave: () => {}, enablePivoting: true, columns: [...columns, { accessorKey: 'n', header: 'N', type: 'number' }] });
    hide(r, 'a');
    act(() => r.api().pivot.setPivotModel({ rows: ['a'], columns: ['b'], values: [{ field: 'n', aggregation: 'sum' }] }));
    await wait(10);
    const items = await r.openMenu();
    const save = items.find((i) => i.textContent.startsWith('Save layout'));
    assert.equal(save.getAttribute('aria-disabled'), 'true');
    assert.match(save.textContent, /Turn off pivot mode to save the layout/);
    assert.notEqual(save.getAttribute('tabindex'), null, 'focusable while disabled');
});

test('toolbarVariant="text" shows the Layout label', () => {
    const r = mount({ stateKey: 'tv', toolbarVariant: 'text' });
    assert.ok([...r.container.querySelectorAll('button')].some((b) => b.textContent === 'Layout'));
});

// ── Issues #20–#25 (2.1.1) ───────────────────────────────────────────────────────────

test('#20 a moved column order is saved (auto) and makes the layout dirty (manual)', async () => {
    const saves = [];
    const r = mount({ enableColumnReordering: true, persist: { debounceMs: 10 }, onLayoutSave: (l) => { saves.push(l); } });
    act(() => r.api().columnOrdering.setColumnOrder(['b', 'a', 'c']));
    await wait(50);
    assert.deepEqual(saves.at(-1)?.columnOrder, ['b', 'a', 'c'], 'auto mode sends the move');
    r.update({ columns: [...columns] }); // a new columns array must not make the move look like the default
    hide(r, 'c');
    await wait(50);
    assert.deepEqual(saves.at(-1).columnOrder, ['b', 'a', 'c'], 'a later save keeps the order');
    cleanup();
    const m = mount({ enableColumnReordering: true, layoutSave: 'manual', onLayoutSave: () => {} });
    act(() => m.api().columnOrdering.setColumnOrder(['c', 'b', 'a']));
    await wait(10);
    assert.equal(m.api().layout.isDirty(), true);
    act(() => m.api().columnOrdering.setColumnOrder(['a', 'b', 'c']));
    await wait(10);
    assert.equal(m.api().layout.isDirty(), false, 'back to the defined order is clean again');
});

test('#20 after a reload the stored order is kept by the next save', async () => {
    localStorage.setItem('dt:o20', JSON.stringify({ columnOrder: ['c', 'b', 'a'] }));
    const r = mount({ stateKey: 'o20', enableColumnReordering: true, persist: { debounceMs: 10 } });
    hide(r, 'a');
    await wait(50);
    assert.deepEqual(stored('o20').columnOrder, ['c', 'b', 'a']);
});

test('#24 density equal to the default is not saved, so an app-wide default still applies', async () => {
    const saves = [];
    const r = mount({ defaultDensity: 'compact', persist: { debounceMs: 10 }, stateKey: 'd24', onLayoutSave: (l) => { saves.push(l); } });
    hide(r, 'a');
    await wait(50);
    assert.ok(!('density' in saves.at(-1)), 'the untouched density is not part of the layout');
    assert.ok(!('density' in stored('d24')), 'nor in browser storage');
    cleanup();
    // The app later changes its default: a grid whose layout was saved follows it.
    localStorage.setItem('dt:d24b', JSON.stringify({ columnVisibility: { a: false } }));
    const g = mount({ defaultDensity: 'comfortable', stateKey: 'd24b' });
    assert.equal(g.container.querySelector('[data-density]').getAttribute('data-density'), 'comfortable');
});

test('#24 a density the user chose is saved, restored over defaultDensity, and Discard returns to the default', async () => {
    const saves = [];
    const r = mount({ defaultDensity: 'standard', enableDensitySelector: true, layoutSave: 'manual', onLayoutSave: (l) => { saves.push(l); } });
    const density = () => r.container.querySelector('[data-density]').getAttribute('data-density');
    fireEvent.click(r.container.querySelector('button[aria-label="Density"]'));
    await wait(10);
    fireEvent.click([...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].find((i) => /Compact/.test(i.textContent)));
    await wait(10);
    assert.equal(density(), 'compact');
    assert.equal(r.api().layout.isDirty(), true);
    act(() => r.api().layout.discard());
    await wait(10);
    assert.equal(density(), 'standard', 'discard puts the default density back');
    cleanup();
    const s = mount({ defaultDensity: 'standard', layoutSave: 'manual', onLayoutSave: () => {}, savedLayout: { density: 'compact' } });
    await wait(10);
    assert.equal(s.container.querySelector('[data-density]').getAttribute('data-density'), 'compact', 'a saved non-default density wins');
});

test('#25 resets fire the change callbacks', () => {
    const calls = [];
    const r = mount({
        enableColumnReordering: true, enableColumnPinning: true,
        initialState: { columnOrder: ['a', 'b', 'c'], columnSizing: { a: 120 } },
        onColumnOrderChange: (v) => calls.push(['order', v]),
        onColumnSizingChange: (v) => calls.push(['sizing', v]),
        onColumnPinningChange: (v) => calls.push(['pinning', v]),
        onColumnVisibilityChange: (v) => calls.push(['visibility', v]),
    });
    act(() => r.api().columnOrdering.setColumnOrder(['c', 'b', 'a']));
    calls.length = 0;
    act(() => r.api().columnOrdering.resetColumnOrder());
    act(() => r.api().columnResizing.resetColumnSizing());
    act(() => r.api().columnPinning.resetColumnPinning());
    act(() => r.api().columnVisibility.resetColumnVisibility());
    assert.deepEqual(calls.map((c) => c[0]), ['order', 'sizing', 'pinning', 'visibility']);
    assert.deepEqual(calls[0][1], ['a', 'b', 'c']);
    assert.deepEqual(calls[1][1], { a: 120 });
    calls.length = 0;
    act(() => r.api().layout.resetLayout());
    assert.deepEqual(calls.map((c) => c[0]).sort(), ['order', 'pinning', 'sizing', 'visibility'], 'resetLayout too');
});

test('#23 LayoutControl is exported; #22 a wrapper makes Restore also reset the sort', async () => {
    const { LayoutControl } = require('../dist/esm/index.js');
    assert.equal(typeof LayoutControl, 'function');
    const LayoutWithSort = (props) => React.createElement(LayoutControl, {
        ...props,
        engine: { ...props.engine, api: { ...props.engine.api, layout: { ...props.engine.api.layout, restoreOriginal: () => { props.engine.api.layout.restoreOriginal(); props.engine.api.sorting.resetSorting(); } } } },
    });
    const r = mount({ stateKey: 'w22', initialState: { sorting: [{ id: 'a', desc: true }] }, slots: { layoutControl: LayoutWithSort } });
    act(() => r.api().sorting.setSorting([{ id: 'b', desc: false }]));
    hide(r, 'c');
    const items = await r.openMenu();
    fireEvent.click(r.item(items, 'Restore original layout'));
    await wait(10);
    assert.deepEqual(visibleHeaders(r.container), ['a', 'b', 'c']);
    assert.deepEqual(r.api().state.getTableState().sorting, [{ id: 'a', desc: true }], 'the sort is back to initialState');
});
