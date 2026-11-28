import * as vscode from 'vscode';
import { Attempt, BridgeError, Host, MPE_EXTENSION, MPE_VIEW, Resource, Snapshot, TabSnapshot } from '../domain/types';
import { targetObserved } from '../domain/reducer';
import { VscodeSnapshot } from './vscodeSnapshot';
import { resourceOf } from './configuration';

export class MpeAdapter implements Host {
  private cached?: vscode.Extension<unknown> | null;
  constructor(private readonly snapshots: VscodeSnapshot) {}
  invalidate(): void { this.cached = undefined; }
  private extension(): vscode.Extension<unknown> | undefined {
    if (this.cached === undefined) this.cached = vscode.extensions.getExtension(MPE_EXTENSION) ?? null;
    return this.cached ?? undefined;
  }
  status(): { version?: string; active: boolean; reason?: string } {
    const extension = this.extension();
    if (!extension) return { active: false, reason: 'MPE_MISSING' };
    const manifest = extension.packageJSON as { version?: string; contributes?: { customEditors?: { viewType?: string }[] } };
    const editors = manifest.contributes?.customEditors;
    return { version: manifest.version, active: extension.isActive,
      reason: Array.isArray(editors) && editors.some(e => e.viewType === MPE_VIEW) ? undefined : 'MPE_VIEWTYPE_MISMATCH' };
  }
  async activateMpe(): Promise<void> {
    const extension = this.extension();
    if (!extension) throw new BridgeError('MPE_MISSING');
    if (this.status().reason) throw new BridgeError('MPE_VIEWTYPE_MISMATCH');
    try { await extension.activate(); }
    catch { throw new BridgeError('MPE_ACTIVATE_FAILED'); }
  }
  read(): Snapshot { return this.snapshots.read(); }
  async open(tab: TabSnapshot & { resource: Resource }, view: 'mpe' | 'source'): Promise<void> {
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.parse(tab.resource.key, true),
      view === 'mpe' ? MPE_VIEW : 'default',
      { viewColumn: tab.column, preserveFocus: false, preview: view === 'source' ? false : tab.preview });
  }
  async close(source: TabSnapshot): Promise<boolean> {
    const tab = this.snapshots.find(source);
    const s = this.read();
    const key = source.resource?.key;
    if (!key || !tab || !(tab.input instanceof vscode.TabInputText) || resourceOf(tab.input.uri).key !== key ||
        tab.isDirty || !s.documents.has(key) || s.documents.get(key)?.dirty || s.diffKeys.has(key) ||
        s.active?.kind !== 'mpe' || s.active.resource?.key !== key || s.active.group !== source.group) return false;
    // Exact Tab reference, never a focus-dependent close command.
    return await vscode.window.tabGroups.close(tab, true);
  }
  observeTarget(attempt: Attempt): { promise: Promise<boolean>; dispose(): void } {
    if (targetObserved(attempt, this.read())) return { promise: Promise.resolve(true), dispose() {} };
    let finish!: (observed: boolean) => void;
    const promise = new Promise<boolean>(resolve => { finish = resolve; });
    const disposables: vscode.Disposable[] = [];
    let done = false;
    const settle = (value: boolean): void => {
      if (done) return;
      done = true; clearTimeout(timer);
      disposables.forEach(d => d.dispose()); finish(value);
    };
    const check = (): void => { if (targetObserved(attempt, this.read())) settle(true); };
    disposables.push(vscode.window.tabGroups.onDidChangeTabs(check), vscode.window.tabGroups.onDidChangeTabGroups(check));
    const timer = setTimeout(() => settle(false), 2000);
    check();
    return { promise, dispose: () => settle(false) };
  }
}
