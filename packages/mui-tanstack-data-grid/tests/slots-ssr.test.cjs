// Slots / slotProps / sx are only real if the render layer actually reads them.
// This is the regression guard for the reported bug (root sx + slotProps.root
// declared but never applied) and the broader audit: every structural slot must
// be swappable (slots.X) and injectable (slotProps.X) without a developer hitting
// a dead API. We render the real component with react-dom/server and assert the
// customization shows up in the emitted HTML.
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createTheme, ThemeProvider } = require('@mui/material/styles');
const { DataTable } = require('../dist/esm/index.js');

const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'age', header: 'Age' },
];
const data = [
    { id: 1, name: 'Alice', age: 30 },
    { id: 2, name: 'Bob', age: 25 },
];

const render = (props) => renderToStaticMarkup(React.createElement(DataTable, { columns, data, ...props }));

test('root: props.className AND slotProps.root.className both survive (the reported clobber bug)', () => {
    const html = render({
        className: 'my-app-root',
        slotProps: { root: { className: 'injected-root', 'data-root': 'ROOT_OK' } },
    });
    assert.ok(html.includes('my-app-root'), 'caller className must not be dropped');
    assert.ok(html.includes('injected-root'), 'slotProps.root.className must be applied');
    assert.ok(html.includes('data-root="ROOT_OK"'), 'slotProps.root rest props spread onto the root');
});

test('root: sx is applied and slotProps.root.style merges WITHOUT nuking the --dt-* tokens', () => {
    const html = render({
        sx: { '--dt-border-color': 'rgb(1, 2, 3)' },
        slotProps: { root: { style: { outline: '5px solid magenta' } } },
    });
    assert.ok(/--dt-/.test(html), 'the --dt-* design tokens are emitted (as CSS on the root class)');
    assert.ok(html.includes('outline:5px solid magenta'), 'slotProps.root.style is merged, not replaced');
    // sx flows through emotion → a generated class on the root; the value lands in a <style> rule.
    assert.ok(html.includes('rgb(1, 2, 3)') || html.includes('rgb(1,2,3)'), 'root sx override is present in the output');
});

test('root: slotProps.root.style can set a --dt-* token, but not the scroll-layout height', () => {
    const html = renderToStaticMarkup(
        React.createElement(DataTable, {
            columns, data, height: 400,
            slotProps: { root: { style: { '--dt-border-color': 'OVERRIDE', height: '9px' } } },
        })
    );
    // Token defaults are CSS on the root class, so an inline token is the strongest override.
    assert.ok(/style="[^"]*--dt-border-color:OVERRIDE/.test(html), 'a --dt-* token set via slotProps.root.style is applied inline');
    // The real height (400) wins over the injected 9px.
    assert.ok(!/height:9px/.test(html), 'the scroll-layout height is not clobbered by slotProps.root.style');
});

test('slotProps `key` is dropped from the rest bag (no duplicate-key across cells)', () => {
    // Passing a shared key would collide across every cell — the helper must strip it.
    const html = render({ slotProps: { cell: { key: 'shared', 'data-ok': 'YES' } } });
    assert.ok(html.includes('data-ok="YES"'), 'other props still spread');
    assert.ok(!html.includes('key="shared"'), 'key is not emitted as an attribute (it was stripped, not rendered)');
});

test('slotProps reach the structural parts (cell / row / headerCell)', () => {
    const html = render({
        slotProps: {
            cell: { 'data-cell': 'CELL_OK' },
            row: { 'data-row': 'ROW_OK' },
            headerCell: { 'data-hc': 'HC_OK' },
        },
    });
    assert.ok(html.includes('data-cell="CELL_OK"'), 'slotProps.cell spreads onto every cell');
    assert.ok(html.includes('data-row="ROW_OK"'), 'slotProps.row spreads onto every row');
    assert.ok(html.includes('data-hc="HC_OK"'), 'slotProps.headerCell spreads onto every header cell');
});

test('slotProps must NOT clobber the required behavior props on a cell', () => {
    // A caller passing role/data-r is spread FIRST; the grid re-asserts role="gridcell".
    const html = render({ slotProps: { cell: { role: 'presentation' } } });
    assert.ok(html.includes('role="gridcell"'), 'the grid keeps role="gridcell" even if slotProps tries role="presentation"');
});

