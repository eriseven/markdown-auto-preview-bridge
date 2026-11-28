const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const events = [];
const key = uri => uri.with({ fragment: '' }).toString();
function snapshot(event) {
  events.push({ event, time: Date.now(), activeEditor: vscode.window.activeTextEditor?.document.uri.toString(),
    groups: vscode.window.tabGroups.all.map(g => ({ column: g.viewColumn, active: g.isActive,
      tabs: g.tabs.map(t => ({ label: t.label, active: t.isActive, dirty: t.isDirty, preview: t.isPreview,
        type: t.input.constructor.name, uri: t.input.uri?.toString(), viewType: t.input.viewType })) })) });
}
async function waitFor(predicate, timeout = 5000) {
  if (predicate()) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { sub.dispose(); reject(new Error('Observation deadline')); }, timeout);
    const sub = vscode.window.tabGroups.onDidChangeTabs(() => {
      if (predicate()) { clearTimeout(timer); sub.dispose(); resolve(); }
    });
    if (predicate()) { clearTimeout(timer); sub.dispose(); resolve(); }
  });
}
exports.run = async () => {
  const report = { version: vscode.version, node: process.version, platform: process.platform,
    mpe: {}, cases: [], events, rendering: 'NOT_RUN', codex: 'NOT_RUN' };
  const subs = [vscode.window.tabGroups.onDidChangeTabs(() => snapshot('tabs')),
    vscode.window.tabGroups.onDidChangeTabGroups(() => snapshot('groups')),
    vscode.window.onDidChangeActiveTextEditor(() => snapshot('editor'))];
  const configuration = vscode.workspace.getConfiguration();
  const before = configuration.get('workbench.editorAssociations');
  const previewBefore = configuration.get('markdown-preview-enhanced.previewMode');
  try {
    const mpe = vscode.extensions.getExtension('shd101wyy.markdown-preview-enhanced');
    assert.ok(mpe);
    report.mpe = { version: mpe.packageJSON.version, customEditors: mpe.packageJSON.contributes.customEditors };
    for (const file of ['package.json', 'out/native/extension.js']) {
      report.mpe[file] = crypto.createHash('sha256').update(await fs.readFile(vscode.Uri.joinPath(mpe.extensionUri, file).fsPath)).digest('hex');
    }
    await mpe.activate();
    const root = vscode.workspace.workspaceFolders[0].uri;
    for (const mode of ['Single Preview', 'Multiple Previews', 'Previews Only']) {
      await configuration.update('markdown-preview-enhanced.previewMode', mode, vscode.ConfigurationTarget.Global);
      for (const preview of [true, false]) {
        const uri = vscode.Uri.joinPath(root, 'outputs', preview ? 'basic.md' : 'second.md');
        await vscode.commands.executeCommand('vscode.openWith', uri, 'default', { preview, viewColumn: 1 });
        await waitFor(() => vscode.window.tabGroups.activeTabGroup.activeTab?.input instanceof vscode.TabInputText);
        const group = vscode.window.tabGroups.activeTabGroup;
        const source = group.activeTab;
        assert.equal(key(source.input.uri), key(uri));
        snapshot('before-open');
        await vscode.commands.executeCommand('vscode.openWith', uri, 'markdown-preview-enhanced',
          { viewColumn: group.viewColumn, preserveFocus: false, preview: source.isPreview });
        const target = () => group.tabs.find(t => t.input instanceof vscode.TabInputCustom &&
          t.input.viewType === 'markdown-preview-enhanced' && key(t.input.uri) === key(uri));
        await waitFor(target);
        snapshot('observed-target');
        const sourceSurvived = group.tabs.includes(source);
        let closed = null;
        if (sourceSurvived) {
          assert.equal(source.isDirty, false);
          assert.equal(group.activeTab, target());
          closed = await vscode.window.tabGroups.close(source, true);
          assert.equal(closed, true);
          assert.ok(group.tabs.includes(target()));
        }
        report.cases.push({ mode, preview, sourceSurvived, closed, target: true });
        // Cleanup only captured, clean tabs inside this disposable test host.
        const tabs = vscode.window.tabGroups.all.flatMap(g => [...g.tabs]).filter(t => !t.isDirty);
        await vscode.window.tabGroups.close(tabs, true);
      }
    }
    await configuration.update('markdown-preview-enhanced.previewMode', 'Multiple Previews', vscode.ConfigurationTarget.Global);
    for (const association of [false, true]) {
      await configuration.update('workbench.editorAssociations', association ? { '*.md': 'markdown-preview-enhanced' } : {}, vscode.ConfigurationTarget.Global);
      const uri = vscode.Uri.joinPath(root, 'outputs/basic.md');
      await vscode.commands.executeCommand('vscode.open', uri, { preview: false });
      snapshot(`native-open-association-${association}`);
      report.cases.push({ nativeOpen: true, association, input: vscode.window.tabGroups.activeTabGroup.activeTab?.input.constructor.name });
      await vscode.window.tabGroups.close(vscode.window.tabGroups.all.flatMap(g => [...g.tabs]).filter(t => !t.isDirty), true);
    }
    report.result = 'PASS';
  } catch (error) {
    report.result = 'FAIL'; report.error = String(error?.stack ?? error); throw error;
  } finally {
    await configuration.update('markdown-preview-enhanced.previewMode', previewBefore, vscode.ConfigurationTarget.Global);
    await configuration.update('workbench.editorAssociations', before, vscode.ConfigurationTarget.Global);
    subs.forEach(s => s.dispose());
    await fs.writeFile(process.env.BRIDGE_REPORT, JSON.stringify(report, null, 2));
    console.log(`P0 ${report.result}: ${report.cases.length} cases; ${process.env.BRIDGE_REPORT}`);
  }
};
