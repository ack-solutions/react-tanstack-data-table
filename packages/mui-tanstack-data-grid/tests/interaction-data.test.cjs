// Interaction tests (real DOM, real clicks): selection across pages, the page clamp, server
// load errors + Retry, onRefreshData, and the `data` prop vs local edits. These used to be
// checked by hand in a browser.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { renderGrid, fireEvent, waitFor, act, cleanup, columnText, React } = h;
test.afterEach(() => cleanup());

const rows = (n, tag = 'R') => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `${tag}${i + 1}` }));
const columns = [{ accessorKey: 'name', header: 'Name' }];
const paged = { enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 10 } } };
const nextPage = (r) => fireEvent.click(r.getByRole('button', { name: /next page/i }));
const selectedIds = (r) => [...r.api().selection.getSelectionState().ids].sort((a, b) => a - b);

test('header checkbox on page 2 keeps the rows picked on page 1, and unticking clears only page 2', () => {
    const r = renderGrid({ columns, data: rows(25), enableRowSelection: true, ...paged });
    const [first, second] = r.getAllByRole('checkbox', { name: 'Select row' });
    fireEvent.click(first);
    fireEvent.click(second);
    nextPage(r);
    const header = r.getByRole('checkbox', { name: 'Select all rows' });
    assert.equal(header.getAttribute('data-indeterminate'), 'false', 'page 2 has nothing selected, so not half-checked');
    fireEvent.click(header);
    assert.deepEqual(selectedIds(r), ['1', '2', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']);
    fireEvent.click(r.getByRole('checkbox', { name: 'Select all rows' }));
    assert.deepEqual(selectedIds(r), ['1', '2']);
});

test('deleting the only row on the last page moves to the previous page', async () => {
    const r = renderGrid({ columns, data: rows(21), ...paged });
    act(() => r.api().pagination.goToLastPage());
    assert.deepEqual(columnText(r.container, 'name'), ['R21']);
    act(() => r.api().data.deleteRow('21'));
    await waitFor(() => assert.equal(columnText(r.container, 'name')[0], 'R11'));
    assert.match(r.container.textContent, /11–20 of 20/);
});

test('goToPage clamps out-of-range pages', () => {
    const r = renderGrid({ columns, data: rows(25), ...paged });
    act(() => r.api().pagination.goToPage(99));
    assert.equal(columnText(r.container, 'name')[0], 'R21');
    act(() => r.api().pagination.goToPage(-5));
    assert.equal(columnText(r.container, 'name')[0], 'R1');
});

test('server: a failed first load shows the error overlay; Retry recovers', async () => {
    let fail = true;
    const errors = [];
    const r = renderGrid({
        columns, dataMode: 'server', ...paged,
        onFetchData: async ({ pagination }) => {
            if (fail) throw new Error('boom');
            return { data: rows(25).slice(pagination.pageIndex * 10, pagination.pageIndex * 10 + 10), total: 25 };
        },
        onFetchError: (e) => errors.push(e.message),
    });
    await waitFor(() => r.getByRole('alert'));
    assert.equal(r.getByRole('alert').textContent, "Couldn't load the data.");
    assert.deepEqual(errors, ['boom']);
    fail = false;
    fireEvent.click(r.getByRole('button', { name: 'Retry' }));
    await waitFor(() => assert.equal(columnText(r.container, 'name')[0], 'R1'));
    assert.equal(r.queryByRole('alert'), null);
});

test('server: a failed refresh keeps the rows on screen and reports the error', async () => {
    let fail = false;
    const errors = [];
    const unhandled = [];
    const onUnhandled = (e) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
        const r = renderGrid({
            columns, dataMode: 'server', ...paged, enableRefresh: true,
            onFetchData: async () => { if (fail) throw new Error('down'); return { data: rows(10), total: 10 }; },
            onFetchError: (e) => errors.push(e.message),
        });
        await waitFor(() => assert.equal(columnText(r.container, 'name').length, 10));
        fail = true;
        fireEvent.click(r.getByRole('button', { name: 'Refresh data' }));
        await waitFor(() => assert.deepEqual(errors, ['down']));
        assert.equal(columnText(r.container, 'name').length, 10, 'rows kept');
        assert.equal(r.queryByRole('alert'), null, 'no overlay while rows are shown');
        await new Promise((res) => setTimeout(res, 20));
        assert.deepEqual(unhandled, [], 'no unhandled promise rejection');
    } finally {
        process.off('unhandledRejection', onUnhandled);
    }
});

test('the Refresh button calls onRefreshData with the current query', async () => {
    const calls = [];
    const r = renderGrid({ columns, data: rows(5), enableRefresh: true, onRefreshData: (ctx) => calls.push(ctx) });
    fireEvent.click(r.getByRole('button', { name: 'Refresh data' }));
    await waitFor(() => assert.equal(calls.length, 1));
    assert.equal(calls[0].options.reason, 'refresh');
    assert.ok(calls[0].filters && 'globalFilter' in calls[0].filters);
});

test('data prop vs local edits: same rows keep the edit, new rows replace it', () => {
    const original = rows(3);
    const apiRef = React.createRef();
    const el = (data) => React.createElement(h.DataTable, { apiRef, columns, data });
    const r = h.render(el(original));
    act(() => apiRef.current.data.updateRow('2', { name: 'EDITED' }));
    assert.deepEqual(columnText(r.container, 'name'), ['R1', 'EDITED', 'R3']);
    r.rerender(el([...original])); // a new array with the SAME rows (e.g. data={rows.filter(…)})
    assert.deepEqual(columnText(r.container, 'name'), ['R1', 'EDITED', 'R3'], 'local edit kept');
    r.rerender(el(rows(3, 'N'))); // genuinely new rows (a refetch)
    assert.deepEqual(columnText(r.container, 'name'), ['N1', 'N2', 'N3'], 'new data shown');
});

test('api.data.getRowData finds a row on another page', () => {
    const r = renderGrid({ columns, data: rows(25), ...paged });
    assert.equal(r.api().data.getRowData('23').name, 'R23');
});