test('slots.cell swaps the cell renderer and still receives the injected slotProps', () => {
    const CustomCell = (props) =>
        React.createElement('div', { ...props, 'data-custom-cell': 'CUSTOM' }, props.children);
    const html = render({
        slots: { cell: CustomCell },
        slotProps: { cell: { 'data-cell': 'STILL_OK' } },
    });
    assert.ok(html.includes('data-custom-cell="CUSTOM"'), 'the custom cell component renders');
    assert.ok(html.includes('data-cell="STILL_OK"'), 'slotProps.cell still reaches the swapped component');
});

test('slots.noRowsOverlay renders when there are no rows', () => {
    const NoRows = () => React.createElement('div', { 'data-empty': 'EMPTY_OK' }, 'Nothing here');
    const html = renderToStaticMarkup(
        React.createElement(DataTable, { columns, data: [], slots: { noRowsOverlay: NoRows } })
    );
    assert.ok(html.includes('data-empty="EMPTY_OK"'), 'custom no-rows overlay renders for an empty dataset');
});

test('toolbar controls are swappable (searchInput) and injectable (slotProps.searchInput)', () => {
    const CustomSearch = (props) =>
        React.createElement('input', { 'data-search': 'SEARCH_OK', 'data-extra': props['data-extra'], placeholder: props.placeholder });
    const html = render({
        enableGlobalFilter: true,
        slots: { searchInput: CustomSearch },
        slotProps: { searchInput: { 'data-extra': 'EXTRA_OK' } },
    });
    assert.ok(html.includes('data-search="SEARCH_OK"'), 'custom searchInput renders in the toolbar');
    assert.ok(html.includes('data-extra="EXTRA_OK"'), 'slotProps.searchInput reaches the swapped control');
});

test('slotProps.searchInput styles the DEFAULT search too (className forwarded, not just on swap)', () => {
    const html = render({
        enableGlobalFilter: true,
        slotProps: { searchInput: { className: 'my-search-box' } },
    });
    assert.ok(html.includes('my-search-box'), 'the default (un-swapped) search forwards className from slotProps.searchInput');
});

test('slotProps.toolbar reaches the toolbar container (className + DOM-safe rest), config keys do not leak', () => {
    const errors = [];
    const origError = console.error;
    console.error = (...args) => errors.push(args.join(' '));
    let html;
    try {
        html = render({
            enableGlobalFilter: true,
            slotProps: {
                toolbar: {
                    className: 'my-toolbar-shell',
                    'data-toolbar': 'TB_OK',
                    'aria-label': 'Grid tools',
                    id: 'tb-id',
                    // Legacy / config-style keys must NOT land on the toolbar <div>.
                    refreshButtonProps: { color: 'primary' },
                    showRefresh: true,
                },
            },
        });
    } finally {
        console.error = origError;
    }
    assert.ok(html.includes('my-toolbar-shell'), 'slotProps.toolbar.className reaches the toolbar container');
    assert.ok(html.includes('data-toolbar="TB_OK"'), 'data-* still spreads onto the toolbar container');
    assert.ok(html.includes('aria-label="Grid tools"'), 'aria-* still spreads onto the toolbar container');
    assert.ok(html.includes('id="tb-id"'), 'id still spreads onto the toolbar container');
    assert.ok(!/refreshbuttonprops|showrefresh/i.test(html), 'config-style keys are not written to the DOM');
    assert.ok(!errors.some((e) => /refreshButtonProps|showRefresh/.test(e)), 'React does not warn about unknown DOM props');
});

test('slotProps.pagination reaches the pagination control (leaf: caller override wins)', () => {
    const html = render({ enablePagination: true, slotProps: { pagination: { 'data-pg': 'PG_OK' } } });
    assert.ok(html.includes('data-pg="PG_OK"'), 'slotProps.pagination spreads onto the pagination control');
});

// ── Bulk-actions bar theming (the reported "not themeable" bug) ──────────────
// Seed selection via initialState so the bar renders in SSR (no click needed).
const renderBulkBar = (props, theme) => {
    const grid = React.createElement(DataTable, {
        columns, data,
        enableRowSelection: true, enableBulkActions: true,
        initialState: { selectionState: { ids: ['1'], type: 'include' } },
        ...props,
    });
    return renderToStaticMarkup(theme ? React.createElement(ThemeProvider, { theme }, grid) : grid);
};

