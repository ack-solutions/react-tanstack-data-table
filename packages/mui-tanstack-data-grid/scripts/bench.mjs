#!/usr/bin/env node
/**
 * Render-count and filtering benchmark (not run in CI). Measures the built `dist`, so run
 * `pnpm run build` first. Compare the output before and after a change that touches rows,
 * memoisation, theming or filtering:
 *
 *   pnpm --filter @ackplus/mui-tanstack-data-grid run bench
 *
 * Uses the same happy-dom + Testing Library setup as the interaction tests. Timings depend on
 * the machine; the render counts and call counts are exact and are what to compare.
 */
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const h = require('../tests/helpers/dom.cjs');
const { React, DataTable, render, fireEvent, act, cleanup } = h;

const STATUSES = ['Paid', 'Pending', 'Refunded', 'Failed'];
const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'];
function makeRows(n) {
    return Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        name: `${WORDS[i % 8]} ${WORDS[(i * 7) % 8]} ${i}`,
        email: `user${i}@example.com`,
        amount: (i * 37) % 10000,
        qty: i % 50,
        status: STATUSES[i % 4],
        created: new Date(2024, i % 12, (i % 28) + 1).toISOString(),
        city: WORDS[(i * 3) % 8],
    }));
}

let cellRenders = 0;
const counted = (render) => (ctx) => { cellRenders += 1; return render ? render(ctx) : ctx.getValue(); };
const columns = [
    { accessorKey: 'name', header: 'Name', cell: counted() },
    { accessorKey: 'email', header: 'Email', cell: counted() },
    { accessorKey: 'amount', header: 'Amount', type: 'number', cell: counted() },
    { accessorKey: 'qty', header: 'Qty', type: 'number', cell: counted() },
    { accessorKey: 'status', header: 'Status', type: 'select', options: STATUSES.map((s) => ({ value: s, label: s })), cell: counted() },
    { accessorKey: 'created', header: 'Created', type: 'date', cell: counted() },
    { accessorKey: 'city', header: 'City', cell: counted() },
    { accessorKey: 'id', header: 'ID', type: 'number', cell: counted() },
];

const results = [];
const record = (name, value, unit = '') => results.push({ name, value, unit });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function mount(props) {
    const apiRef = React.createRef();
    const el = (p) => React.createElement(DataTable, { apiRef, columns, ...props, ...p });
    const r = render(el({}));
    return { ...r, api: () => apiRef.current, update: (p) => r.rerender(el(p)) };
}

async function renderCounts(rowCount) {
    const data = makeRows(rowCount);
    const base = { data, enableRowSelection: true, enablePagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 100 } } };
    const r = mount(base);
    const label = `${rowCount.toLocaleString('en')} rows, 100 a page`;

    cellRenders = 0;
    fireEvent.click(r.getAllByRole('checkbox', { name: 'Select row' })[3]);
    record(`${label}: cells rendered, click one checkbox`, cellRenders);

    r.update({ ...base, slotProps: { cell: { style: { color: 'inherit' } } } });
    cellRenders = 0;
    r.update({ ...base, slotProps: { cell: { style: { color: 'inherit' } } } });
    record(`${label}: cells rendered, parent re-render with the same inline slotProps`, cellRenders);

    r.update(base);
    cellRenders = 0;
    r.update({ ...base, hover: false });
    record(`${label}: cells rendered, toggle hover prop`, cellRenders);

    cellRenders = 0;
    act(() => r.api().pagination.nextPage());
    record(`${label}: cells rendered, next page`, cellRenders);
    cleanup();
}

async function filtering(rowCount) {
    const data = makeRows(rowCount);
    let changes = 0;
    const r = mount({ data, enableGlobalFilter: true, enablePagination: true, onGlobalFilterChange: () => { changes += 1; }, initialState: { pagination: { pageIndex: 0, pageSize: 100 } } });
    const label = `${rowCount.toLocaleString('en')} rows, client`;

    const t0 = performance.now();
    act(() => r.api().filtering.setGlobalFilter('charlie'));
    record(`${label}: one setGlobalFilter pass`, Math.round(performance.now() - t0), 'ms');
    act(() => r.api().filtering.setGlobalFilter(''));

    // Type an 8-character word into the toolbar search, one key at a time.
    const button = r.queryByRole('button', { name: /search/i });
    if (button) fireEvent.click(button);
    await act(async () => { await wait(250); });
    const input = r.container.querySelector('input[type="text"], input:not([type])');
    changes = 0;
    cellRenders = 0;
    const word = 'foxtrot1';
    const t1 = performance.now();
    for (let i = 1; i <= word.length; i++) {
        fireEvent.change(input, { target: { value: word.slice(0, i) } });
    }
    const typingMs = performance.now() - t1;
    await act(async () => { await wait(500); });
    record(`${label}: typing "${word}" (8 keys), time in key handlers`, Math.round(typingMs), 'ms');
    record(`${label}: typing 8 keys, engine filter updates`, changes);
    record(`${label}: typing 8 keys, cells rendered`, cellRenders);
    cleanup();
}

async function serverTyping() {
    let calls = 0;
    const page = makeRows(50);
    const r = mount({
        data: [],
        dataMode: 'server',
        enableGlobalFilter: true,
        enablePagination: true,
        initialLoadData: false,
        onFetchData: async () => { calls += 1; return { data: page, total: 50000 }; },
    });
    const button = r.queryByRole('button', { name: /search/i });
    if (button) fireEvent.click(button);
    await act(async () => { await wait(250); });
    const input = r.container.querySelector('input[type="text"], input:not([type])');
    calls = 0;
    const word = 'foxtrot1';
    for (let i = 1; i <= word.length; i++) {
        fireEvent.change(input, { target: { value: word.slice(0, i) } });
        await act(async () => { await wait(30); });
    }
    const t0 = performance.now();
    while (calls === 0 && performance.now() - t0 < 2000) await act(async () => { await wait(20); });
    const firstCallMs = Math.round(performance.now() - t0);
    await act(async () => { await wait(800); });
    record('server, 50 a page: typing 8 keys, onFetchData calls', calls);
    record('server, 50 a page: wait after the last key before the fetch', firstCallMs, 'ms');
    cleanup();
}

await renderCounts(10_000);
await renderCounts(50_000);
await filtering(10_000);
await filtering(50_000);
await serverTyping();

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.name.padEnd(width)}  ${String(r.value).padStart(6)} ${r.unit}`);
process.exit(0);
