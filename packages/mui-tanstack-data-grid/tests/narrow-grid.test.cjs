// A narrow grid: the toolbar's More menu (#30), the column menu laid over its heading, and the
// group with no value kept last (#29).
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, DataTable, render, fireEvent, cleanup, screen } = h;
test.afterEach(() => cleanup());

const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'team', header: 'Team', groupEmptyLast: true, cell: ({ getValue }) => getValue() ?? 'No team' },
    { accessorKey: 'score', header: 'Score', type: 'number', aggregation: 'sum' },
];
const data = [
    { id: 1, name: 'Ann', team: undefined, score: 90 },
    { id: 2, name: 'Ben', team: 'Red', score: 20 },
    { id: 3, name: 'Cal', team: 'Blue', score: 5 },
    { id: 4, name: 'Dee', team: 'Red', score: 1 },
];
const toolbar = { enableColumnVisibility: true, enableExport: true, enableDensitySelector: true, enableReset: true, enableRefresh: true };
const mount = (props) => {
    const apiRef = React.createRef();
    const r = render(React.createElement(DataTable, { apiRef, columns, data, ...props }));
    return { ...r, api: () => apiRef.current };
};
const labels = (c) => [...c.querySelectorAll('[data-group-label]')].map((l) => l.textContent.replace(/\s+/g, ' ').trim());
const buttonNames = (c) => [...c.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label'));

test('without toolbarOverflow every control keeps its own button, and there is no More', () => {
    const r = mount(toolbar);
    const names = buttonNames(r.container);
    for (const name of ['Columns', 'Density', 'Export', 'Reset layout']) assert.ok(names.includes(name), name);
    assert.ok(!names.includes('More'));
});

test('toolbarOverflow keeps the listed controls and puts the rest under More, each opening what its button opens', () => {
    const r = mount({ ...toolbar, toolbarOverflow: { keep: ['export'] } });
    const names = buttonNames(r.container);
    assert.ok(names.includes('Export'), 'a kept control stays');
    assert.ok(names.includes('More'));
    for (const name of ['Columns', 'Density', 'Reset layout']) assert.ok(!names.includes(name), `${name} moved under More`);
    fireEvent.click(r.container.querySelector('button[aria-label="More"]'));
    const items = [...document.querySelectorAll('[data-more-item]')].map((i) => i.textContent);
    assert.deepEqual(items, ['Columns', 'Density', 'Refresh data', 'Reset layout']);
    fireEvent.click(document.querySelector('[data-more-item="density"]'));
    assert.ok(screen.getByRole('menuitem', { name: /Compact/ }), 'Density opens its own menu');
});

test('Manage columns from a heading opens the Columns panel when Columns is under More', () => {
    const r = mount({ ...toolbar, toolbarOverflow: {} });
    fireEvent.click(r.container.querySelector('[role="columnheader"][data-col-id="name"] button[aria-label="Column menu"]'));
    const manage = screen.queryByRole('menuitem', { name: /Manage columns/ });
    assert.ok(manage, 'the heading menu offers Manage columns');
    fireEvent.click(manage);
    assert.ok(document.querySelector('[role="dialog"], .MuiPopover-paper'), 'the Columns panel opens');
});

test('columnMenuOverlay lays the column menu over the end of its heading, taking no room', () => {
    const r = mount({ columnMenuOverlay: true });
    const menu = r.container.querySelector('[role="columnheader"][data-col-id="name"] [data-column-menu]');
    assert.ok(menu);
    assert.equal(getComputedStyle(menu).position, 'absolute');
    const plain = mount({});
    const inline = plain.container.querySelector('[role="columnheader"][data-col-id="name"] [data-column-menu]');
    assert.notEqual(getComputedStyle(inline).position, 'absolute', 'off by default');
});

test('groupEmptyLast keeps the group with no value last, sorted either way and unsorted', () => {
    const r = mount({ enableRowGrouping: true, initialState: { grouping: ['team'] } });
    assert.deepEqual(labels(r.container), ['Red(2)', 'Blue(1)', 'No team(1)']);
    const last = () => labels(r.container).at(-1);
    assert.match(last(), /^No team/, 'unsorted: last');
    r.api().sorting.setSorting([{ id: 'team', desc: false }]);
    assert.match(last(), /^No team/, 'A to Z: last');
    r.api().sorting.setSorting([{ id: 'team', desc: true }]);
    assert.match(last(), /^No team/, 'Z to A: last');
    r.api().sorting.setSorting([{ id: 'score', desc: true }]);
    assert.match(last(), /^No team/, 'by a subtotal: still last, though it is the largest');
});

test('without groupEmptyLast the empty group sorts with the others', () => {
    const cols = columns.map((c) => (c.accessorKey === 'team' ? { ...c, groupEmptyLast: undefined } : c));
    const apiRef = React.createRef();
    const r = render(React.createElement(DataTable, { apiRef, columns: cols, data, enableRowGrouping: true, initialState: { grouping: ['team'] } }));
    assert.match(labels(r.container)[0], /^No team/, 'first appearance comes first');
});
