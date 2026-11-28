import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { MPE_EXTENSION, MPE_VIEW } from '../../src/domain/types';

export async function run(): Promise<void> {
  const mode = process.env.BRIDGE_TEST_MODE;
  const report: Record<string, unknown> = { mode, vscode: vscode.version, trusted: vscode.workspace.isTrusted };
  try {
    const extension = vscode.extensions.getExtension('local-md-preview-bridge.markdown-auto-preview-bridge');
    assert.ok(extension); await extension.activate();
    if (mode === 'missing') assert.equal(vscode.extensions.getExtension(MPE_EXTENSION), undefined);
    else assert.equal(vscode.workspace.isTrusted, false);
    const uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders![0]!.uri, 'outputs/basic.md');
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document, { preview: false });
    await new Promise(resolve => setTimeout(resolve, 700));
    const result = await vscode.commands.executeCommand('mdPreviewBridge.previewNow');
    assert.equal(result, mode === 'missing' ? 'MPE_MISSING' : 'UNTRUSTED');
    const tabs = vscode.window.tabGroups.all.flatMap(g => [...g.tabs]);
    assert.ok(tabs.some(t => t.input instanceof vscode.TabInputText && t.input.uri.toString() === uri.toString()));
    assert.equal(tabs.some(t => t.input instanceof vscode.TabInputCustom && t.input.viewType === MPE_VIEW), false);
    assert.equal(document.isDirty, false);
    await vscode.commands.executeCommand('mdPreviewBridge.pause');
    report.diagnostics = await vscode.commands.executeCommand('mdPreviewBridge.showDiagnostics');
    report.status = 'PASS'; report.reason = result;
  } catch (error) { report.status = 'FAIL'; report.error = String(error); throw error; }
  finally { await writeFile(process.env.BRIDGE_REPORT!, JSON.stringify(report, null, 2)); console.log(`${mode}: ${String(report.status)}`); }
}
