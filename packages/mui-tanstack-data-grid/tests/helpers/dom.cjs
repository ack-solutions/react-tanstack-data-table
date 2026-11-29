// Shared setup for interaction tests: a browser-like DOM (happy-dom) on the globals, then
// React Testing Library. Require this FIRST in a test file — before React / the grid — so
// they see `window` / `document`. Each `node --test` file runs in its own process, so these
// globals never leak into the server-rendering tests.
const { GlobalRegistrator } = require('@happy-dom/global-registrator');

if (!globalThis.__dtDomRegistered) {
    GlobalRegistrator.register({ url: 'http://localhost/', width: 1280, height: 800 });
    globalThis.__dtDomRegistered = true;
    // Tell React this is a test environment, so act() warnings are accurate.
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
}

const rtl = require('@testing-library/react');
const React = require('react');
const { DataTable } = require('../../dist/cjs/index.js');

/** Render a grid and return Testing Library's queries plus a live `api` getter. */
function renderGrid(props) {
    const apiRef = React.createRef();
    const utils = rtl.render(React.createElement(DataTable, { apiRef, ...props }));
    return { ...utils, apiRef, api: () => apiRef.current };
}

/** All visible body cells of one column, as text. */
function columnText(container, colId) {
    return [...container.querySelectorAll(`[role="gridcell"][data-col-id="${colId}"]`)].map((c) => c.textContent);
}

module.exports = { ...rtl, React, DataTable, renderGrid, columnText };
