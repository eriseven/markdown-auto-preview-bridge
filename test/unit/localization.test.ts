import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = (file: string): Record<string, string> => JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
const locales = ['zh-cn', 'zh-tw'];
void test('manifest translations cover every reference in both Chinese locales', () => {
  const manifest = readFileSync('package.json', 'utf8');
  const keys = [...manifest.matchAll(/%([\w.]+)%/g)].map(match => match[1]!).sort();
  for (const file of ['package.nls.json', ...locales.map(locale => `package.nls.${locale}.json`)]) {
    const messages = json(file);
    assert.deepEqual(Object.keys(messages).sort(), keys, file);
    for (const value of Object.values(messages)) assert.ok(value.trim().length > 0, file);
  }
});
void test('runtime translations cover messages and preserve all interpolation placeholders', () => {
  const keys = new Set<string>();
  for (const file of ['src/diagnostics.ts', 'src/commands.ts', 'src/adapters/configuration.ts']) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:vscode\.l10n\.t\(|^\s+[A-Z_]+: )'((?:\\.|[^'\\])*)'/gm)) {
      keys.add(JSON.parse(`"${match[1]!.replaceAll('"', '\\"')}"`) as string);
    }
  }
  const policy = readFileSync('src/services/uriPolicy.ts', 'utf8');
  for (const match of policy.matchAll(/this\.errors\.push\('([^']+)'\)/g)) keys.add(match[1]!);
  const placeholders = (value: string): string[] => [...value.matchAll(/\{\d+\}/g)].map(match => match[0]).sort();
  for (const locale of locales) {
    const messages = json(`l10n/bundle.l10n.${locale}.json`);
    assert.deepEqual(Object.keys(messages).sort(), [...keys].sort(), locale);
    for (const [key, value] of Object.entries(messages)) {
      assert.ok(value.trim().length > 0);
      assert.deepEqual(placeholders(value), placeholders(key), `${locale}: ${key}`);
    }
  }
});
