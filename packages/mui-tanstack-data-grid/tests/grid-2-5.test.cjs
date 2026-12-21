// 2.5.0 (#31, #26): Back to top, fillHeight, the paint fallback for long lists without their own
// scroll (and virtualizationThreshold), the width-driven toolbar / list view / footer, clearing
// the selection when the query changes, and the column menu's Filter under a custom filter control.
// happy-dom has no layout, so sizes are stubbed per test; real scrolling is checked in a browser.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const { React, renderGrid, act, cleanup, fireEvent } = h;

// ── Layout stubs ─────────────────────────────────────────────────────────────────────────
const observers = new Set();
globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe() { observers.add(this); }
    unobserve() {}
    disconnect() { observers.delete(this); }
};
const layout = { width: 1200, gridTop: 0 };
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.__clientWidth ?? layout.width; } });
const realRect = HTMLElement.prototype.getBoundingClientRect;
HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.hasAttribute('data-density')) return { top: layout.gridTop, bottom: layout.gridTop + 100, left: 0, right: layout.width, width: layout.width, height: 100, x: 0, y: layout.gridTop };
    return realRect.call(this);
};
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const resize = async (width) => { layout.width = width; await act(async () => { for (const o of [...observers]) o.cb([]); }); await wait(); };

test.afterEach(() => { cleanup(); layout.width = 1200; layout.gridTop = 0; window.innerHeight = 800; });

const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `R${i + 1}`, team: i % 2 ? 'Red' : 'Blue' }));
const columns = [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'team', header: 'Team' }];
const scroller = (r) => r.container.querySelector('[role="grid"]');
const root = (r) => r.container.querySelector('[data-density]');
const bodyRows = (r) => r.container.querySelectorAll('[role="row"][data-row-id]');
const backButton = (r) => r.container.querySelector('[data-back-to-top]');

/** Gives the grid's own box a scroll of `total` px in a `view` px window. */
function stubOwnScroll(el, { total, view }) {
    let top = 0;
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => total });
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => view });
    // Like a browser, setting scrollTop fires `scroll`.
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v) => { top = v; el.dispatchEvent(new Event('scroll')); } });
    el.scrollTo = ({ top: t }) => { top = t; el.dispatchEvent(new Event('scroll')); };
    return { scrollTo: (t) => { top = t; el.dispatchEvent(new Event('scroll')); } };
}

// ── 1. Back to top ───────────────────────────────────────────────────────────────────────
test('backToTop: absent at the top and under the threshold, shown past it, gone after the click', async () => {
    const r = renderGrid({ columns, data: rows(50), height: 300, backToTop: true });
    const s = stubOwnScroll(scroller(r), { total: 3000, view: 300 });
    await wait();
    assert.ok(!backButton(r), 'at the top');
    s.scrollTo(200); await wait();
    assert.ok(!backButton(r), 'under one screen');
    s.scrollTo(900); await wait();
    const button = backButton(r);
    assert.ok(button, 'past one screen');
    assert.equal(button.textContent, 'Back to top');
    assert.equal(button.tagName, 'BUTTON', 'reachable by Tab');
    act(() => fireEvent.click(button));
    await wait(30);
    const mid = scroller(r).scrollTop;
    assert.ok(mid > 0 && mid < 900, `animates smoothly (at ${mid})`);
    await wait(800);
    assert.equal(scroller(r).scrollTop, 0);
    assert.ok(!backButton(r), 'gone at the top again');
    assert.equal(document.activeElement?.getAttribute('data-r'), '1', 'focus is on the first row');
});

