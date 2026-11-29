// MUI 6 moved inner-element props into `slotProps`; MUI 9 removed the old props; MUI 5 only
// knows the old ones. The wrong form is silently ignored and leaks to the DOM. These checks
// render the real MUI components with the grid's compat helpers and assert the prop lands
// with no React warning — run them against every supported MUI major (scripts/compat-test.mjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const M = require('@mui/material');
const {
    MUI_MAJOR,
    checkboxInputProps,
    textFieldInnerProps,
    listItemTextPrimaryProps,
    menuListProps,
} = require('../dist/cjs/utils/mui-compat.js');

const h = React.createElement;

/** Render, collecting console.error output (React's unknown-prop warnings land there). */
function render(el) {
    const warnings = [];
    const original = console.error;
    console.error = (...args) => warnings.push(args.map(String).join(' '));
    try {
        return { html: renderToStaticMarkup(el), warnings };
    } finally {
        console.error = original;
    }
}

const menu = (extra) =>
    h(M.Menu, { open: true, disablePortal: true, anchorEl: null, transitionDuration: 0, ...extra }, h(M.MenuItem, null, 'a'));
const noUnknownPropWarning = (warnings) =>
    assert.ok(!warnings.some((w) => /does not recognize the/.test(w)), `unexpected DOM prop warning:\n${warnings.join('\n')}`);

test(`MUI_MAJOR reads the installed @mui/material (${M.version})`, () => {
    assert.equal(MUI_MAJOR, Number.parseInt(M.version, 10));
});

test('Checkbox: the <input> gets its aria-label', () => {
    const { html, warnings } = render(h(M.Checkbox, checkboxInputProps({ 'aria-label': 'Select row' })));
    assert.match(html, /<input[^>]*aria-label="Select row"/);
    noUnknownPropWarning(warnings);
});

test('TextField: Input props (adornment), <input> props and label props all land', () => {
    const { html, warnings } = render(
        h(M.TextField, {
            label: 'From',
            ...textFieldInnerProps({
                input: { startAdornment: h('i', { id: 'ADORN' }) },
                htmlInput: { 'data-html-input': 'yes' },
                inputLabel: { shrink: true, 'data-label': 'yes' },
            }),
        }),
    );
    assert.match(html, /id="ADORN"/, 'adornment');
    assert.match(html, /<input[^>]*data-html-input="yes"/, '<input> props');
    assert.match(html, /<label[^>]*data-label="yes"/, 'label props');
    noUnknownPropWarning(warnings);
});

test('ListItemText: primary Typography props land', () => {
    const { html, warnings } = render(h(M.ListItemText, { primary: 'P', ...listItemTextPrimaryProps({ 'data-primary': 'yes' }) }));
    assert.match(html, /data-primary="yes"/);
    noUnknownPropWarning(warnings);
});

test('Menu: the MenuList gets its aria-label, and other slotProps (paper) still apply', () => {
    const { html, warnings } = render(menu(menuListProps({ 'aria-label': 'Row actions' }, { paper: { 'data-paper': 'yes' } })));
    assert.match(html, /<ul[^>]*aria-label="Row actions"/);
    assert.match(html, /data-paper="yes"/);
    noUnknownPropWarning(warnings);
});
