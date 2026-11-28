import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface Summary { note: string; rules: { errors: string[] } }
export async function run(): Promise<void> {
  if (process.env.BRIDGE_LOCALE_BOOTSTRAP === '1') return;
  const locale = process.env.BRIDGE_TEST_LOCALE!;
  const translated = ['zh-cn', 'zh-tw'].includes(locale);
  const report: Record<string, unknown> = { requestedLocale: locale, hostLanguage: vscode.env.language, vscode: vscode.version };
  report.nlsConfiguration = process.env.VSCODE_NLS_CONFIG;
  const config = vscode.workspace.getConfiguration('mdPreviewBridge');
  try {
    assert.equal(vscode.env.language, locale);
    const extension = vscode.extensions.getExtension('local-md-preview-bridge.markdown-auto-preview-bridge');
    assert.ok(extension); assert.ok(extension.extensionPath.includes(`${path.sep}extensions${path.sep}`));
    await extension.activate();
    report.version = (extension.packageJSON as { version: string }).version;
    const manifest = extension.packageJSON as { contributes: { commands: { command: string; title: string | { value: string; original: string } }[] } };
    const nls = JSON.parse(await readFile(path.join(extension.extensionPath, translated ? `package.nls.${locale}.json` : 'package.nls.json'), 'utf8')) as Record<string, string>;
    const label = manifest.contributes.commands.find(c => c.command === 'mdPreviewBridge.previewNow')!.title;
    const title = typeof label === 'string' ? label : label.value;
    assert.equal(title, nls['command.previewNow']); report.commandTitle = title;
    const bundle = translated ? JSON.parse(await readFile(path.join(extension.extensionPath, `l10n/bundle.l10n.${locale}.json`), 'utf8')) as Record<string, string> : {};
    const note = 'A preview tab does not prove rendering is complete. Scope rules apply to all entry points.';
    const summary = await vscode.commands.executeCommand<Summary>('mdPreviewBridge.showDiagnostics');
    assert.ok(summary); assert.equal(summary.note, bundle[note] ?? note); report.runtimeNote = summary.note;
    await config.update('additionalRoots', ['relative/path'], vscode.ConfigurationTarget.Global);
    const invalid = await vscode.commands.executeCommand<Summary>('mdPreviewBridge.showDiagnostics');
    const error = 'additionalRoots contains an invalid absolute local folder URI.';
    assert.ok(invalid?.rules.errors.includes(bundle[error] ?? error)); report.configurationErrors = invalid.rules.errors;
    report.status = 'PASS';
  } catch (error) { report.status = 'FAIL'; report.error = String(error); throw error; }
  finally {
    await config.update('additionalRoots', undefined, vscode.ConfigurationTarget.Global);
    await writeFile(process.env.BRIDGE_REPORT!, JSON.stringify(report, null, 2));
  }
}
