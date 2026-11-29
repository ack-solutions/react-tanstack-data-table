// buildPivot: the pure pivot transform behind `enablePivoting`.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPivot, PIVOT_ROW_ID } = require('../dist/esm/utils/pivot.js');

const sales = [
    { region: 'North', quarter: 'Q2', year: 2026, amount: 10, units: 1 },
    { region: 'North', quarter: 'Q1', year: 2026, amount: 5, units: 1 },
    { region: 'North', quarter: 'Q1', year: 2025, amount: 7, units: 2 },
    { region: 'South', quarter: 'Q1', year: 2026, amount: 20, units: 4 },
    { region: 'South', quarter: 'Q2', year: 2026, amount: null, units: 3 },
];
const columns = [
    { accessorKey: 'region', header: 'Region' },
    { accessorKey: 'quarter', header: 'Quarter' },
    { accessorKey: 'year', header: 'Year', type: 'number' },
    { accessorKey: 'amount', header: 'Amount', type: 'number' },
    { accessorKey: 'units', header: 'Units', type: 'number' },
];
const leafIds = (cols) => cols.flatMap((c) => (c.columns ? leafIds(c.columns) : [c.id]));
const headers = (cols) => cols.map((c) => (c.columns ? { [c.header]: headers(c.columns) } : c.header));

test('one row per row-field combination, one column per column value, measure aggregated', () => {
    const { data, columns: cols } = buildPivot(sales, columns, { rows: ['region'], columns: ['quarter'], values: [{ field: 'amount', aggregation: 'sum' }] });
    assert.deepEqual(headers(cols), ['Region', 'Q1', 'Q2'], 'quarters sorted, one measure → no extra header level');
    const [q1, q2] = leafIds(cols).slice(1);
    const north = data.find((r) => r.region === 'North');
    const south = data.find((r) => r.region === 'South');
    assert.equal(north[q1], 12);
    assert.equal(north[q2], 10);
    assert.equal(south[q1], 20);
    assert.equal(south[q2], 0, 'sum of an empty bucket (only nulls) is 0');
    assert.equal(typeof north[PIVOT_ROW_ID], 'string', 'every pivot row has a stable id');
});

test('several measures nest under each column value; avg gets no footer total', () => {
    const { columns: cols } = buildPivot(sales, columns, {
        rows: ['region'], columns: ['quarter'],
        values: [{ field: 'amount', aggregation: 'sum' }, { field: 'units', aggregation: 'avg', header: 'Avg units' }],
    });
    assert.deepEqual(headers(cols), ['Region', { Q1: ['Amount (sum)', 'Avg units'] }, { Q2: ['Amount (sum)', 'Avg units'] }]);
    const leaves = cols.flatMap((c) => (c.columns ? c.columns : [c]));
    assert.equal(leaves[1].aggregation, 'sum');
    assert.equal(leaves[2].aggregation, undefined, 'an average of averages would be wrong');
});

test('several column fields nest headers; several row fields make combined rows', () => {
    const { data, columns: cols } = buildPivot(sales, columns, {
        rows: ['region', 'year'], columns: ['quarter'], values: [{ field: 'units', aggregation: 'count' }],
    });
    assert.equal(data.length, 3, 'North-2026, North-2025, South-2026');
    assert.deepEqual(headers(cols).slice(0, 2), ['Region', 'Year']);
    const nested = buildPivot(sales, columns, { rows: ['region'], columns: ['year', 'quarter'], values: [{ field: 'amount', aggregation: 'max' }] });
    assert.deepEqual(headers(nested.columns), ['Region', { '2025': ['Q1'] }, { '2026': ['Q1', 'Q2'] }]);
});

test('no column fields: one column per measure', () => {
    const { data, columns: cols } = buildPivot(sales, columns, { rows: ['region'], columns: [], values: [{ field: 'amount', aggregation: 'avg' }] });
    assert.deepEqual(headers(cols), ['Region', 'Amount (avg)']);
    const id = leafIds(cols)[1];
    assert.equal(data.find((r) => r.region === 'North')[id], (10 + 5 + 7) / 3);
});

test('reads values the way the column does (accessorFn / valueGetter / dot paths)', () => {
    const rows = [{ id: 1, meta: { team: 'A' }, v: 2 }, { id: 2, meta: { team: 'A' }, v: 3 }];
    const cols = [{ id: 'team', valueGetter: ({ row }) => row.meta.team.toLowerCase() }, { id: 'double', accessorFn: (r) => r.v * 2 }];
    const { data } = buildPivot(rows, cols, { rows: ['team'], columns: [], values: [{ field: 'double', aggregation: 'sum' }] });
    assert.equal(data[0].team, 'a');
    assert.equal(Object.values(data[0]).includes(10), true);
});
