import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, LogEvent, MPE_EXTENSION, MPE_VIEW } from '../../src/domain/types';
import { VscodeSnapshot } from '../../src/adapters/vscodeSnapshot';
import { loadConfiguration, resourceOf } from '../../src/adapters/configuration';

interface Summary { busy: boolean; paused: string | false; recent: LogEvent[] }
const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate: () => boolean, message: string, timeout = 8000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout) throw new Error(message);
    // Bounded test assertion polling only; the shipped adapter observes tabs via events.
    await delay(20);
  }
}
const key = (uri: vscode.Uri): string => resourceOf(uri).key;
const tabs = (): vscode.Tab[] => vscode.window.tabGroups.all.flatMap(g => [...g.tabs]);
const target = (uri: vscode.Uri, column?: number): vscode.Tab | undefined => tabs().find(t =>
  t.input instanceof vscode.TabInputCustom && t.input.viewType === MPE_VIEW && key(t.input.uri) === key(uri) &&
  (column === undefined || t.group.viewColumn === column));
const text = (uri: vscode.Uri, column?: number): vscode.Tab | undefined => tabs().find(t =>
  t.input instanceof vscode.TabInputText && key(t.input.uri) === key(uri) && (column === undefined || t.group.viewColumn === column));
async function command<T = unknown>(name: string, ...args: unknown[]): Promise<T | undefined> {
  return await vscode.commands.executeCommand<T>(`mdPreviewBridge.${name}`, ...args);
}