test('backToTop: with its own scroll the footer is not sticky; reduced motion jumps at once', async () => {
    const r = renderGrid({ columns, data: rows(50), height: 300, enablePagination: true, backToTop: true });
    assert.equal(root(r).getAttribute('data-sticky-footer'), null);
    const s = stubOwnScroll(scroller(r), { total: 3000, view: 300 });
    s.scrollTo(900); await wait();
    assert.equal(backButton(r).parentElement.getAttribute('data-sticky'), null);
    const mm = window.matchMedia;
    window.matchMedia = (q) => ({ matches: /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
    act(() => fireEvent.click(backButton(r)));
    assert.equal(scroller(r).scrollTop, 0, 'at once');
    window.matchMedia = mm;
});

test('backToTop: threshold, localeText and slots; off by default; api.layout.scrollToTop', async () => {
    const plain = renderGrid({ columns, data: rows(5), height: 300 });
    stubOwnScroll(scroller(plain), { total: 3000, view: 300 }).scrollTo(2000);
    await wait();
    assert.ok(!backButton(plain), 'off by default');
    cleanup();
    const Icon = () => React.createElement('i', { 'data-my-icon': '' });
    const r = renderGrid({ columns, data: rows(50), height: 300, backToTop: { threshold: 100 }, localeText: { backToTop: 'Nach oben' }, slots: { backToTopIcon: Icon } });
    const s = stubOwnScroll(scroller(r), { total: 3000, view: 300 });
    s.scrollTo(150); await wait();
    assert.equal(backButton(r)?.textContent, 'Nach oben');
    assert.ok(backButton(r).querySelector('[data-my-icon]'));
    act(() => r.api().layout.scrollToTop());
    await wait(800);
    assert.equal(scroller(r).scrollTop, 0);
    cleanup();
    const Mine = ({ onClick, label }) => React.createElement('a', { 'data-mine': '', onClick }, label);
    const m = renderGrid({ columns, data: rows(50), height: 300, backToTop: { threshold: 10 }, slots: { backToTop: Mine } });
    stubOwnScroll(scroller(m), { total: 3000, view: 300 }).scrollTo(50);
    await wait();
    assert.equal(m.container.querySelector('[data-mine]')?.textContent, 'Back to top', 'slots.backToTop replaces the control');
});

test('backToTop: also when the page scrolls the grid (auto height)', async () => {
    const r = renderGrid({ columns, data: rows(50), backToTop: { threshold: 100 } });
    let sy = 400;
    layout.gridTop = -400; // the page is scrolled 400 px: the grid's top is above the window's top
    const scrollYDesc = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const scrollToOrig = window.scrollTo;
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => sy });
    window.scrollTo = (_x, y) => { sy = y; layout.gridTop = -y; document.dispatchEvent(new Event('scroll')); };
    act(() => document.dispatchEvent(new Event('scroll')));
    await wait();
    assert.ok(backButton(r), 'shown');
    const footer = backButton(r).parentElement;
    assert.equal(footer.getAttribute('data-sticky'), '', 'the footer stays in sight while the page scrolls the grid');
    assert.equal(root(r).getAttribute('data-sticky-footer'), '');
    act(() => fireEvent.click(backButton(r)));
    await wait(800);
    assert.equal(sy, 0, 'the page is back at the grid\'s top');
    assert.ok(!backButton(r));
    if (scrollYDesc) Object.defineProperty(window, 'scrollY', scrollYDesc); else delete window.scrollY;
    window.scrollTo = scrollToOrig;
});

// ── 2. fillHeight ────────────────────────────────────────────────────────────────────────
test('fillHeight: reaches the bottom of the window less bottomOffset, follows a resize, keeps minHeight', async () => {
    layout.gridTop = 100;
    const r = renderGrid({ columns, data: rows(50), fillHeight: { bottomOffset: 20 } });
    await wait();
    assert.equal(root(r).style.height, '680px');
    window.innerHeight = 700;
    act(() => window.dispatchEvent(new Event('resize')));
    await wait();
    assert.equal(root(r).style.height, '580px');
    window.innerHeight = 300;
    act(() => window.dispatchEvent(new Event('resize')));
    await wait();
    assert.equal(root(r).style.height, '360px', 'never below minHeight (default 360)');
    layout.gridTop = 150; window.innerHeight = 800;
    await act(async () => { for (const o of [...observers]) o.cb([]); }); // something above the grid grew
    await wait();
    assert.equal(root(r).style.height, '630px');
});

test('fillHeight: does nothing inside a box that scrolls by itself; off by default', async () => {
    const pane = document.createElement('div');
    pane.style.overflowY = 'auto';
    document.body.appendChild(pane);
    const r = h.render(React.createElement(h.DataTable, { columns, data: rows(5), fillHeight: true }), { container: pane.appendChild(document.createElement('div')) });
    await wait();
    assert.equal(root(r).style.height, '', 'inside a pane: the grid keeps its own height');
    cleanup(); pane.remove();
    const plain = renderGrid({ columns, data: rows(5) });
    assert.equal(root(plain).style.height, '');
});

// ── 3. Long lists without their own scroll; virtualizationThreshold ────────────────────────
test('enableVirtualization where the page scrolls the grid: every row drawn, painting skipped out of sight', () => {
    const r = renderGrid({ columns, data: rows(500), enableVirtualization: true, maxHeight: 'none' });
    assert.equal(bodyRows(r).length, 500);
    assert.ok(r.container.querySelector('[role="rowgroup"][data-paint-rows]'));
    assert.equal(bodyRows(r)[0].getAttribute('data-index'), null, 'not the virtualizer');
    let found;
    act(() => { found = r.api().data.scrollToRow('450'); });
    assert.equal(found, true);
});

