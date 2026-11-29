// `xlsx` is an OPTIONAL peer dependency (SheetJS abandoned the npm package at 0.18.5
// with unfixable parsing advisories). This grid only WRITES workbooks, and loads xlsx
// lazily on the Excel export path. Guard: Excel export works when xlsx is installed, and
// throws a clear, caught "install the peer" error when it is absent — never a raw
// module-resolution crash. CSV export never touches xlsx.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildXlsxBlob } = require('../dist/esm/utils/export/serialize.js');
const { loadXlsx, XLSX_MISSING_MESSAGE } = require('../dist/esm/utils/export/load-xlsx.js');

test('Excel export works when xlsx IS installed (writes a workbook blob)', async () => {
    const res = await buildXlsxBlob([{ unit: 'A-101', type: 'Flat' }, { unit: 'A-102', type: 'Shop' }], { sheetName: 'Units' });
    assert.ok(res.blob instanceof Blob, 'returns a Blob');
    assert.ok(res.blob.size > 0, 'the workbook has bytes');
    assert.equal(res.rows, 2);
    assert.equal(res.truncated, false);
});

test('the missing-peer message names xlsx and points at CSV', () => {
    assert.match(XLSX_MISSING_MESSAGE, /xlsx/);
    assert.match(XLSX_MISSING_MESSAGE, /CSV/i);
});

test('Excel export with xlsx ABSENT throws the clear peer error (not a module-resolution crash)', async () => {
    // Simulate the peer not being installed: the import fails the way Node's ESM loader does.
    const missing = () => {
        const err = new Error("Cannot find package 'xlsx' imported from load-xlsx.js");
        err.code = 'ERR_MODULE_NOT_FOUND';
        return Promise.reject(err);
    };
    await assert.rejects(
        loadXlsx(missing),
        (err) => err instanceof Error && err.message === XLSX_MISSING_MESSAGE,
        'loadXlsx rejects with the actionable message, not a raw ERR_MODULE_NOT_FOUND',
    );
});