export async function run(): Promise<void> {
  const results: { name: string; status: string; elapsedMs: number; error?: string }[] = [];
  const report: Record<string, unknown> = { vscode: vscode.version, node: process.version, platform: process.platform,
    cases: results, rendering: 'NOT_RUN', codex: 'NOT_RUN', warmCustomTabMs: [] };
  const snapshots = new VscodeSnapshot();
  const extension = vscode.extensions.getExtension<{ diagnostics(): Summary }>('eriseven.markdown-auto-preview-bridge');
  assert.ok(extension);
  report.bridgeVersion = (extension.packageJSON as { version: string }).version;
  const api = await extension.activate();
  const inspect = (): Summary => api.diagnostics();
  const mpe = vscode.extensions.getExtension(MPE_EXTENSION);
  assert.ok(mpe); report.mpeVersion = (mpe.packageJSON as { version: string }).version;
  const root = vscode.workspace.workspaceFolders![0]!.uri;
  const basic = vscode.Uri.joinPath(root, 'outputs/basic.md');
  const second = vscode.Uri.joinPath(root, 'outputs/second.md');
  const hash = async (uri: vscode.Uri): Promise<string> => createHash('sha256').update(await vscode.workspace.fs.readFile(uri)).digest('hex');
  const originalHashes = { basic: await hash(basic), second: await hash(second) };
  const dependencySettings = (): string => JSON.stringify({
    associations: vscode.workspace.getConfiguration('workbench').get('editorAssociations'),
    previewMode: vscode.workspace.getConfiguration('markdown-preview-enhanced').get('previewMode'),
    scripts: vscode.workspace.getConfiguration('markdown-preview-enhanced').get('enableScriptExecution')
  });
  await mpe.activate();
  const originalSettings = dependencySettings();
  const newFile = async (name: string, source = basic): Promise<vscode.Uri> => {
    const uri = vscode.Uri.joinPath(root, 'outputs', name);
    await vscode.workspace.fs.copy(source, uri, { overwrite: false }); return uri;
  };
  const show = async (uri: vscode.Uri, column = 1, preview = false): Promise<vscode.TextEditor> =>
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri),
      { viewColumn: column, preview, preserveFocus: false, selection: new vscode.Range(0, 0, 0, 0) });
  const quiet = async (): Promise<void> => { await delay(350); await until(() => !inspect().busy, 'scheduler did not settle'); };
  const clean = async (): Promise<void> => {
    await command('pause');
    await vscode.window.tabGroups.close(tabs().filter(t => !t.isDirty), true);
    await command('resume');
  };
  const check = async (name: string, body: () => Promise<void>): Promise<void> => {
    const start = Date.now();
    try { await body(); results.push({ name, status: 'PASS', elapsedMs: Date.now() - start }); }
    catch (error) { results.push({ name, status: 'FAIL', elapsedMs: Date.now() - start, error: String(error) }); throw error; }
    console.log(`PASS ${name}`);
  };
  try {
    await check('manifest/runtime defaults and fixed command registration', async () => {
      assert.equal(snapshots.read().supportedHost, true, 'local Windows/macOS desktop must be supported');
      const settings = loadConfiguration();
      assert.equal(settings.config.valid, true);
      for (const field of ['include', 'exclude', 'enabled', 'additionalRoots', 'skipNonDefaultSelection', 'previewOnReopen', 'logLevel'] as const) {
        assert.deepEqual(settings.config[field], DEFAULT_CONFIG[field]);
      }
      const registered = await vscode.commands.getCommands(true);
      for (const name of ['previewNow', 'editSource', 'pause', 'resume', 'clearCurrentExemption', 'showDiagnostics']) {
        assert.ok(registered.includes(`mdPreviewBridge.${name}`));
      }
    });
    await check('T02: background openTextDocument has zero UI effect', async () => {
      const before = tabs().length; await vscode.workspace.openTextDocument(basic); await quiet();
      assert.equal(tabs().length, before); assert.equal(target(basic), undefined);
    });
    await check('T15/T20: invalid roots fail closed and explicit external root uses relative glob', async () => {
      const config = vscode.workspace.getConfiguration('mdPreviewBridge');
      for (const value of ['relative/path', 'https://example.com/root', 'file:///C:/root?query', 'file:///C:/root#fragment',
        `${root.toString()}?query`, `${root.toString()}#fragment`, `${root.toString()}/../other`, `${root.toString()}/bad%root`]) {
        await config.update('additionalRoots', [value], vscode.ConfigurationTarget.Global);
        const loaded = loadConfiguration(); assert.equal(loaded.config.valid, false);
        assert.equal(loaded.policy.matches(resourceOf(basic)), false);
      }
      const external = vscode.Uri.joinPath(root, '../external 资料 # %');
      await config.update('additionalRoots', [external.toString()], vscode.ConfigurationTarget.Global);
      const loaded = loadConfiguration(); assert.equal(loaded.config.valid, true);
      assert.equal(loaded.policy.matches(resourceOf(vscode.Uri.joinPath(external, 'outputs/中文 # %.md'))), true);
      assert.equal(loaded.policy.matches(resourceOf(vscode.Uri.joinPath(external, 'other.md'))), true);
      await config.update('additionalRoots', undefined, vscode.ConfigurationTarget.Global);
    });
    await check('T01/T17: already-loaded A becomes active, correct MPE target, exact source cleanup', async () => {
      await show(basic);
      await until(() => !!target(basic) && !text(basic), 'A target/cleanup missing'); await quiet();
      assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab, target(basic));
      assert.equal(snapshots.read().active?.kind, 'mpe');
      assert.equal(inspect().recent.filter(e => e.event === 'complete').at(-1)?.result, 'converted');
    });
    await check('T05: editSource, switch, close/reopen preserve editing; explicit retry allowed', async () => {
      assert.equal(await command('editSource'), 'sourceOpened');
      await until(() => !!text(basic), 'source not opened'); await quiet();
      assert.ok(text(basic));
      await vscode.window.tabGroups.close(text(basic)!, true);
      await show(basic); await quiet(); assert.ok(text(basic));
      assert.equal(await command('previewNow'), 'converted'); assert.equal(text(basic), undefined);
    });
    await clean();
    await check('T01/T17: distinct B temporary tab converts without wrong URI', async () => {
      await show(second, 1, true); await until(() => !!target(second) && !text(second), 'B not converted'); await quiet();
      assert.equal(target(basic), undefined); assert.equal(key((target(second)!.input as vscode.TabInputCustom).uri), key(second));
    });
    await clean();
    await check('T07: real dirty buffer survives automatic and explicit requests', async () => {
      await command('pause'); const uri = await newFile('dirty.md'); const editor = await show(uri);
      const old = editor.document.getText();
      await editor.edit(builder => builder.insert(new vscode.Position(0, 0), 'UNSAVED SENTINEL\n'));
      await command('resume'); await quiet();
      assert.equal(await command('previewNow'), 'DIRTY'); assert.ok(text(uri)); assert.equal(target(uri), undefined);
      assert.equal(editor.document.getText(), `UNSAVED SENTINEL\n${old}`); assert.equal(editor.document.isDirty, true);
      // This is the only intentional fixture edit; save is a simulated explicit user action in test code.
      await editor.document.save(); await show(uri); await quiet(); assert.ok(text(uri));
      report.dirtyBuffer = 'sentinel preserved before explicit test save; bridge performed no save';
    });
    await clean();
    await check('T08: file/file diff in another group blocks both auto and explicit', async () => {
      await command('pause'); const uri = await newFile('diff.md');
      await vscode.commands.executeCommand('vscode.diff', uri, second, 'Bridge diff fixture', { viewColumn: 2, preview: false });
      await until(() => snapshots.read().diffKeys.has(key(uri)), 'diff missing');
      await show(uri, 1); await command('resume'); await quiet();
      const current = snapshots.read();
      const mismatch = current.editorKey !== key(uri) || current.editorColumn !== 1;
      // 1.82 can retain the diff's embedded activeTextEditor while activeTab is the source.
      // Both ordered guards must block; never weaken the zero-open/data-preservation assertions.
      assert.equal(await command('previewNow'), mismatch ? 'NOT_TEXT_TAB' : 'DIFF_RESOURCE');
      report.diffGuard = mismatch ? 'NOT_TEXT_TAB (embedded diff editor mismatch)' : 'DIFF_RESOURCE';
      assert.equal(target(uri), undefined); assert.ok(text(uri));
    });
    await clean();
    await check('T10: same URI in two groups, only captured source may close', async () => {
      await command('pause'); const uri = await newFile('split.md');
      await show(uri, 1); await show(uri, 2); const other = text(uri, 1); assert.ok(other);
      await command('resume'); assert.equal(await command('previewNow'), 'converted');
      assert.ok(tabs().includes(other)); assert.ok(target(uri, 2)); assert.equal(text(uri, 2), undefined);
    });
    await clean();
    await check('T19: positioned selection stays source', async () => {
      const config = vscode.workspace.getConfiguration('mdPreviewBridge');
      await config.update('skipNonDefaultSelection', true, vscode.ConfigurationTarget.Global);
      const uri = await newFile('positioned-extra.md');
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri),
        { preview: false, selection: new vscode.Range(2, 0, 2, 0) });
      await quiet(); assert.ok(text(uri)); assert.equal(target(uri), undefined);
      await config.update('skipNonDefaultSelection', undefined, vscode.ConfigurationTarget.Global);
    });
    await clean();
    await check('link opener: vscode.open with explicit default selection converts', async () => {
      const uri = await newFile('link-default.md');
      await vscode.commands.executeCommand('vscode.open', uri, { preview: false, selection: new vscode.Range(0, 0, 0, 0) });
      await until(() => !!target(uri) && !text(uri), 'default-position link did not convert'); await quiet();
    });
    await clean();
    await check('link opener: delayed programmatic selection honors positioned opt-out', async () => {
      const config = vscode.workspace.getConfiguration('mdPreviewBridge');
      await config.update('skipNonDefaultSelection', false, vscode.ConfigurationTarget.Global);
      const uri = await newFile('link-delayed-selection.md');
      const events: (number | undefined)[] = [];
      const subscription = vscode.window.onDidChangeTextEditorSelection(event => {
        if (key(event.textEditor.document.uri) === key(uri)) events.push(event.kind);
      });
      try {
        const editor = await show(uri);
        editor.selection = new vscode.Selection(2, 0, 2, 0);
        await until(() => events.includes(vscode.TextEditorSelectionChangeKind.Command), 'programmatic selection event missing');
        await until(() => !!target(uri) && !text(uri), 'delayed-selection link did not convert'); await quiet();
        report.linkSelectionEvents = events;
      } finally {
        subscription.dispose();
        await config.update('skipNonDefaultSelection', undefined, vscode.ConfigurationTarget.Global);
      }
    });
    await clean();
    await check('T02/T15: out-of-scope and empty include do not auto-open; explicit works', async () => {
      const config = vscode.workspace.getConfiguration('mdPreviewBridge');
      await config.update('include', ['outputs/**/*.md'], vscode.ConfigurationTarget.Global);
      const outside = vscode.Uri.joinPath(root, 'outside.md'); await vscode.workspace.fs.copy(basic, outside);
      await show(outside); await quiet(); assert.equal(target(outside), undefined);
      assert.equal(await command('previewNow'), 'converted');
      await config.update('include', [], vscode.ConfigurationTarget.Global);
      const uri = await newFile('empty-range.md'); await show(uri); await quiet(); assert.equal(target(uri), undefined);
      await config.update('include', undefined, vscode.ConfigurationTarget.Global);
    });
    await clean();
    await check('default settings: MD -> JSON -> close -> same MD twice, new MD, explicit editing stays source', async () => {
      const config = vscode.workspace.getConfiguration('mdPreviewBridge');
      assert.equal(config.get('previewOnReopen'), true);
      assert.equal(config.get('skipNonDefaultSelection'), false);
      try {
        const uri = await newFile('repeat-link.md');
        const json = vscode.Uri.joinPath(root, 'config.json');
        await vscode.workspace.fs.writeFile(json, Buffer.from('{"example":true}'));
        await show(uri); await until(() => !!target(uri) && !text(uri), 'first MD preview missing'); await quiet();
        for (let i = 0; i < 2; i++) {
          await vscode.commands.executeCommand('vscode.open', json, { preview: false }); await quiet();
          assert.ok(text(json)); assert.equal(target(json), undefined);
          await vscode.window.tabGroups.close(text(json)!, true);
          await vscode.commands.executeCommand('vscode.open', uri, { preview: false, selection: new vscode.Range(2, 0, 2, 0) });
          await until(() => !!target(uri) && !text(uri) && vscode.window.tabGroups.activeTabGroup.activeTab === target(uri), 'repeated MD preview missing');
          await quiet();
        }
        const fresh = await newFile('after-json-new.md');
        await show(fresh); await until(() => !!target(fresh) && !text(fresh), 'new MD preview missing'); await quiet();
        await command('editSource'); await quiet(); assert.ok(text(fresh));
        await vscode.window.tabGroups.close(text(fresh)!, true);
        await show(fresh); await quiet(); assert.ok(text(fresh));
      } finally {
        await config.update('previewOnReopen', undefined, vscode.ConfigurationTarget.Global);
        await config.update('skipNonDefaultSelection', undefined, vscode.ConfigurationTarget.Global);
      }
    });
    await clean();
    await check('T16: encoded URI characters and fragment-free identity', async () => {
      const uri = await newFile('中文 空格 # %.md');
      assert.equal(key(uri.with({ fragment: 'L3' })), key(uri));
      await show(uri); await until(() => !!target(uri) && !text(uri), 'encoded URI conversion missing'); await quiet();
    });
    await clean();
    await check('commands reject arbitrary/noncurrent arguments without UI operation', async () => {
      await command('pause'); await show(basic); const before = tabs().length;
      assert.equal(await command('previewNow', 'workbench.action.closeAllEditors'), 'INVALID_ARGUMENT');
      assert.equal(await command('editSource', second), 'INVALID_ARGUMENT');
      assert.equal(tabs().length, before); await command('resume');
    });
    await clean();
    await check('20 independent warm auto opens: custom-tab latency only, no render claim', async () => {
      const timings: number[] = [];
      for (let index = 0; index < 20; index++) {
        const uri = await newFile(`warm-${index}.md`, index % 2 ? second : basic);
        const start = Date.now(); await show(uri, 1, index % 2 === 0);
        await until(() => !!target(uri), `warm ${index} target missing`);
        timings.push(Date.now() - start);
        await until(() => !text(uri) && !inspect().busy, `warm ${index} cleanup missing`);
      }
      report.warmCustomTabMs = timings;
      report.p95CustomTabMs = [...timings].sort((a, b) => a - b)[Math.ceil(timings.length * 0.95) - 1];
      report.performanceClock = 'showTextDocument invocation to observed custom tab; includes source-open time';
    });
    await check('fixture hashes, dependency settings unchanged; diagnostics are redacted', async () => {
      assert.deepEqual({ basic: await hash(basic), second: await hash(second) }, originalHashes);
      assert.equal(dependencySettings(), originalSettings);
      assert.equal(inspect().recent.some(e => e.resourceKey !== undefined), false);
      report.hashes = originalHashes; report.dependencySettingsUnchanged = true;
    });
    report.status = 'PASS';
  } catch (error) { report.status = 'FAIL'; report.error = String(error); throw error; }
  finally {
    report.diagnostics = inspect(); report.finalSnapshot = { ...snapshots.read(), documents: undefined, diffKeys: [...snapshots.read().diffKeys] };
    await writeFile(process.env.BRIDGE_REPORT!, JSON.stringify(report, null, 2));
    console.log(`Integration ${String(report.status)}: ${results.length} cases; ${process.env.BRIDGE_REPORT}`);
  }
}