test('with its own scroll the virtualizer path is unchanged; under the threshold nothing is virtualized', () => {
    const v = renderGrid({ columns, data: rows(500), enableVirtualization: true, height: 400 });
    assert.ok(bodyRows(v).length < 500);
    assert.ok(!v.container.querySelector('[data-paint-rows]'));
    cleanup();
    const small = renderGrid({ columns, data: rows(30), enableVirtualization: true, virtualizationThreshold: 50, height: 400 });
    assert.equal(bodyRows(small).length, 30);
    assert.equal(bodyRows(small)[0].getAttribute('data-index'), null);
    assert.ok(!small.container.querySelector('[data-paint-rows]'));
});

test('fillHeight inside a pane + enableVirtualization: the paint fallback; keyboard reaches row 41', async () => {
    const pane = document.createElement('div');
    pane.style.overflowY = 'auto';
    document.body.appendChild(pane);
    const r = h.render(React.createElement(h.DataTable, { columns, data: rows(500), enableVirtualization: true, fillHeight: true }), { container: pane.appendChild(document.createElement('div')) });
    await wait();
    assert.equal(bodyRows(r).length, 500);
    assert.ok(r.container.querySelector('[data-paint-rows]'));
    const first = r.container.querySelector('[data-r="1"][data-c="0"]');
    act(() => first.focus());
    for (let i = 0; i < 40; i++) fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' });
    assert.equal(document.activeElement.getAttribute('data-r'), '41');
    cleanup(); pane.remove();
});

// ── 4. Width-driven toolbar, list view and footer ────────────────────────────────────────
const toolbarLabels = (r) => [...r.container.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean);

test('toolbarVariant="auto" follows the grid width; listViewBelowWidth; footerCompactBelowWidth; onGridWidthChange', async () => {
    const widths = [];
    const r = renderGrid({
        columns, data: rows(30), enableColumnVisibility: true, enableExport: true, toolbarVariant: 'auto',
        enableListView: true, renderListItem: ({ row }) => React.createElement('span', { 'data-li': '' }, row.name),
        listViewBelowWidth: 800, footerCompactBelowWidth: 600, enablePagination: true,
        onGridWidthChange: (w) => widths.push(w),
    });
    await wait();
    assert.ok(toolbarLabels(r).includes('Columns'), 'labels at 1200');
    assert.ok(!r.container.querySelector('[data-li]'), 'table at 1200');
    assert.match(r.container.textContent, /Rows per page/);
    await resize(900);
    assert.ok(!toolbarLabels(r).includes('Columns'), 'icons below 950');
    assert.ok(!r.container.querySelector('[data-li]'));
    await resize(700);
    assert.ok(r.container.querySelector('[data-li]'), 'list view below 800');
    assert.match(r.container.textContent, /Rows per page/);
    await resize(500);
    assert.doesNotMatch(r.container.textContent, /Rows per page/, 'compact footer below 600');
    assert.match(r.container.textContent, /1–10 of 30|1-10 of 30/, 'the range stays');
    assert.equal(r.api().layout.getGridWidth(), 500);
    for (const w of [1200, 900, 700, 500]) assert.ok(widths.includes(w), `onGridWidthChange(${w})`);
    // The user's own toggle wins over the width.
    act(() => fireEvent.click(r.container.querySelector('button[aria-label="Grid view"]') ?? [...r.container.querySelectorAll('button')].find((b) => /Grid view/.test(b.getAttribute('aria-label') ?? b.textContent))));
    await wait();
    assert.ok(!r.container.querySelector('[data-li]'), 'the user switched back to the table');
    await resize(400);
    assert.ok(!r.container.querySelector('[data-li]'), 'and it stays while the toggle is set');
});

test('a controlled listView always wins over listViewBelowWidth; no width props → no change', async () => {
    layout.width = 500;
    const r = renderGrid({ columns, data: rows(3), listView: false, renderListItem: () => React.createElement('span', { 'data-li': '' }), listViewBelowWidth: 800 });
    await wait();
    assert.ok(!r.container.querySelector('[data-li]'));
    cleanup();
    const plain = renderGrid({ columns, data: rows(3), enableColumnVisibility: true });
    await wait();
    assert.ok(!toolbarLabels(plain).includes('Columns'), 'still the icon toolbar by default');
    assert.equal(plain.api().derived?.gridWidth ?? null, null);
});

