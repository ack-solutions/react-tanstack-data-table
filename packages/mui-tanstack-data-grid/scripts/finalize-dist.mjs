// Post-build finalize step. Three jobs:
//
// 1. Add explicit .js / index.js extensions to every relative import/export in
//    dist/esm. TypeScript (module: ES2020) emits extensionless specifiers like
//    `export * from './components'`. Lenient bundlers (Vite, esbuild) cope, but
//    strict ESM resolvers — webpack 5 / Rspack / Next.js, and Node's native ESM
//    loader — require "fully specified" paths once a file is ESM, and otherwise
//    fail with "Can't resolve './components'". So we rewrite them here.
//
// 2. Drop a package.json into dist/esm ({ type: module }). It MUST repeat
//    "sideEffects": false — bundlers resolve sideEffects from the *closest*
//    package.json to a module, so a nested marker without it shadows the root flag
//    and silently disables tree-shaking. (2.0 is ESM-only: there is no CJS build.)
//
// 3. Add the same extensions to the declarations in dist/types. Under
//    `moduleResolution: "nodenext"` / `"node16"` TypeScript doesn't resolve an extensionless
//    relative import in an ESM package, so every export of the package was missing there.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const esmDir = join(pkgDir, 'dist/esm');
const typesDir = join(pkgDir, 'dist/types');

/** All files under a directory whose name ends with `ext`, recursively. */
function filesUnder(dir, ext) {
    const out = [];
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) out.push(...filesUnder(full, ext));
        else if (name.endsWith(ext)) out.push(full);
    }
    return out;
}

/**
 * Resolve an extensionless relative specifier to a fully-specified one, or null to leave it.
 * `ext` is what the target is on disk (`.js`, or `.d.ts` for a declaration); the specifier
 * always says `.js`, which TypeScript maps to the declaration beside it.
 */
function withExtension(fromFile, spec, ext) {
    if (!spec.startsWith('.')) return null;        // bare specifier (react, @mui, xlsx) — leave it
    if (/\.(js|mjs|cjs|json|css)$/i.test(spec)) return null; // already specified
    const target = resolve(dirname(fromFile), spec);
    if (existsSync(`${target}${ext}`)) return `${spec}.js`;
    if (existsSync(join(target, `index${ext}`))) return `${spec}/index.js`;
    return null;
}

// Matches the module specifier in: `… from '…'`, `import('…')`, and bare `import '…'`.
const SPECIFIER = /(from\s*|import\s*\(\s*|import\s+)(["'])(\.[^"']+)\2/g;

function addExtensions(dir, ext) {
    let rewritten = 0;
    for (const file of filesUnder(dir, ext)) {
        const src = readFileSync(file, 'utf8');
        const next = src.replace(SPECIFIER, (match, lead, quote, spec) => {
            const fixed = withExtension(file, spec, ext);
            return fixed ? `${lead}${quote}${fixed}${quote}` : match;
        });
        if (next !== src) {
            writeFileSync(file, next);
            rewritten += 1;
        }
    }
    return rewritten;
}

const rewritten = addExtensions(esmDir, '.js');
const rewrittenTypes = addExtensions(typesDir, '.d.ts');

writeFileSync(
    join(pkgDir, 'dist/esm/package.json'),
    `${JSON.stringify({ type: 'module', sideEffects: false }, null, 2)}\n`,
);

console.log(
    `finalize-dist: added ESM extensions in ${rewritten} module(s) and ${rewrittenTypes} declaration(s); wrote dist/esm/package.json (sideEffects:false)`,
);
