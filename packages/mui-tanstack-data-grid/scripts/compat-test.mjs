// Run the test suite against another MUI / React major, without touching the workspace.
//
//   node scripts/compat-test.mjs <mui-major> [react-major]
//   node scripts/compat-test.mjs 5 18      # MUI 5 + React 18
//   node scripts/compat-test.mjs 9 19      # MUI 9 + React 19
//
// Copies the BUILT package (dist), the tests and src (one test reads src) into a temp dir,
// installs that MUI/React version there with npm, and runs `node --test`. Build first
// (`pnpm run build`). CI runs it for every supported major (.github/workflows/ci.yml).
import { execSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [muiMajor, reactMajor = '19'] = process.argv.slice(2);
if (!/^\d+$/.test(muiMajor ?? '') || !/^\d+$/.test(reactMajor)) {
    console.error('usage: node scripts/compat-test.mjs <mui-major> [react-major]');
    process.exit(2);
}

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), `dt-compat-mui${muiMajor}-`));

try {
    for (const part of ['dist', 'tests', 'src']) cpSync(join(pkgDir, part), join(dir, part), { recursive: true });
    writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({
            name: `compat-mui${muiMajor}`,
            private: true,
            type: 'commonjs',
            dependencies: {
                ...pkg.dependencies,
                // A peer since 2.0: the app installs TanStack Table itself.
                '@tanstack/react-table': pkg.peerDependencies['@tanstack/react-table'],
                '@mui/material': `^${muiMajor}`,
                '@mui/icons-material': `^${muiMajor}`,
                '@emotion/react': pkg.devDependencies['@emotion/react'],
                '@emotion/styled': pkg.devDependencies['@emotion/styled'],
                react: `^${reactMajor}`,
                'react-dom': `^${reactMajor}`,
                xlsx: pkg.devDependencies.xlsx,
                // The interaction tests' DOM environment.
                '@happy-dom/global-registrator': pkg.devDependencies['@happy-dom/global-registrator'],
                '@testing-library/react': pkg.devDependencies['@testing-library/react'],
                '@testing-library/dom': pkg.devDependencies['@testing-library/dom'],
            },
        }, null, 2),
    );
    console.log(`Installing MUI ${muiMajor} + React ${reactMajor} in ${dir} …`);
    execSync('npm install --no-audit --no-fund --loglevel=error', { cwd: dir, stdio: 'inherit' });
    const v = (name) => JSON.parse(readFileSync(join(dir, 'node_modules', name, 'package.json'), 'utf8')).version;
    console.log(`Testing against @mui/material ${v('@mui/material')}, react ${v('react')}`);
    execSync('node --test tests/*.test.cjs', { cwd: dir, stdio: 'inherit' });
} finally {
    rmSync(dir, { recursive: true, force: true });
}
