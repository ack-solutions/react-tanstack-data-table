// Virtualization of a long page (2.4): `enableVirtualization` now draws only the rows in sight of the current
// page too, rows are measured once drawn, and `api.data.scrollToRow` brings a row of the page into view.
// jsdom has no layout, so the real scrolling is checked in a browser; here, what is drawn and what the API says.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { renderGrid, act, cleanup } = h;
test.afterEach(() => cleanup());

const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `R${i + 1}` }));
const columns = [{ accessorKey: 'name', header: 'Name' }];
const page = (size) => ({ enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: size } }, rowsPerPageOptions: [10, size] });
const bodyRows = (r) => r.container.querySelectorAll('[role="row"][data-row-id]');

test('a page of 500 rows draws them all without virtualization', () => {
    const r = renderGrid({ columns, data: rows(600), ...page(500) });
    assert.equal(bodyRows(r).length, 500);
});

test('with enableVirtualization a paginated page draws only a window of its rows', () => {
    const r = renderGrid({ columns, data: rows(600), ...page(500), enableVirtualization: true, height: 400 });
    const drawn = bodyRows(r).length;
    assert.ok(drawn < 500, `drew ${drawn} of 500`);
    // Each drawn row carries its place for the virtualizer to measure it.
    for (const row of bodyRows(r)) assert.notEqual(row.getAttribute('data-index'), null);
});

test('rows carry data-row-id, virtual or not', () => {
    const r = renderGrid({ columns, data: rows(5) });
    assert.deepEqual([...bodyRows(r)].map((row) => row.getAttribute('data-row-id')), ['1', '2', '3', '4', '5']);
    assert.equal(bodyRows(r)[0].getAttribute('data-index'), null, 'a row that is not virtual is not measured');
});

test('api.data.scrollToRow answers whether the row is among the rows shown', () => {
    const r = renderGrid({ columns, data: rows(600), ...page(500), enableVirtualization: true, height: 400 });
    let found;
    act(() => { found = r.api().data.scrollToRow('450', { align: 'center' }); });
    assert.equal(found, true, 'a row of the page far below the window');
    act(() => { found = r.api().data.scrollToRow('550'); });
    assert.equal(found, false, 'a row of another page');
});

test('api.data.scrollToRow without virtualization finds the drawn row', () => {
    const r = renderGrid({ columns, data: rows(20) });
    let found;
    act(() => { found = r.api().data.scrollToRow('12'); });
    assert.equal(found, true);
    act(() => { found = r.api().data.scrollToRow('99'); });
    assert.equal(found, false);
});