// ── 5. Clearing the selection ─────────────────────────────────────────────────────────────
const sel = (r) => r.api().selection.getSelectionState();

test('clearSelectionOnQueryChange: search and filters clear it; sort, page and refresh keep it', async () => {
    const changes = [];
    const props = { columns, data: rows(30), enableRowSelection: true, enablePagination: true, clearSelectionOnQueryChange: true, onSelectionChange: (s) => changes.push(s) };
    const r = renderGrid(props);
    const pick = () => { act(() => r.api().selection.selectRow('1')); act(() => r.api().selection.selectRow('2')); };
    pick();
    act(() => r.api().sorting.setSorting([{ id: 'name', desc: true }]));
    act(() => r.api().pagination.goToPage(1));
    await act(() => r.api().data.refresh());
    assert.deepEqual(sel(r).ids, ['1', '2'], 'sort, page and refresh keep it');
    const before = changes.length;
    act(() => r.api().filtering.setGlobalFilter('R1'));
    await wait();
    assert.deepEqual(sel(r), { ids: [], type: 'include' }, 'search clears it');
    assert.equal(changes.length, before + 1, 'onSelectionChange fired once');
    pick();
    act(() => r.api().filtering.setColumnFilters({ filters: [{ id: 'f', columnId: 'team', operator: 'equals', value: 'Red' }], logic: 'AND' }, true));
    await wait();
    assert.equal(sel(r).ids.length, 0, 'a column filter clears it');
    pick();
    r.rerender(React.createElement(h.DataTable, { ...props, apiRef: r.apiRef, externalFilters: [{ id: 'period', label: 'Period: 30 days' }] }));
    await wait();
    assert.equal(sel(r).ids.length, 0, 'an external filter clears it');
    act(() => r.api().selection.selectAllMatching?.() ?? r.api().selection.selectAll());
    act(() => r.api().filtering.setGlobalFilter('R2'));
    await wait();
    assert.equal(sel(r).type, 'include', '"all matching" (exclude mode) is cleared too');
});

test('selectionResetKey clears it; without the props nothing changes', async () => {
    const props = { columns, data: rows(10), enableRowSelection: true };
    const r = renderGrid({ ...props, selectionResetKey: 'active' });
    act(() => r.api().selection.selectRow('3'));
    r.rerender(React.createElement(h.DataTable, { ...props, apiRef: r.apiRef, selectionResetKey: 'active' }));
    await wait();
    assert.deepEqual(sel(r).ids, ['3'], 'same key keeps it');
    r.rerender(React.createElement(h.DataTable, { ...props, apiRef: r.apiRef, selectionResetKey: 'deleted' }));
    await wait();
    assert.deepEqual(sel(r).ids, [], 'a new key clears it');
    cleanup();
    const plain = renderGrid(props);
    act(() => plain.api().selection.selectRow('3'));
    act(() => plain.api().filtering.setGlobalFilter('R'));
    await wait();
    assert.deepEqual(sel(plain).ids, ['3'], 'off by default: the 2.4 behaviour');
});

// ── #26: the column menu's Filter under a custom filter control ─────────────────────────
test('#26 columnMenuFilter="always" keeps Filter under slots.columnFilterControl and sends the request', async () => {
    const requests = [];
    const MyFilter = ({ engine }) => {
        const req = engine.signals.filterPanelRequest;
        React.useEffect(() => { if (req) requests.push(req.columnId); }, [req]);
        return React.createElement('button', null, 'My filters');
    };
    const menuItems = async (r) => {
        act(() => fireEvent.click(r.container.querySelector('[role="columnheader"][data-col-id="team"] [aria-haspopup="menu"]')));
        await wait();
        return [...document.querySelectorAll('[role="menu"] [role="menuitem"]')];
    };
    const auto = renderGrid({ columns, data: rows(3), enableColumnFilter: true, slots: { columnFilterControl: MyFilter } });
    assert.ok(!(await menuItems(auto)).some((i) => i.textContent === 'Filter'), "'auto': hidden under a custom control (as before)");
    cleanup();
    const r = renderGrid({ columns, data: rows(3), enableColumnFilter: true, columnMenuFilter: 'always', slots: { columnFilterControl: MyFilter } });
    const filter = (await menuItems(r)).find((i) => i.textContent === 'Filter');
    assert.ok(filter, "'always': shown");
    act(() => fireEvent.click(filter));
    await wait();
    assert.deepEqual(requests, ['team'], 'the custom control got the request for the column');
});
