// Print the changelog section for one version — used as the GitHub Release notes.
//
//   node scripts/release-notes.mjs <package-dir> <version>
//   node scripts/release-notes.mjs mui-tanstack-data-grid 1.26.0
//
// Reads docs-site/docs/changelog.mdx (the mui-tanstack-data-grid changelog) and prints the
// body of `## [<version>]` up to the next `---` separator, plus a link to the full changelog.
// Prints a one-line fallback when there's no section (e.g. the legacy package).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [pkgDir, version] = process.argv.slice(2);
if (!pkgDir || !version) {
    console.error('usage: node scripts/release-notes.mjs <package-dir> <version>');
    process.exit(2);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'packages', pkgDir, 'package.json'), 'utf8'));
const npmUrl = `https://www.npmjs.com/package/${pkg.name}/v/${version}`;
const docsUrl = 'https://ack-solutions.github.io/react-tanstack-data-table/docs';
const fallback = `Published \`${pkg.name}@${version}\` to npm: ${npmUrl}`;

let section = '';
if (pkgDir === 'mui-tanstack-data-grid') {
    const changelog = readFileSync(join(root, 'docs-site/docs/changelog.mdx'), 'utf8');
    const heading = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\][^\\n]*\\n`, 'm');
    const match = heading.exec(changelog);
    if (match) {
        const rest = changelog.slice(match.index + match[0].length);
        const end = rest.search(/^---\s*$/m);
        section = (end === -1 ? rest : rest.slice(0, end)).trim();
    }
}

if (!section) {
    console.log(fallback);
} else {
    // Docusaurus admonitions (`:::warning[Title]`) render as plain text on GitHub — turn them
    // into GitHub's alert syntax so they still stand out.
    const body = section.replace(
        /^([ \t]*):::(\w+)\[([^\]]*)\][ \t]*\n([\s\S]*?)^[ \t]*:::[ \t]*$/gm,
        (_, indent, kind, title, inner) => {
            const alert = kind === 'warning' || kind === 'danger' ? 'WARNING' : kind === 'tip' ? 'TIP' : 'NOTE';
            const lines = [`[!${alert}]`, `**${title}**`, ...inner.replace(/\n$/, '').split('\n').map((l) => l.trim())];
            return lines.map((l) => `${indent}> ${l}`.trimEnd()).join('\n');
        },
    );
    // Site-relative doc links (`](/features/x)`) would point at github.com — make them absolute.
    const linked = body.replace(/\]\(\/(?!\/)/g, `](${docsUrl}/`);
    console.log(`${linked}\n\n---\n[npm](${npmUrl}) · [Full changelog](${docsUrl}/changelog)`);
}
