import * as vscode from 'vscode';
import { loadConfiguration, resourceOf } from './adapters/configuration';
import { VscodeSnapshot } from './adapters/vscodeSnapshot';
import { MpeAdapter } from './adapters/mpe';
import { Diagnostics } from './diagnostics';
import { Scheduler } from './services/scheduler';
import { SessionState } from './services/sessionState';
import { isMarkdown } from './services/uriPolicy';
import { registerCommands } from './commands';

let live: { dispose(): void } | undefined;
export function activate(context: vscode.ExtensionContext): { diagnostics(): object } | undefined {
  if (live) return;
  let settings = loadConfiguration();
  const snapshots = new VscodeSnapshot();
  const adapter = new MpeAdapter(snapshots);
  const diagnostics = new Diagnostics(adapter, () => settings);
  const scheduler = new Scheduler(adapter, new SessionState(), () => settings, event => diagnostics.record(event));
  diagnostics.attach(scheduler);
  const reconcile = (): void => { scheduler.reconcile(); diagnostics.refresh(); };
  const subscriptions = [
    vscode.window.onDidChangeActiveTextEditor(reconcile),
    vscode.window.tabGroups.onDidChangeTabs(reconcile),
    vscode.window.tabGroups.onDidChangeTabGroups(reconcile),
    vscode.workspace.onDidChangeTextDocument(event => {
      const resource = resourceOf(event.document.uri);
      if (event.contentChanges.length && resource.scheme === 'file' && isMarkdown(resource)) {
        scheduler.documentChanged(resource.key); diagnostics.refresh();
      }
    }),
    vscode.window.onDidChangeTextEditorSelection(event => {
      // Initialization/default selection notifications aren't evidence of new user intent.
      if (event.kind !== undefined || event.selections.some(s => !s.isEmpty || s.active.line !== 0 || s.active.character !== 0)) {
        scheduler.selectionChanged(resourceOf(event.textEditor.document.uri).key,
          event.kind === vscode.TextEditorSelectionChangeKind.Keyboard || event.kind === vscode.TextEditorSelectionChangeKind.Mouse);
      }
    }),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('mdPreviewBridge') || event.affectsConfiguration('markdown-preview-enhanced') ||
          event.affectsConfiguration('workbench.editorAssociations')) {
        scheduler.configurationChanged(); settings = loadConfiguration(); diagnostics.refresh();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      scheduler.configurationChanged(); settings = loadConfiguration(); diagnostics.refresh();
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => { scheduler.invalidate(); diagnostics.refresh(); }),
    vscode.extensions.onDidChange(() => { adapter.invalidate(); scheduler.invalidate(); diagnostics.refresh(); }),
    vscode.workspace.onDidRenameFiles(event => {
      scheduler.invalidate();
      for (const file of event.files) {
        const protection = scheduler.session.get(resourceOf(file.oldUri).key);
        if (Object.keys(protection).length) scheduler.session.mark(resourceOf(file.newUri).key, { ...protection });
      }
    })
  ];
  // Synchronous setup: capture restored text tabs before any await or MPE activation.
  scheduler.baseline();
  registerCommands(context, scheduler, adapter, diagnostics);
  diagnostics.refresh();
  live = { dispose: () => {
    subscriptions.forEach(s => s.dispose()); scheduler.dispose(); diagnostics.dispose(); live = undefined;
  } };
  context.subscriptions.push(live);
  if (context.extensionMode === vscode.ExtensionMode.Test) return { diagnostics: () => diagnostics.summary() };
  return undefined;
}
export function deactivate(): void { live?.dispose(); }
