// The keyboard focus ring (--dt-focus-ring) keeps 3:1 against the grid's surfaces (WCAG 2.2
// 1.4.11 / 2.4.13) for any primary colour, in light and dark; the default blue is unchanged.
const h = require('./helpers/dom.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const mui = require(require.resolve('@mui/material/styles', { paths: [process.cwd()] }));
const colors = require(require.resolve('@mui/material/colors', { paths: [process.cwd()] }));

const { ThemeProvider, createTheme, getContrastRatio, decomposeColor } = mui;
const { React, DataTable, render, cleanup } = h;
test.afterEach(() => cleanup());

const columns = [{ accessorKey: 'name', header: 'Name' }];
const data = [{ id: 1, name: 'Alice' }];

function ring(theme, props = {}) {
    const r = render(React.createElement(ThemeProvider, { theme }, React.createElement(DataTable, { columns, data, ...props })));
    const value = getComputedStyle(r.container.querySelector('[data-density]')).getPropertyValue('--dt-focus-ring').trim();
    cleanup();
    return value;
}
const mix = (a, b, w) => {
    const ca = decomposeColor(a).values;
    const cb = decomposeColor(b).values;
    return `rgb(${[0, 1, 2].map((i) => Math.round(ca[i] * w + cb[i] * (1 - w))).join(', ')})`;
};
const worstContrast = (ring, theme) => {
    const paper = theme.palette.background.paper;
    return Math.min(getContrastRatio(ring, paper), getContrastRatio(ring, mix(theme.palette.primary.main, paper, 0.16)));
};

test('the default blue is unchanged (it already passes)', () => {
    assert.equal(ring(createTheme()), createTheme().palette.primary.main);
});

test('every MUI colour and a few custom ones reach 3:1 in light and dark', () => {
    const mains = [
        ...['red', 'pink', 'purple', 'deepPurple', 'indigo', 'blue', 'lightBlue', 'cyan', 'teal', 'green', 'lightGreen', 'lime', 'yellow', 'amber', 'orange', 'deepOrange', 'brown', 'grey', 'blueGrey'].map((c) => colors[c][500]),
        '#ed6c02', '#ffeb3b', '#00e5ff', '#9c27b0', '#2e7d32',
    ];
    for (const mode of ['light', 'dark']) {
        for (const main of mains) {
            const theme = createTheme({ palette: { mode, primary: { main } } });
            const value = ring(theme);
            assert.ok(worstContrast(value, theme) >= 3, `${mode} ${main} → ${value}: ${worstContrast(value, theme).toFixed(2)}:1`);
        }
    }
});

test('orange (2.9:1 on white as primary.main) gets a darker ring of the same hue', () => {
    const theme = createTheme({ palette: { primary: { main: '#ed6c02' } } });
    const value = ring(theme);
    assert.notEqual(value, '#ed6c02');
    assert.ok(worstContrast(value, theme) >= 3);
});

test('CSS-variable themes: the dark scheme gets its own ring', () => {
    const theme = createTheme({ cssVariables: { colorSchemeSelector: 'class' }, colorSchemes: { light: { palette: { primary: { main: '#ffeb3b' } } }, dark: { palette: { primary: { main: '#ffeb3b' } } } } });
    const css = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText));
    render(React.createElement(ThemeProvider, { theme }, React.createElement(DataTable, { columns, data })));
    const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).filter((t) => !css.includes(t) && t.includes('--dt-focus-ring'));
    const values = [...new Set(rules.flatMap((t) => [...t.matchAll(/--dt-focus-ring:\s*([^;]+);/g)].map((m) => m[1].trim())))];
    assert.ok(values.length >= 2, `a light and a dark value: ${values.join(' | ')}`);
});

test('overrides win: palette key, styleOverrides and slotProps.root.style', () => {
    assert.equal(ring(createTheme({ palette: { tanstackDataGrid: { focusRing: '#123456' } } })), '#123456');
    assert.equal(ring(createTheme({ components: { MuiTanstackDataGrid: { styleOverrides: { root: { '--dt-focus-ring': '#654321' } } } } })), '#654321');
    assert.equal(ring(createTheme(), { slotProps: { root: { style: { '--dt-focus-ring': '#abcdef' } } } }), '#abcdef');
});

test('cells, headers and filter chips use the token', () => {
    render(React.createElement(DataTable, { columns, data, enableColumnFilter: true, enableFilterChips: true, initialState: { columnFilter: { filters: [{ id: '1', columnId: 'name', operator: 'contains', value: 'A' }], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' } } }));
    const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText));
    assert.ok(rules.some((t) => /focus-visible/.test(t) && t.includes('var(--dt-focus-ring)')), 'cell / header focus');
    assert.ok(rules.some((t) => /Mui-focusVisible/.test(t) && t.includes('var(--dt-focus-ring,')), 'chip focus');
    assert.ok(!rules.some((t) => /focus-visible/.test(t) && t.includes('var(--dt-resize-handle)')), 'no focus ring left on the resize-handle colour');
});
