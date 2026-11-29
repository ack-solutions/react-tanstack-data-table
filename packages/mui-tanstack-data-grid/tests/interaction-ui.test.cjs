// Interaction tests (real DOM, real events): row click vs `disableRowClick`, keyboard
// navigation, and inline editing in cell and row mode.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { renderGrid, fireEvent, waitFor, act, cleanup, columnText, React } = h;
test.afterEach(() => cleanup());

const data = [
    { id: 1, name: 'Ann', role: 'admin' },
    { id: 2, name: 'Ben', role: 'user' },
    { id: 3, name: 'Cal', role: 'user' },
];
const cell = (container, rowIndex, colId) =>
    container.querySelectorAll(`[role="gridcell"][data-col-id="${colId}"]`)[rowIndex];

test('row click: ordinary cells fire it; the checkbox cell and disableRowClick columns do not', () => {
    const clicks = [];
    const r = renderGrid({
        columns: [
            { accessorKey: 'name', header: 'Name' },
            { accessorKey: 'role', header: 'Role', disableRowClick: true, cell: (c) => React.createElement('button', null, c.getValue()) },
        ],
        data,
        enableRowSelection: true,
        onRowClick: (_e, row) => clicks.push(row.original.name),
    });
    fireEvent.click(cell(r.container, 0, 'name'));
    assert.deepEqual(clicks, ['Ann']);
    fireEvent.click(cell(r.container, 1, '_selection')); // a near-miss beside the checkbox
    fireEvent.click(cell(r.container, 1, 'role')); // the cell around the in-cell control
    fireEvent.click(r.getAllByRole('button', { name: 'user' })[0]); // the control itself
    assert.deepEqual(clicks, ['Ann'], 'none of those fired the row click');
    fireEvent.click(r.getAllByRole('checkbox', { name: 'Select row' })[2]);
    assert.deepEqual(r.api().selection.getSelectionState().ids, ['3'], 'the checkbox still selects');
    assert.deepEqual(clicks, ['Ann']);
});

test('keyboard: arrows move focus between cells; Enter toggles the checkbox in a selection cell', () => {
    const r = renderGrid({ columns: [{ accessorKey: 'name', header: 'Name' }], data, enableRowSelection: true });
    const start = cell(r.container, 0, 'name');
    act(() => start.focus());
    fireEvent.keyDown(start, { key: 'ArrowDown' });
    assert.equal(document.activeElement, cell(r.container, 1, 'name'));
    fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
    assert.equal(document.activeElement, cell(r.container, 1, '_selection'));
    fireEvent.keyDown(document.activeElement, { key: 'Enter' });
    assert.deepEqual(r.api().selection.getSelectionState().ids, ['2']);
});

test('cell edit: double-click opens the editor, Enter commits through processRowUpdate, Escape cancels', async () => {
    const saved = [];
    const r = renderGrid({
        columns: [{ accessorKey: 'name', header: 'Name', editable: true }],
        data,
        processRowUpdate: async (next) => { saved.push(next.name); return next; },
    });
    fireEvent.doubleClick(cell(r.container, 0, 'name'));
    const input = await waitFor(() => r.getByRole('textbox'));
    fireEvent.change(input, { target: { value: 'Anna' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => assert.equal(columnText(r.container, 'name')[0], 'Anna'));
    assert.deepEqual(saved, ['Anna']);

    fireEvent.doubleClick(cell(r.container, 1, 'name'));
    const second = await waitFor(() => r.getByRole('textbox'));
    fireEvent.change(second, { target: { value: 'nope' } });
    fireEvent.keyDown(second, { key: 'Escape' });
    await waitFor(() => assert.equal(r.queryByRole('textbox'), null));
    assert.equal(columnText(r.container, 'name')[1], 'Ben', 'Escape discarded the change');
    assert.deepEqual(saved, ['Anna']);
});

test('row edit: Edit opens the row, Save commits all its cells once', async () => {
    const saved = [];
    const r = renderGrid({
        columns: [
            { accessorKey: 'name', header: 'Name', editable: true },
            { accessorKey: 'role', header: 'Role', editable: true },
        ],
        data,
        editMode: 'row',
        processRowUpdate: (next) => { saved.push({ ...next }); return next; },
    });
    fireEvent.click(r.getAllByRole('button', { name: 'Edit' })[1]);
    const inputs = await waitFor(() => {
        const found = r.getAllByRole('textbox');
        assert.equal(found.length, 2);
        return found;
    });
    fireEvent.change(inputs[0], { target: { value: 'Benny' } });
    fireEvent.change(inputs[1], { target: { value: 'owner' } });
    fireEvent.click(r.getByRole('button', { name: 'Save' }));
    await waitFor(() => assert.equal(columnText(r.container, 'name')[1], 'Benny'));
    assert.equal(columnText(r.container, 'role')[1], 'owner');
    assert.equal(saved.length, 1, 'processRowUpdate ran once for the row');
    assert.deepEqual([saved[0].name, saved[0].role], ['Benny', 'owner']);
});

test('an applied column-filter rule hides non-matching rows (text equals ignores case)', async () => {
    const r = renderGrid({
        columns: [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'role', header: 'Role' }],
        data,
        enableColumnFilter: true,
    });
    act(() => r.api().filtering.addColumnFilter('role', 'equals', 'USER'));
    await waitFor(() => assert.deepEqual(columnText(r.container, 'name'), ['Ben', 'Cal']));
});
