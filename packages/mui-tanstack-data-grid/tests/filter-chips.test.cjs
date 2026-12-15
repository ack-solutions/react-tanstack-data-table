// #18: the search field variant, the active-filter chips strip and external filters.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, act, waitFor, cleanup, within, columnText } = h;
const { GridFilterChips } = require('../dist/esm/index.js');
test.afterEach(() => cleanup());

const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'amount', header: 'Amount', type: 'number' },
    { accessorKey: 'status', header: 'Status', type: 'select', options: [{ value: 'paid', label: 'Paid' }, { value: 'due', label: 'Due' }] },
    { accessorKey: 'created', header: 'Created', type: 'date' },
    { accessorKey: 'active', header: 'Active', type: 'boolean' },
];
const data = [
    { id: 1, name: 'Ann', amount: 10, status: 'paid', created: '2024-03-05', active: true },
    { id: 2, name: 'Bob', amount: 40, status: 'due', created: '2024-04-01', active: false },
    { id: 3, name: 'Cid', amount: 90, status: 'paid', created: '2024-05-20', active: true },
];
const rule = (id, columnId, operator, value) => ({ id, columnId, operator, value });
const applied = (filters, logic = 'AND') => ({ columnFilter: { filters, logic, pendingFilters: filters, pendingLogic: logic } });
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));

function mount(props = {}) {
    const apiRef = React.createRef();
    const el = (p) => React.createElement(DataTable, { apiRef, columns, data, enableColumnFilter: true, enableFilterChips: true, ...p });
    const r = render(el(props));
    const strip = () => r.container.querySelector('[role="group"][aria-label="Active filters"]');
    const chips = () => [...(strip()?.querySelectorAll('[data-chip]') ?? [])].map((c) => c.textContent);
    return { ...r, api: () => apiRef.current, strip, chips, update: (p) => r.rerender(el({ ...props, ...p })) };
}

// ── Strip visibility ───────────────────────────────────────────────────────────────────

