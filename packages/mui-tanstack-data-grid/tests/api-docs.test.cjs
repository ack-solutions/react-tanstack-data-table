// The apiRef and column-options reference pages are generated from the type definitions
// (scripts/gen-api-docs.mjs). This fails while they're out of date, so a new or changed
// method can't ship without its reference entry. Fix: `pnpm run docs:api`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const script = path.join(__dirname, '..', 'scripts', 'gen-api-docs.mjs');
const docs = path.join(__dirname, '..', '..', '..', 'docs-site', 'docs', 'api');
// Skipped outside the repo (the MUI compat harness copies only dist/tests/src).
const inRepo = fs.existsSync(script) && fs.existsSync(docs);

test('the generated API reference pages are up to date', { skip: !inRepo && 'not in the repo checkout' }, () => {
    const r = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
});
