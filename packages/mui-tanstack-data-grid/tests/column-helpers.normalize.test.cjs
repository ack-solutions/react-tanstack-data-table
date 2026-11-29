// valueGetter / valueFormatter / type-default cell normalization (display vs data).
const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeUserColumn, makeTypeCellFormatter, getColumnOptions } = require('../dist/esm/utils/column-helpers.js');

test('getColumnOptions — explicit options win; faceted distinct values auto-populate a select; cardinality guard', () => {
    // explicit options take precedence
    const explicit = [{ label: 'A', value: 'a' }];
    assert.deepEqual(getColumnOptions({ columnDef: { type: 'select', options: explicit } }), explicit);
    // boolean → Yes/No
    assert.deepEqual(getColumnOptions({ columnDef: { type: 'boolean' } }), [{ value: true, label: 'Yes' }, { value: false, label: 'No' }]);
    // select with NO options + faceted values (all data local: the grid sets `gridFacets`)
    // → sorted distinct values
    const local = { options: { gridFacets: true } };
    const faceted = { table: local, columnDef: { type: 'select' }, getFacetedUniqueValues: () => new Map([['Editor', 3], ['Admin', 2], ['Viewer', 1]]) };
    assert.deepEqual(getColumnOptions(faceted), [{ label: 'Admin', value: 'Admin' }, { label: 'Editor', value: 'Editor' }, { label: 'Viewer', value: 'Viewer' }]);
    // numeric distinct values sort numerically (not lexicographically), values preserved as numbers
    const numeric = { table: local, columnDef: { type: 'select' }, getFacetedUniqueValues: () => new Map([[10, 1], [2, 1], [100, 1], [3, 1], [1, 1], [20, 1]]) };
    assert.deepEqual(getColumnOptions(numeric), [
        { label: '1', value: 1 }, { label: '2', value: 2 }, { label: '3', value: 3 },
        { label: '10', value: 10 }, { label: '20', value: 20 }, { label: '100', value: 100 },
    ]);
    // empty/null distinct values skipped
    const withEmpty = { table: local, columnDef: { type: 'select' }, getFacetedUniqueValues: () => new Map([['X', 1], ['', 1], [null, 1]]) };
    assert.deepEqual(getColumnOptions(withEmpty), [{ label: 'X', value: 'X' }]);
    // cardinality guard: > 200 distinct values → no options (too many to list)
    const huge = { table: local, columnDef: { type: 'select' }, getFacetedUniqueValues: () => new Map(Array.from({ length: 201 }, (_, i) => [String(i), 1])) };
    assert.deepEqual(getColumnOptions(huge), []);
    // select without facets or options → empty (text input)
    assert.deepEqual(getColumnOptions({ columnDef: { type: 'select' } }), []);
    // server data (gridFacets off): the values would cover one page only → text input
    const server = { table: { options: { gridFacets: false } }, columnDef: { type: 'select' }, getFacetedUniqueValues: () => new Map([['A', 1]]) };
    assert.deepEqual(getColumnOptions(server), []);
});

const ctx = (value, original = {}) => ({ getValue: () => value, row: { original } });

test('makeTypeCellFormatter — number uses locale grouping, passes through empties/non-numeric', () => {
    const f = makeTypeCellFormatter({ type: 'number' });
    assert.equal(f(1000), (1000).toLocaleString());
    assert.equal(f(1234.5), (1234.5).toLocaleString());
    assert.equal(f(''), '');
    assert.equal(f(null), null);
    assert.equal(f('abc'), 'abc', 'unparseable passes through');
});

test('makeTypeCellFormatter — date via dayjs (no UTC shift), invalid/empty pass through', () => {
    const f = makeTypeCellFormatter({ type: 'date' });
    assert.equal(f('2026-06-12'), 'Jun 12, 2026');
    assert.equal(f('not-a-date'), 'not-a-date');
    assert.equal(f(''), '');
    assert.equal(f(undefined), undefined);
});

test('makeTypeCellFormatter — boolean Yes/No, select → option label', () => {
    const b = makeTypeCellFormatter({ type: 'boolean' });
    assert.equal(b(true), 'Yes');
    assert.equal(b(false), 'No');
    assert.equal(b(null), null);
    const s = makeTypeCellFormatter({ type: 'select', options: [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }] });
    assert.equal(s('a'), 'Apple');
    assert.equal(s('z'), 'z', 'unknown value passes through');
});

test('normalizeUserColumn — valueGetter compiles to accessorFn (only when no accessorKey)', () => {
    const col = normalizeUserColumn({ id: 'full', valueGetter: ({ row }) => `${row.first} ${row.last}` });
    assert.equal(typeof col.accessorFn, 'function');
    assert.equal(col.accessorFn({ first: 'Ada', last: 'Lovelace' }), 'Ada Lovelace');

    const keyed = normalizeUserColumn({ id: 'name', accessorKey: 'name', valueGetter: () => 'IGNORED' });
    assert.equal(keyed.accessorFn, undefined, 'accessorKey wins — valueGetter not compiled');
});

test('normalizeUserColumn — default cell precedence: explicit cell > valueFormatter > type default > raw', () => {
    // explicit cell preserved
    const explicit = () => 'X';
    assert.equal(normalizeUserColumn({ id: 'a', type: 'number', cell: explicit }).cell, explicit);

    // valueFormatter beats type default
    const vf = normalizeUserColumn({ id: 'b', type: 'number', valueFormatter: ({ value }) => `$${value}` });
    assert.equal(vf.cell(ctx(5)), '$5');

    // type default when no cell/formatter
    const td = normalizeUserColumn({ id: 'c', type: 'number' });
    assert.equal(td.cell(ctx(1000)), (1000).toLocaleString());

    // text type → no synthesized cell (raw value path)
    assert.equal(normalizeUserColumn({ id: 'd', type: 'text' }).cell, undefined);
    assert.equal(normalizeUserColumn({ id: 'e' }).cell, undefined);
});

test('normalizeUserColumn — valueFormatter receives the row original', () => {
    const col = normalizeUserColumn({ id: 'f', accessorKey: 'amt', valueFormatter: ({ value, row }) => `${row.cur}${value}` });
    assert.equal(col.cell(ctx(9, { cur: '€' })), '€9');
});

test('column size CSS vars — dotted nested ids sanitize uniquely; flat ids unchanged', () => {
    const { toColumnCssId, columnSizeCssVarName, columnSizeCssVar } = require('../dist/esm/utils/column-helpers.js');
    assert.equal(toColumnCssId('email'), 'email');
    assert.equal(toColumnCssId('unit.user.firstName'), 'unit_user_firstName');
    assert.equal(toColumnCssId('unit.user.lastName'), 'unit_user_lastName');
    // Sibling nested paths must not collapse to the same CSS token (the old bug).
    assert.notEqual(columnSizeCssVarName('unit.user.firstName'), columnSizeCssVarName('unit.user.lastName'));
    assert.equal(columnSizeCssVarName('unit.user.firstName'), '--col-unit_user_firstName-size');
    assert.equal(columnSizeCssVar('unit.user.lastName'), 'var(--col-unit_user_lastName-size)');
});
