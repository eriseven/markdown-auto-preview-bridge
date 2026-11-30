import { access, cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { existsSync } from 'node:fs';
import { downloadAndUnzipVSCode, runTests } from '@vscode/test-electron';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] ?? 'integration';
const suite = mode === 'locale' ? 'locale' : mode === 'visual' ? 'visual' : mode === 'installed' ? 'install' : mode === 'missing' || mode === 'untrusted' ? 'guards' : 'run';
const locale = process.env.BRIDGE_TEST_LOCALE ?? 'en';
const suitePath = path.join(root, `dist/${mode}.cjs`);
if (mode !== 'p0') await build({ entryPoints: [path.join(root, `test/integration/${suite}.ts`)],
  outfile: suitePath, bundle: true, platform: 'node', format: 'cjs', target: 'node18', external: ['vscode'] });
const version = process.env.VSCODE_TEST_VERSION ?? '1.148.0';
const mpe = process.env.MPE_EXTENSION_PATH ?? path.join(homedir(), '.vscode/extensions/shd101wyy.markdown-preview-enhanced-0.8.41');
const localCode = process.env.VSCODE_EXECUTABLE_PATH ?? (version === '1.148.0'
  ? process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Microsoft VS Code/Code.exe')
    : process.platform === 'darwin' ? ['Code', 'Electron']
      .map(name => `/Applications/Visual Studio Code.app/Contents/MacOS/${name}`).find(existsSync) : undefined
  : undefined);
await mkdir(path.join(root, '.test-runtime'), { recursive: true });
await mkdir(path.join(root, 'artifacts'), { recursive: true });
// macOS Unix-domain sockets have a short path limit; keep the user-data path compact.
const sandbox = await mkdtemp(path.join(root, '.test-runtime', process.platform === 'darwin' ? 't-' : `${mode}-${version}-`));
const extensions = path.join(sandbox, 'extensions');
const userData = path.join(sandbox, process.platform === 'darwin' ? 'u' : 'user-data');
const home = path.join(sandbox, 'home');
const workspace = path.join(sandbox, 'workspace');
await mkdir(path.join(userData, 'User'), { recursive: true });
await mkdir(home, { recursive: true });
await mkdir(extensions, { recursive: true });
await cp(path.join(root, 'test/fixtures'), workspace, { recursive: true });
const manifest = JSON.parse(await readFile(path.join(mpe, 'package.json'), 'utf8'));
if (mode !== 'missing') await cp(mpe, path.join(extensions, `${manifest.publisher}.${manifest.name}-${manifest.version}`), { recursive: true });
await writeFile(path.join(userData, 'User/settings.json'), JSON.stringify({
  'workbench.startupEditor': 'none',
  'security.workspace.trust.enabled': mode === 'untrusted',
  'security.workspace.trust.startupPrompt': 'never',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'update.mode': 'none',
  'telemetry.telemetryLevel': 'off',
  'chat.disableAIFeatures': true,
  'markdown-preview-enhanced.automaticallyShowPreviewOfMarkdownBeingEdited': false,
  'markdown-preview-enhanced.previewMode': 'Multiple Previews'
}, null, 2));
const vscodeExecutablePath = localCode ?? await downloadAndUnzipVSCode(version);
if (['installed', 'visual', 'locale'].includes(mode)) {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const vsix = path.join(root, 'artifacts', `${pkg.name}-${pkg.version}.vsix`);
  const cli = process.platform === 'win32' ? path.join(path.dirname(vscodeExecutablePath), 'bin/code.cmd') : vscodeExecutablePath;
  const quote = value => `"${value.replaceAll('"', '')}"`;
  const languagePacks = { 'zh-cn': 'ms-ceintl.vscode-language-pack-zh-hans',
    'zh-tw': 'ms-ceintl.vscode-language-pack-zh-hant', fr: 'ms-ceintl.vscode-language-pack-fr' };
  const packages = [vsix];
  if (mode === 'locale' && locale !== 'en') {
    if (!languagePacks[locale]) throw new Error(`Unsupported test locale: ${locale}`);
    packages.push(languagePacks[locale]);
  }
  for (const packagePath of packages) {
    const args = ['--user-data-dir', userData, '--extensions-dir', extensions, '--install-extension', packagePath, '--force'];
    const installed = spawnSync(process.platform === 'win32' ? quote(cli) : cli,
      process.platform === 'win32' ? args.map(quote) : args,
      { shell: process.platform === 'win32', stdio: 'inherit' });
    if (installed.status !== 0) throw new Error(`Extension installation failed (${installed.status})`);
  }
}
const options = {
  vscodeExecutablePath,
  extensionDevelopmentPath: ['p0', 'installed', 'visual', 'locale'].includes(mode) ? path.join(root, 'test/p0') : root,
  extensionTestsPath: mode === 'p0' ? path.join(root, 'test/p0/run.cjs') : suitePath,
  extensionTestsEnv: {
    BRIDGE_REPORT: path.join(root, `artifacts/${mode}-${version}${mode === 'locale' ? `-${locale}` : ''}.json`),
    BRIDGE_TEST_LOCALE: locale,
    BRIDGE_TEST_MODE: mode,
    BRIDGE_CAPTURE: process.env.BRIDGE_CAPTURE ?? '',
    BRIDGE_CAPTURE_DELAY_MS: process.env.BRIDGE_CAPTURE_DELAY_MS ?? '1800',
    BRIDGE_ROOT: root,
    USERPROFILE: home, HOME: home
  },
  launchArgs: [workspace, `--user-data-dir=${userData}`, `--extensions-dir=${extensions}`,
    ...(mode === 'locale' ? [`--locale=${locale}`] : []),
    ...(mode === 'untrusted' ? [] : ['--disable-workspace-trust']),
    '--skip-welcome', '--skip-release-notes', '--disable-updates', '--no-sandbox']
};
if (mode === 'untrusted' || mode === 'locale') {
  // test-electron 3.1.0 unconditionally adds --disable-workspace-trust.
  // Use the documented Extension Host CLI for this one test, with the same isolation.
  const args = [...options.launchArgs,
    `--extensionDevelopmentPath=${options.extensionDevelopmentPath}`,
    `--extensionTestsPath=${options.extensionTestsPath}`];
  if (mode === 'locale' && locale !== 'en') {
    // CLI installs the pack, but the first desktop start registers languagepacks.json.
    // A separate warmup host builds that registry before testing the selected locale.
    const warmup = spawnSync(vscodeExecutablePath, args, { stdio: 'inherit',
      env: { ...process.env, ...options.extensionTestsEnv, BRIDGE_LOCALE_BOOTSTRAP: '1' } });
    if (warmup.status !== 0) throw new Error(`Locale warmup failed (${warmup.status})`);
    await access(path.join(userData, 'languagepacks.json'));
  }
  const result = spawnSync(vscodeExecutablePath, args,
    { stdio: 'inherit', env: { ...process.env, ...options.extensionTestsEnv } });
  if (result.status !== 0) throw new Error(`${mode} host failed (${result.status})`);
} else await runTests(options);
