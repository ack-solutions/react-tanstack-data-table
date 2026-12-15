// #17: section variants, the refined defaults, and the configuration that restores the 2.0
// look. Values are read from the root's computed style (happy-dom runs the cascade there).
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ThemeProvider, createTheme } = require(require.resolve('@mui/material/styles', { paths: [process.cwd()] }));
const { createDataTableTheme } = require('../dist/esm/index.js');

const { React, DataTable, render, cleanup } = h;
test.afterEach(() => cleanup());

const columns = [{ accessorKey: 'a', header: 'A' }];
const data = [{ id: 1, a: 'x' }];

function grid(props = {}, theme = createTheme()) {
    const r = render(React.createElement(ThemeProvider, { theme }, React.createElement(DataTable, { columns, data, ...props })));
    const root = r.container.querySelector('[data-density]');
    const token = (name) => getComputedStyle(root).getPropertyValue(name).trim();
    return { ...r, root, token };
}
const once = (props, theme) => { const g = grid(props, theme); const out = { root: g.root, token: g.token }; return out; };

test('default variants: subtle header, tint selection, soft bulk bar', () => {
    const t = createTheme();
    const g = grid({}, t);
    assert.equal(g.root.getAttribute('data-header-variant'), 'subtle');
    assert.equal(g.root.getAttribute('data-selection-variant'), 'tint');
    assert.equal(g.root.getAttribute('data-bulkbar-variant'), 'soft');
    assert.equal(g.token('--dt-header-bg'), t.palette.grey[50], 'subtle = the 2.0 header band');
    assert.match(g.token('--dt-row-bg-selected'), /color-mix\(in srgb, #1976d2 8%, #fff\)/);
    assert.match(g.token('--dt-bulkbar-bg'), /color-mix\(in srgb, #1976d2 12%, #fff\)/);
    assert.equal(g.token('--dt-bulkbar-fg'), t.palette.primary.dark);
});

test('each variant sets its tokens', () => {
    const t = createTheme();
    const cases = [
        [{ header: 'plain' }, { '--dt-header-bg': '#fff', '--dt-header-border': `2px solid ${t.palette.text.primary}` }],
        [{ header: 'tinted' }, { '--dt-header-color': t.palette.primary.dark }],
        [{ selection: 'neutral' }, { '--dt-row-bg-selected': t.palette.action.selected }],
        [{ bulkBar: 'solid' }, { '--dt-bulkbar-bg': t.palette.primary.main, '--dt-bulkbar-fg': t.palette.primary.contrastText }],
        [{ bulkBar: 'neutral' }, { '--dt-bulkbar-bg': t.palette.grey[900], '--dt-bulkbar-fg': t.palette.common.white }],
    ];
    for (const [variants, expected] of cases) {
        const g = grid({ variants }, t);
        for (const [k, v] of Object.entries(expected)) assert.equal(g.token(k), v, `${JSON.stringify(variants)} ${k}`);
        cleanup();
    }
    const tinted = grid({ variants: { header: 'tinted' } }, t);
    assert.match(tinted.token('--dt-header-bg'), /color-mix\(in srgb, #1976d2 8%, #fff\)/, 'tinted header is an opaque mix with the paper colour');
});

test('dark scheme: every variant has dark values', () => {
    const t = createTheme({ palette: { mode: 'dark' } });
    const p = t.palette;
    const check = (variants, expected) => {
        const g = grid({ variants }, t);
        for (const [k, v] of Object.entries(expected)) {
            if (v instanceof RegExp) assert.match(g.token(k), v, `${JSON.stringify(variants)} ${k}`);
            else assert.equal(g.token(k), v, `${JSON.stringify(variants)} ${k}`);
        }
        cleanup();
    };
    check({ header: 'subtle' }, { '--dt-header-bg': p.grey[900] });
    check({ header: 'plain' }, { '--dt-header-bg': p.background.paper });
    check({ header: 'tinted' }, { '--dt-header-bg': /16%/, '--dt-header-color': `color-mix(in srgb, ${p.primary.light} 50%, ${p.text.primary})` });
    check({ selection: 'tint' }, { '--dt-row-bg-selected': /16%/ });
    check({ selection: 'neutral' }, { '--dt-row-bg-selected': p.action.selected });
    check({ bulkBar: 'soft' }, { '--dt-bulkbar-bg': /24%/, '--dt-bulkbar-fg': `color-mix(in srgb, ${p.primary.light} 50%, ${p.text.primary})` });
    check({ bulkBar: 'solid' }, { '--dt-bulkbar-bg': p.primary.main });
    check({ bulkBar: 'neutral' }, { '--dt-bulkbar-bg': p.grey[100], '--dt-bulkbar-fg': p.grey[900] });
});

test('tints follow a custom primary colour', () => {
    const t = createTheme({ palette: { primary: { main: '#7b1fa2' } } });
    const g = grid({ variants: { header: 'tinted' } }, t);
    assert.match(g.token('--dt-header-bg'), /#7b1fa2/);
    assert.match(g.token('--dt-row-bg-selected'), /#7b1fa2/);
    assert.equal(g.token('--dt-header-color'), t.palette.primary.dark);
});

test('theme-level variants apply, and the prop overrides them key by key', () => {
    const t = createTheme(createDataTableTheme({ variants: { header: 'plain', bulkBar: 'neutral' } }));
    let g = grid({}, t);
    assert.equal(g.root.getAttribute('data-header-variant'), 'plain');
    assert.equal(g.root.getAttribute('data-bulkbar-variant'), 'neutral');
    cleanup();
    g = grid({ variants: { header: 'tinted' } }, t);
    assert.equal(g.root.getAttribute('data-header-variant'), 'tinted', 'the prop wins for its key');
    assert.equal(g.root.getAttribute('data-bulkbar-variant'), 'neutral', 'the theme keeps the other keys');
    assert.equal(g.root.getAttribute('data-selection-variant'), 'tint', 'and the built-in default fills the rest');
});

test('a token override beats a variant (sx, styleOverrides, palette)', () => {
    let g = grid({ variants: { bulkBar: 'soft' }, sx: { '--dt-bulkbar-bg': 'green' } });
    assert.equal(g.token('--dt-bulkbar-bg'), 'green');
    cleanup();
    g = grid({ variants: { header: 'tinted' } }, createTheme({ components: { MuiTanstackDataGrid: { styleOverrides: { root: { '--dt-header-bg': 'pink' } } } } }));
    assert.equal(g.token('--dt-header-bg'), 'pink');
    cleanup();
    g = grid({ variants: { selection: 'tint' } }, createTheme({ palette: { tanstackDataGrid: { selectedBg: 'rgb(1, 1, 1)' } } }));
    assert.equal(g.token('--dt-row-bg-selected'), 'rgb(1, 1, 1)', 'palette.tanstackDataGrid is an explicit choice and wins over the default tint');
});

test('refined defaults: header heights 36 / 44 / 52, smaller header padding, lighter row lines', () => {
    const t = createTheme();
    for (const [density, header, pad] of [['compact', '36px', t.spacing(0.75)], ['standard', '44px', t.spacing(1)], ['comfortable', '52px', t.spacing(1.25)]]) {
        const g = grid({ density }, t);
        assert.equal(g.token('--dt-header-height'), header, density);
        assert.equal(g.token('--dt-header-padding-y'), pad, density);
        cleanup();
    }
    const g = grid({}, t);
    const border = g.token('--dt-border-color');
    assert.equal(g.token('--dt-row-border'), `1px solid color-mix(in srgb, ${border} 55%, transparent)`, 'row lines: a lighter --dt-border-color');
    assert.equal(g.token('--dt-header-border'), `1px solid ${border}`);
});

// The documented configuration (docs-site/docs/theming.mdx#restore-the-20-look). Keep in sync.
const RESTORE_2_0 = createDataTableTheme({
    variants: { header: 'subtle', selection: 'neutral', bulkBar: 'solid' },
    defaultProps: { searchVariant: 'collapsed', enableLayoutControl: false },
    styleOverrides: {
        root: {
            '--dt-row-border': '1px solid var(--dt-border-color)',
            '--dt-header-padding-y': 'var(--dt-cell-padding-y)',
            '&[data-density="compact"]': { '--dt-header-height': '40px' },
            '&[data-density="standard"]': { '--dt-header-height': '52px' },
            '&[data-density="comfortable"]': { '--dt-header-height': '64px' },
        },
    },
});

test('the restore-2.0 configuration gives the 2.0 values in every density', () => {
    const base = createTheme();
    const t = createTheme(RESTORE_2_0);
    const v2 = { compact: [36, 40, 1, 0.75], standard: [48, 52, 2, 2], comfortable: [60, 64, 2.5, 2.5] };
    for (const [density, [row, header, padX, padY]] of Object.entries(v2)) {
        const g = grid({ density, enableRowSelection: true, enableGlobalFilter: true }, t);
        assert.equal(g.token('--dt-row-height'), `${row}px`, `${density} row`);
        assert.equal(g.token('--dt-header-height'), `${header}px`, `${density} header`);
        assert.equal(g.token('--dt-cell-padding-x'), base.spacing(padX), `${density} padding x`);
        assert.equal(g.token('--dt-cell-padding-y'), base.spacing(padY), `${density} padding y`);
        assert.equal(g.token('--dt-header-padding-y'), base.spacing(padY), `${density} header padding = the cell padding`);
        cleanup();
    }
    const g = grid({ enableGlobalFilter: true }, t);
    assert.equal(g.token('--dt-header-bg'), base.palette.grey[50]);
    assert.equal(g.token('--dt-header-color'), base.palette.text.primary);
    const border = g.token('--dt-border-color');
    assert.equal(g.token('--dt-header-border'), `1px solid ${border}`);
    assert.equal(g.token('--dt-row-border'), `1px solid ${border}`, 'row lines as dark as the frame');
    assert.equal(g.token('--dt-row-bg-selected'), base.palette.action.selected);
    assert.equal(g.token('--dt-bulkbar-bg'), base.palette.primary.main);
    assert.equal(g.token('--dt-bulkbar-fg'), base.palette.primary.contrastText);
    assert.ok(g.getByRole('button', { name: 'Search' }), 'collapsed search: the 2.0 search icon button');
    cleanup();
    const withKey = grid({ stateKey: 'restore-2-0', enableColumnVisibility: true }, t);
    assert.equal(withKey.container.querySelector('button[aria-label^="Layout"]'), null, 'no Layout button, as in 2.0');
});

test('variants add no per-row work: changing one does not re-render the rows', () => {
    let renders = 0;
    const cols = [{ accessorKey: 'a', header: 'A', cell: (c) => { renders += 1; return c.getValue(); } }];
    const t = createTheme();
    const el = (variants) => React.createElement(ThemeProvider, { theme: t }, React.createElement(DataTable, { columns: cols, data, variants }));
    const r = render(el({ header: 'subtle' }));
    renders = 0;
    r.rerender(el({ header: 'tinted' }));
    assert.equal(renders, 0);
    assert.equal(r.container.querySelector('[data-density]').getAttribute('data-header-variant'), 'tinted');
});

test('every variant works with selection, pinned columns and rows, grouping, striping and the list view', () => {
    const rows = [{ id: 1, a: 'x', g: 'one' }, { id: 2, a: 'y', g: 'one' }, { id: 3, a: 'z', g: 'two' }];
    const cols = [{ accessorKey: 'a', header: 'A' }, { accessorKey: 'g', header: 'G' }];
    const combos = [
        { header: 'subtle', selection: 'tint', bulkBar: 'soft' },
        { header: 'plain', selection: 'neutral', bulkBar: 'solid' },
        { header: 'tinted', selection: 'tint', bulkBar: 'neutral' },
    ];
    for (const variants of combos) {
        for (const extra of [
            { enableRowSelection: true, enableColumnPinning: true, initialState: { columnPinning: { left: ['a'] }, rowSelection: { ids: ['1'], type: 'include' } } },
            { enableRowPinning: true, initialState: { rowPinning: { top: ['2'], bottom: [] } } },
            { enableRowGrouping: true, initialState: { grouping: ['g'] } },
            { striped: true },
            { enableListView: true, listView: true, renderListItem: ({ row }) => React.createElement('div', { 'data-item': row.id }, row.a) },
        ]) {
            const g = grid({ columns: cols, data: rows, variants, ...extra });
            assert.equal(g.root.getAttribute('data-header-variant'), variants.header);
            assert.equal(g.root.getAttribute('data-selection-variant'), variants.selection);
            assert.equal(g.root.getAttribute('data-bulkbar-variant'), variants.bulkBar);
            assert.ok(g.container.textContent.includes('x') || g.container.textContent.includes('one'), `${JSON.stringify(variants)} ${Object.keys(extra).join(',')} renders`);
            cleanup();
        }
    }
});
