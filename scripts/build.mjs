import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
const result = await build({ entryPoints: ['src/extension.ts'], outfile: 'dist/extension.js', bundle: true,
  platform: 'node', format: 'cjs', target: 'node18', external: ['vscode'], sourcemap: true, metafile: true });
await writeFile('dist/meta.json', JSON.stringify(result.metafile, null, 2));
if (!result.metafile.outputs['dist/extension.js']?.imports.some(i => i.path === 'vscode' && i.external)) {
  throw new Error('Build must keep vscode external');
}
console.log('Built dist/extension.js (vscode external)');