test('the strip is off by default, even with applied rules', () => {
    const r = mount({ enableFilterChips: undefined, initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    assert.equal(r.strip(), null);
});

test('the strip shows applied rules only, never pending ones, and hides when empty', () => {
    const r = mount();
    assert.equal(r.strip(), null, 'nothing to show');
    act(() => r.api().table.getTable().addPendingColumnFilter('name', 'contains', 'b'));
    assert.equal(r.strip(), null, 'a pending rule is not a chip');
    act(() => r.api().table.getTable().applyPendingColumnFilters());
    return waitFor(() => assert.deepEqual(r.chips(), ['Name Contains b']));
});

test('labels: per type, between, select label, date format, boolean, no-value operators', () => {
    const r = mount({
        initialState: applied([
            rule('1', 'amount', 'between', { from: 10, to: 50 }),
            rule('2', 'status', 'equals', 'paid'),
            rule('3', 'created', 'after', '2024-03-05'),
            rule('4', 'name', 'isEmpty', ''),
            rule('5', 'active', 'is', 'true'),
            rule('6', 'status', 'in', ['paid', 'due']),
        ]),
    });
    assert.deepEqual(r.chips(), [
        'Amount Between 10 – 50',
        'Status Equals Paid',
        'Created After Mar 5, 2024',
        'Name Is empty',
        'Active Is True',
        'Status In Paid, Due',
    ]);
});

test('the applied logic shows once between chips', () => {
    const r = mount({ initialState: applied([rule('1', 'name', 'contains', 'a'), rule('2', 'amount', 'greaterThan', 5)], 'OR') });
    const logic = [...r.strip().querySelectorAll('.dt-filter-chips-logic')].map((e) => e.textContent);
    assert.deepEqual(logic, ['OR']);
});

// ── Remove, edit, Clear all ────────────────────────────────────────────────────────────

test('removing a chip updates the rows, the pending buffer and calls onColumnFilterChange once (applied)', () => {
    const calls = [];
    const r = mount({ onColumnFilterChange: (s, isApplied) => calls.push([s.filters.length, isApplied]), initialState: applied([rule('1', 'status', 'equals', 'paid'), rule('2', 'amount', 'greaterThan', 20)]) });
    assert.deepEqual(columnText(r.container, 'name'), ['Cid']);
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Amount Greater than 20' }));
    assert.deepEqual(columnText(r.container, 'name'), ['Ann', 'Cid']);
    assert.deepEqual(calls, [[1, true]]);
    const state = r.api().table.getTable().getColumnFilterState();
    assert.deepEqual(state.pendingFilters.map((f) => f.id), ['1'], 'reopening the filter panel will not bring the rule back');
});

test('editing a chip applies the new value; applying the same value does nothing', async () => {
    const calls = [];
    const r = mount({ onColumnFilterChange: (s, isApplied) => calls.push(isApplied), initialState: applied([rule('1', 'amount', 'greaterThan', 20)]) });
    fireEvent.click(r.getByRole('button', { name: 'Edit filter: Amount Greater than 20' }));
    const dialog = await waitFor(() => document.querySelector('.MuiPopover-paper'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    assert.deepEqual(calls, [], 'unchanged → no apply');
    fireEvent.click(r.getByRole('button', { name: 'Edit filter: Amount Greater than 20' }));
    const dialog2 = await waitFor(() => document.querySelector('.MuiPopover-paper'));
    fireEvent.change(within(dialog2).getByRole('spinbutton'), { target: { value: '50' } });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Apply' }));
    assert.deepEqual(calls, [true]);
    assert.deepEqual(r.chips(), ['Amount Greater than 50']);
    assert.deepEqual(columnText(r.container, 'name'), ['Cid']);
});

test('Clear all: grid rules, then every removable external filter, once; leaves search and fixed filters', () => {
    const calls = [];
    const external = [
        { id: 'period', label: 'Period: Last 30 days', onRemove: () => calls.push('period') },
        { id: 'tab', label: 'Tab: Open', onRemove: () => calls.push('tab') },
        { id: 'tenant', label: 'Tenant: ACME' },
    ];
    const r = mount({
        enableGlobalFilter: true,
        externalFilters: external,
        onColumnFilterChange: (s, isApplied) => calls.push(`grid:${s.filters.length}:${isApplied}`),
        initialState: { ...applied([rule('1', 'name', 'contains', 'a')]), globalFilter: 'n' },
    });
    fireEvent.click(r.getByRole('button', { name: 'Clear all' }));
    assert.deepEqual(calls, ['grid:0:true', 'period', 'tab']);
    assert.ok(!r.chips().includes('Name Contains a'), 'the grid rule is gone');
    assert.equal(r.api().state.getTableState().globalFilter, 'n', 'the quick search is not a chip and is kept');
    assert.ok(r.chips().includes('Tenant: ACME'), 'a filter without onRemove stays');
});

test('external chips: outlined, onEdit gets the chip element, no handler → no button', () => {
    let anchor = null;
    const r = mount({ externalFilters: [{ id: 'p', label: 'Period: 2024', onEdit: (el) => { anchor = el; } }, { id: 'fixed', label: 'Region: EU' }] });
    const chips = r.strip().querySelectorAll('[data-chip]');
    assert.ok([...chips].every((c) => c.hasAttribute('data-outlined')));
    fireEvent.click(r.getByRole('button', { name: 'Edit filter: Period: 2024' }));
    assert.ok(anchor instanceof HTMLElement);
    assert.equal(r.queryByRole('button', { name: 'Edit filter: Region: EU' }), null);
    assert.equal(r.queryByRole('button', { name: /Remove filter/ }), null, 'no onRemove → no cross');
    assert.equal(r.queryByRole('button', { name: 'Clear all' }), null, 'nothing removable → no Clear all');
});

test('external filters show without column filtering', () => {
    const r = mount({ enableColumnFilter: false, externalFilters: [{ id: 'p', label: 'Period: 2024', onRemove: () => {} }] });
    assert.deepEqual(r.chips(), ['Period: 2024']);
});

test('the toolbar Filter badge stays in sync with the chips', () => {
    const r = mount({ initialState: applied([rule('1', 'name', 'contains', 'a'), rule('2', 'amount', 'greaterThan', 5)]) });
    const badge = () => r.container.querySelector('[data-filter-button] .MuiBadge-badge')?.textContent;
    assert.equal(badge(), '2');
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Name Contains a' }));
    assert.equal(badge(), '1');
});

test('focus after removing: the next chip, then the Filter button', () => {
    const r = mount({ initialState: applied([rule('1', 'name', 'contains', 'a'), rule('2', 'amount', 'greaterThan', 5)]) });
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Name Contains a' }));
    assert.equal(document.activeElement?.getAttribute('aria-label'), 'Edit filter: Amount Greater than 5');
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Amount Greater than 5' }));
    assert.ok(document.activeElement?.closest('[data-filter-button]'), 'the strip is gone, so focus goes to the Filter button');
});

// ── Server mode: one request per action ────────────────────────────────────────────────

test('server mode: remove = one fetch; Clear all with an external refresh = one fetch', async () => {
    let fetches = 0;
    const apiRef = React.createRef();
    let period = 'p';
    const onFetchData = async () => { fetches += 1; return { data, total: 3 }; };
    const el = () => React.createElement(DataTable, {
        apiRef, columns, data: [], dataMode: 'server', onFetchData, enableColumnFilter: true, enableFilterChips: true,
        initialState: applied([rule('1', 'name', 'contains', 'a'), rule('2', 'amount', 'greaterThan', 5)]),
        externalFilters: period ? [{ id: 'p', label: 'Period', onRemove: () => { period = null; apiRef.current.data.refresh(); } }] : [],
    });
    const r = render(el());
    await wait(50);
    fetches = 0;
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Name Contains a' }));
    await wait(80);
    assert.equal(fetches, 1, 'one remove → one fetch');
    fetches = 0;
    fireEvent.click(r.getByRole('button', { name: 'Clear all' }));
    r.rerender(el());
    await wait(80);
    assert.equal(fetches, 1, 'Clear all (grid rule + external refresh) → one fetch');
});

// ── Search field, slots, standalone ────────────────────────────────────────────────────

test('search: a visible field by default; collapsed shows the icon button (2.0)', () => {
    let r = mount({ enableGlobalFilter: true });
    assert.ok(r.getByRole('textbox', { name: 'Search' }));
    assert.equal(r.queryByRole('button', { name: 'Search' }), null);
    cleanup();
    r = mount({ enableGlobalFilter: true, searchVariant: 'collapsed' });
    assert.ok(r.getByRole('button', { name: 'Search' }));
    assert.equal(r.queryByRole('textbox', { name: 'Search' }), null);
});

test('slots.filterChips replaces the strip and gets the filters; slotProps.filterChips styles the default', () => {
    let got = null;
    const Custom = (p) => { got = p; return React.createElement('div', { 'data-custom-chips': '' }); };
    let r = mount({ slots: { filterChips: Custom }, externalFilters: [{ id: 'x', label: 'X' }], initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    assert.ok(r.container.querySelector('[data-custom-chips]'));
    assert.equal(got.filters.length, 1);
    assert.equal(got.externalFilters[0].id, 'x');
    assert.equal(typeof got.api.filtering.setColumnFilters, 'function');
    cleanup();
    r = mount({ slotProps: { filterChips: { className: 'my-chips' } }, initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    assert.ok(r.strip().classList.contains('my-chips'));
});

test('<GridFilterChips apiRef> shows the same chips outside the grid', async () => {
    const apiRef = React.createRef();
    const r = render(React.createElement('div', null,
        React.createElement(GridFilterChips, { apiRef, externalFilters: [{ id: 'e', label: 'From page' }] }),
        React.createElement(DataTable, { apiRef, columns, data, enableColumnFilter: true, initialState: applied([rule('1', 'name', 'contains', 'a')]) }),
    ));
    await waitFor(() => assert.ok(r.container.querySelector('[role="group"][aria-label="Active filters"]')));
    const texts = [...r.container.querySelectorAll('[data-chip]')].map((c) => c.textContent);
    assert.deepEqual(texts, ['Name Contains a', 'From page']);
});

test('the strip and its edit popover render no rows', async () => {
    let renders = 0;
    const cols = [{ accessorKey: 'name', header: 'Name', cell: (c) => { renders += 1; return c.getValue(); } }];
    const r = mount({ columns: cols, initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    renders = 0;
    fireEvent.click(r.getByRole('button', { name: 'Edit filter: Name Contains a' }));
    await waitFor(() => document.querySelector('.MuiPopover-paper'));
    assert.equal(renders, 0);
});

// ── Accessibility, errors and combinations ────────────────────────────────────────────

const announcer = (c) => c.querySelector('[aria-live="polite"][aria-atomic="true"]')?.textContent ?? '';

test('adding or removing a chip is announced politely ("N filters applied")', async () => {
    const r = mount({ initialState: applied([rule('1', 'name', 'contains', 'a'), rule('2', 'status', 'equals', 'paid')]) });
    fireEvent.click(r.getByRole('button', { name: 'Remove filter: Name Contains a' }));
    await waitFor(() => assert.match(announcer(r.container), /^1 filter applied\. \d+ rows after filter$/));
    r.update({ externalFilters: [{ id: 'x', label: 'Region: EU' }] });
    await waitFor(() => assert.equal(announcer(r.container), '2 filters applied'));
});

test('a throwing external onRemove does not leave the grid half-cleared', () => {
    const r = mount({ initialState: applied([rule('1', 'name', 'contains', 'a')]), externalFilters: [{ id: 'x', label: 'Region: EU', onRemove: () => { throw new Error('app bug'); } }] });
    // React 19 reports an event handler's error (reportError) instead of throwing it out of click().
    const seen = [];
    const onError = (e) => { seen.push(e.error?.message ?? e.message); e.preventDefault(); };
    const origError = console.error;
    window.addEventListener('error', onError);
    console.error = () => {};
    try {
        try { act(() => { r.getByRole('button', { name: 'Clear all' }).click(); }); } catch (e) { seen.push(e.message); }
    } finally {
        window.removeEventListener('error', onError);
        console.error = origError;
    }
    assert.ok(seen.some((m) => /app bug/.test(m)), `the app's error surfaces: ${seen.join(' | ')}`);
    assert.deepEqual(r.api().table.getTable().getColumnFilterState().filters, [], "the grid's rules were cleared first");
});

test('combinations: a saved view updates the chips; text toolbar; renderToolbar; row grouping', async () => {
    let r = mount({ enableSavedViews: true, initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    const view = r.api().views.saveView('One rule');
    act(() => r.api().filtering.setColumnFilters({ filters: [], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' }, true));
    await waitFor(() => assert.equal(r.strip(), null));
    act(() => r.api().views.applyView(view.id));
    await waitFor(() => assert.deepEqual(r.chips(), ['Name Contains a']), 'applying a view brings its chips back');
    cleanup();
    r = mount({ toolbarVariant: 'text', initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    assert.deepEqual(r.chips(), ['Name Contains a']);
    cleanup();
    r = mount({ renderToolbar: () => React.createElement('div', null, 'custom'), initialState: applied([rule('1', 'name', 'contains', 'a')]) });
    assert.deepEqual(r.chips(), ['Name Contains a'], 'the strip renders under a custom toolbar');
    cleanup();
    r = mount({ enableRowGrouping: true, initialState: { ...applied([rule('1', 'status', 'equals', 'paid')]), grouping: ['status'] } });
    assert.deepEqual(r.chips(), ['Status Equals Paid'], 'with row grouping');
});
