import { build } from 'esbuild';
import { readdir, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const files = (await readdir('test/unit')).filter(f => f.endsWith('.test.ts'));
await mkdir('dist/unit', { recursive: true });
await build({ entryPoints: files.map(f => `test/unit/${f}`), outdir: 'dist/unit', bundle: true,
  platform: 'node', format: 'cjs', target: 'node22', outExtension: { '.js': '.cjs' } });
const result = spawnSync(process.execPath, ['--test', ...files.map(f => `dist/unit/${f.replace('.ts', '.cjs')}`)], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