test('bulk-actions bar renders as the themeable styled slot', () => {
    const html = renderBulkBar({});
    assert.ok(html.includes('MuiTanstackDataGrid-bulkActionsToolbar'),
        'the bar carries the styled slot class, so styleOverrides.bulkActionsToolbar can target it');
});

test('slotProps.bulkActionsToolbar reaches the bar (className + rest + sx) — the reported drop', () => {
    const html = renderBulkBar({
        slotProps: { bulkActionsToolbar: { className: 'my-bulk-bar', 'data-bulk': 'BB_OK', sx: { backgroundColor: 'rgb(9, 8, 7)' } } },
    });
    assert.ok(html.includes('my-bulk-bar'), 'slotProps.bulkActionsToolbar.className is forwarded onto the bar');
    assert.ok(html.includes('data-bulk="BB_OK"'), 'slotProps.bulkActionsToolbar rest props spread onto the bar');
    assert.ok(html.includes('rgb(9, 8, 7)') || html.includes('rgb(9,8,7)'), 'slotProps.bulkActionsToolbar.sx override is present');
});

test('styleOverrides.bulkActionsToolbar retints the bar theme-wide', () => {
    const theme = createTheme({
        components: { MuiTanstackDataGrid: { styleOverrides: { bulkActionsToolbar: { backgroundColor: 'rgb(3, 2, 1)' } } } },
    });
    const html = renderBulkBar({}, theme);
    assert.ok(html.includes('rgb(3, 2, 1)') || html.includes('rgb(3,2,1)'),
        'theme styleOverrides.bulkActionsToolbar reaches the bar');
});

test('the bulk bar surface reads the --dt-bulkbar-* tokens (retint via a CSS var)', () => {
    // Override the token on the root via sx; the bar inherits it through var().
    const html = renderBulkBar({ sx: { '--dt-bulkbar-bg': 'rgb(4, 4, 4)' } });
    assert.ok(html.includes('rgb(4, 4, 4)') || html.includes('rgb(4,4,4)'),
        'a --dt-bulkbar-bg override on the root is emitted (the bar consumes it via var())');
});

test('slots.bulkActionsToolbar (custom bar) gets grid props + slotProps rest, but slotProps cannot clobber the grid props', () => {
    // The render spreads slotProps rest FIRST and the grid-injected props AFTER, so a caller
    // cannot override selectedCount/onClear/etc via slotProps — but their own extra props DO reach it.
    const CustomBar = (props) => React.createElement('div', {
        'data-custom-bar': 'CUSTOM',
        'data-count': String(props.selectedCount), // grid-injected — must be the real count (1)
        'data-extra': props['data-extra'],          // slotProps rest — must reach the custom bar
    });
    const html = renderBulkBar({
        slots: { bulkActionsToolbar: CustomBar },
        slotProps: { bulkActionsToolbar: { 'data-extra': 'EXTRA_OK', selectedCount: 999 } },
    });
    assert.ok(html.includes('data-custom-bar="CUSTOM"'), 'a custom slots.bulkActionsToolbar renders');
    assert.ok(html.includes('data-extra="EXTRA_OK"'), 'slotProps.bulkActionsToolbar rest reaches the custom bar');
    assert.ok(html.includes('data-count="1"'), 'grid-injected selectedCount wins — slotProps cannot clobber it (rest-first)');
});

test('2.5 props render on the server: no window needed, nothing switches before the grid is measured', () => {
    const html = renderToStaticMarkup(React.createElement(DataTable, {
        columns, data: [{ id: 1, name: 'Ann' }],
        enableColumnVisibility: true, toolbarVariant: 'auto', listViewBelowWidth: 800, footerCompactBelowWidth: 600,
        renderListItem: () => React.createElement('span', { 'data-li': '' }), enablePagination: true,
        fillHeight: true, backToTop: true, enableVirtualization: true, virtualizationThreshold: 50,
        clearSelectionOnQueryChange: true, selectionResetKey: 'x', columnMenuFilter: 'always',
    }));
    assert.ok(html.includes('role="columnheader"'), 'the table, not the list, until measured');
    assert.ok(!html.includes('data-li'));
    assert.ok(html.includes('>Columns<'), 'labelled toolbar until measured');
    assert.ok(html.includes('Rows per page'));
    assert.ok(html.includes('height:360px'), 'fillHeight starts at its minHeight');
    assert.ok(!html.includes('data-back-to-top'));
});
