import * as vscode from 'vscode';
import { resourceOf } from './adapters/configuration';
import { MpeAdapter } from './adapters/mpe';
import { Diagnostics, describe } from './diagnostics';
import { Scheduler } from './services/scheduler';
import { isMarkdown } from './services/uriPolicy';

export function registerCommands(context: vscode.ExtensionContext, scheduler: Scheduler, adapter: MpeAdapter, diagnostics: Diagnostics): void {
  const validCurrent = (args: unknown[]): boolean => {
    const current = adapter.read().active;
    if (!current?.resource || !['text', 'mpe'].includes(current.kind) || !isMarkdown(current.resource)) return false;
    return args.length === 0 || (args.length === 1 && args[0] instanceof vscode.Uri && resourceOf(args[0]).key === current.resource.key);
  };
  const register = (id: string, action: (args: unknown[]) => Promise<unknown> | unknown): void => {
    context.subscriptions.push(vscode.commands.registerCommand(`mdPreviewBridge.${id}`, async (...args: unknown[]) => {
      const result = await action(args);
      diagnostics.refresh();
      if (typeof result === 'string' && /^[A-Z_]+$/.test(result)) {
        void vscode.window.showInformationMessage(vscode.l10n.t('Markdown: {0}', describe(result))).then(undefined, () => undefined);
      }
      return result;
    }));
  };
  register('previewNow', args => validCurrent(args) ? scheduler.previewNow() : 'INVALID_ARGUMENT');
  register('editSource', args => validCurrent(args) ? scheduler.editSource() : 'INVALID_ARGUMENT');
  register('clearCurrentExemption', args => {
    if (!validCurrent(args)) return 'INVALID_ARGUMENT';
    return scheduler.clear(adapter.read().active!.resource!.key);
  });
  register('pause', args => args.length ? 'INVALID_ARGUMENT' : scheduler.pause());
  register('resume', args => args.length ? 'INVALID_ARGUMENT' : scheduler.resume());
  register('showDiagnostics', args => args.length ? 'INVALID_ARGUMENT' : diagnostics.show());
}
