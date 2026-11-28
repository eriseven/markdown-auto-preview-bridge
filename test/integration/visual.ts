import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { MPE_VIEW } from '../../src/domain/types';

const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
export async function run(): Promise<void> {
  const samples: { name: string; mode: string; image: string; expected: string }[] = [];
  const report: Record<string, unknown> = { vscode: vscode.version, samples, rendering: 'REQUIRES_VISUAL_REVIEW' };
  const configuration = vscode.workspace.getConfiguration('markdown-preview-enhanced');
  const previous = configuration.get<string>('previewMode');
  const workspace = vscode.workspace.workspaceFolders![0]!.uri;
  const artifacts = path.join(process.env.BRIDGE_ROOT!, 'artifacts/visual');
  await mkdir(artifacts, { recursive: true });
  try {
    const extension = vscode.extensions.getExtension('local-md-preview-bridge.markdown-auto-preview-bridge');
    assert.ok(extension); await extension.activate();
    const run = async (name: string, mode: string, b: boolean, cold: boolean): Promise<void> => {
      const base = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(workspace, 'outputs', b ? 'second.md' : 'basic.md'));
      const content = Buffer.from(base).toString('utf8').replace(/^# /, `# ${name} · `);
      const uri = vscode.Uri.joinPath(workspace, 'outputs', `${name}.md`);
      await vscode.workspace.fs.writeFile(uri, Buffer.from(content));
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri),
        { preview: false, viewColumn: 1, selection: new vscode.Range(0, 0, 0, 0) });
      for (let i = 0; i < 400; i++) {
        const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
        if (tab?.input instanceof vscode.TabInputCustom && tab.input.viewType === MPE_VIEW && tab.input.uri.toString() === uri.toString()) break;
        if (i === 399) throw new Error(`Missing target ${name}`);
        await delay(20);
      }
      await delay(cold ? 6000 : 1200);
      const image = path.join(artifacts, `${name}.png`);
      await promisify(execFile)('pwsh', ['-NoProfile', '-File', path.join(process.env.BRIDGE_ROOT!, 'scripts/capture-window.ps1'),
        '-HostProcessId', String(process.pid), '-OutputPath', image]);
      samples.push({ name, mode, image, expected: b ? 'B / 山峰99 / Python / 橙圆 / a²+b²=c²' : 'A / 海洋42 / JavaScript / 蓝方块 / E=mc²' });
    };
    for (const [index, mode] of ['Single Preview', 'Multiple Previews', 'Previews Only'].entries()) {
      await configuration.update('previewMode', mode, vscode.ConfigurationTarget.Global);
      await run(`mode-${index}-A`, mode, false, true);
      await run(`mode-${index}-B`, mode, true, false);
    }
    await configuration.update('previewMode', 'Multiple Previews', vscode.ConfigurationTarget.Global);
    for (let index = 0; index < 20; index++) await run(`sample-${String(index).padStart(2, '0')}`, 'Multiple Previews', index % 2 === 1, false);
    report.status = 'CAPTURED';
  } catch (error) { report.status = 'FAIL'; report.error = String(error); throw error; }
  finally {
    await configuration.update('previewMode', previous, vscode.ConfigurationTarget.Global);
    await writeFile(process.env.BRIDGE_REPORT!, JSON.stringify(report, null, 2));
    console.log(`Visual samples: ${samples.length}; ${String(report.status)} (content must be reviewed separately)`);
  }
}
