// With a custom `exportExcelWriter`, the optional `xlsx` peer must never be loaded. Its own
// file, so this process has never imported xlsx: an ESM resolve hook then fails ANY attempt
// to resolve it (patching the CommonJS resolver can't see an ESM `import()`).
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeModule = require('node:module');

const canHook = typeof nodeModule.registerHooks === 'function'; // Node 22.15+ / 23.5+
const resolveAttempts = [];
if (canHook) {
    nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (specifier === 'xlsx') {
                resolveAttempts.push(specifier);
                throw new Error('xlsx must not be resolved when a writer is given');
            }
            return nextResolve(specifier, context);
        },
    });
}

test('a custom excelWriter builds the file and xlsx is never loaded', { skip: !canHook && 'needs module.registerHooks (Node 22.15+)' }, async () => {
    const { buildXlsxBlob } = require('../dist/esm/utils/export/serialize.js');
    let seen;
    const writer = (records, ctx) => {
        seen = { records, ctx };
        return new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    };
    const res = await buildXlsxBlob([{ unit: 'A-101' }], { sheetName: 'Units', writer });
    assert.deepEqual(seen, { records: [{ unit: 'A-101' }], ctx: { sheetName: 'Units' } });
    assert.ok(res.blob instanceof Blob);
    assert.equal(res.blob.size, 4);
    assert.match(res.blob.type, /spreadsheetml/);

    const asBlob = await buildXlsxBlob([{ a: 1 }], { writer: async () => new Blob(['x']) });
    assert.equal(asBlob.blob.size, 1, 'a Blob from the writer is used as-is');
    assert.deepEqual(resolveAttempts, [], 'xlsx was never resolved');
});

test('the hook really catches an xlsx import (guards the test above)', { skip: !canHook && 'needs module.registerHooks (Node 22.15+)' }, async () => {
    await assert.rejects(import('xlsx'), /must not be resolved/);
    resolveAttempts.length = 0;
});
