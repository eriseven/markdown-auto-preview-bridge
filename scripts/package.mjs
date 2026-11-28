import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
await mkdir('artifacts', { recursive: true });
// Permit packaging a fresh checkout; vsce's prepublish will still type-check/rebuild.
try { await access('dist/extension.js'); }
catch {
  const build = spawnSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
const cli = 'node_modules/@vscode/vsce/vsce';
const list = spawnSync(process.execPath, [cli, 'ls', '--no-dependencies'], { encoding: 'utf8' });
if (list.status !== 0) throw new Error(list.stderr);
console.log(list.stdout);
const files = list.stdout.trim().split(/\r?\n/).filter(Boolean);
const allowed = new Set(['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'dist/extension.js',
  'package.nls.json', 'package.nls.zh-cn.json', 'package.nls.zh-tw.json',
  'l10n/bundle.l10n.zh-cn.json', 'l10n/bundle.l10n.zh-tw.json']);
if (files.some(f => !allowed.has(f)) || [...allowed].some(f => !files.includes(f))) throw new Error('Unexpected or missing VSIX payload');
await writeFile('artifacts/vsix-files.txt', `${files.join('\n')}\n`);
const output = `artifacts/${pkg.name}-${pkg.version}.vsix`;
const result = spawnSync(process.execPath, [cli, 'package', '--no-dependencies', '--allow-missing-repository',
  '--no-rewrite-relative-links', '--out', output], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
const sha256 = createHash('sha256').update(await readFile(output)).digest('hex');
const report = { file: output, bytes: (await stat(output)).size, sha256, node: process.version,
  platform: process.platform, vsce: pkg.devDependencies['@vscode/vsce'], files };
await writeFile(`${output}.sha256`, `${sha256}  ${pkg.name}-${pkg.version}.vsix\n`);
await writeFile('artifacts/package-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
