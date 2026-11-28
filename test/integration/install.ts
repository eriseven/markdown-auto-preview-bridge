import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { MPE_VIEW } from '../../src/domain/types';

const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn: () => boolean): Promise<void> {
  for (let n = 0; n < 400; n++) { if (fn()) return; await delay(20); }
  throw new Error('Installed extension target/cleanup not observed');
}
export async function run(): Promise<void> {
  const report: Record<string, unknown> = { vscode: vscode.version, rendering: 'NOT_RUN', codex: 'NOT_RUN' };
  const root = vscode.workspace.workspaceFolders![0]!.uri;
  const tabs = (): vscode.Tab[] => vscode.window.tabGroups.all.flatMap(g => [...g.tabs]);
  const eq = (a: vscode.Uri, b: vscode.Uri): boolean => a.toString() === b.toString();
  const source = (uri: vscode.Uri): vscode.Tab | undefined => tabs().find(t => t.input instanceof vscode.TabInputText && eq(t.input.uri, uri));
  const target = (uri: vscode.Uri): vscode.Tab | undefined => tabs().find(t => t.input instanceof vscode.TabInputCustom && t.input.viewType === MPE_VIEW && eq(t.input.uri, uri));
  const command = async (name: string): Promise<unknown> => await vscode.commands.executeCommand(`mdPreviewBridge.${name}`);
  const settings = (): string => JSON.stringify({
    mode: vscode.workspace.getConfiguration('markdown-preview-enhanced').get('previewMode'),
    associations: vscode.workspace.getConfiguration('workbench').get('editorAssociations')
  });
  try {
    const extension = vscode.extensions.getExtension('local-md-preview-bridge.markdown-auto-preview-bridge');
    assert.ok(extension); assert.ok(extension.extensionPath.includes(`${path.sep}extensions${path.sep}`));
    report.installedPath = extension.extensionPath; report.version = (extension.packageJSON as { version: string }).version;
    await extension.activate(); const beforeSettings = settings();
    const cases: string[] = []; report.cases = cases;
    for (const name of ['basic.md', 'second.md']) {
      const uri = vscode.Uri.joinPath(root, 'outputs', name);
      const bytes = await vscode.workspace.fs.readFile(uri);
      const beforeHash = createHash('sha256').update(bytes).digest('hex');
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), { preview: false });
      await until(() => !!target(uri) && !source(uri));
      assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab, target(uri));
      cases.push(`auto + cleanup: ${name}`);
      if (process.env.BRIDGE_CAPTURE === '1') {
        // Give the external renderer a bounded visual-observation window; this is not a readiness protocol.
        const captureDelay = Math.min(10_000, Math.max(0, Number(process.env.BRIDGE_CAPTURE_DELAY_MS) || 1800));
        await delay(captureDelay);
        const image = path.join(process.env.BRIDGE_ROOT!, 'artifacts', `render-${vscode.version}-${name}-${captureDelay}ms.png`);
        const captured = await promisify(execFile)('pwsh', ['-NoProfile', '-File',
          path.join(process.env.BRIDGE_ROOT!, 'scripts/capture-window.ps1'), '-HostProcessId', String(process.pid), '-OutputPath', image]);
        console.log(captured.stdout); cases.push(`screenshot captured (requires visual review): ${image}`);
      }
      await delay(150); assert.equal(await command('editSource'), 'sourceOpened');
      await delay(350); assert.ok(source(uri)); cases.push(`edit exemption: ${name}`);
      assert.equal(createHash('sha256').update(await vscode.workspace.fs.readFile(uri)).digest('hex'), beforeHash);
    }
    await command('pause');
    const dirtyUri = vscode.Uri.joinPath(root, 'outputs/dirty-install.md');
    await vscode.workspace.fs.copy(vscode.Uri.joinPath(root, 'outputs/basic.md'), dirtyUri);
    const editor = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(dirtyUri), { preview: false });
    await editor.edit(edit => edit.insert(new vscode.Position(0, 0), 'UNSAVED INSTALL TEST\n'));
    assert.equal(await command('previewNow'), 'DIRTY'); assert.ok(editor.document.getText().startsWith('UNSAVED INSTALL TEST'));
    assert.equal(editor.document.isDirty, true); cases.push('dirty buffer retained');
    // Test-owned buffer saved explicitly, never by the bridge.
    await editor.document.save();
    await vscode.commands.executeCommand('vscode.diff', vscode.Uri.joinPath(root, 'outputs/basic.md'), dirtyUri, 'Installed diff', { viewColumn: 2 });
    await vscode.window.showTextDocument(editor.document, { viewColumn: 1, preview: false });
    await delay(200); assert.ok(['DIFF_RESOURCE', 'NOT_TEXT_TAB'].includes(String(await command('previewNow'))));
    cases.push('file/file diff retained');
    await vscode.workspace.getConfiguration('mdPreviewBridge').update('enabled', false, vscode.ConfigurationTarget.Global);
    await command('resume');
    const disabledUri = vscode.Uri.joinPath(root, 'outputs/disabled.md');
    await vscode.workspace.fs.copy(vscode.Uri.joinPath(root, 'outputs/basic.md'), disabledUri);
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(disabledUri), { preview: false });
    await delay(500); assert.ok(source(disabledUri)); assert.equal(target(disabledUri), undefined);
    cases.push('enabled=false rollback keeps source');
    assert.equal(settings(), beforeSettings); report.settingsUnchanged = true;
    report.status = 'PASS';
  } catch (error) { report.status = 'FAIL'; report.error = String(error); throw error; }
  finally { await writeFile(process.env.BRIDGE_REPORT!, JSON.stringify(report, null, 2)); console.log(`Installed smoke: ${String(report.status)}`); }
}
