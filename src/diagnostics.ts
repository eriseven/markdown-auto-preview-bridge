import * as vscode from 'vscode';
import { Config, LogEvent, MPE_EXTENSION, MPE_VIEW, Reason } from './domain/types';
import { Scheduler } from './services/scheduler';
import { UriPolicy, isMarkdown } from './services/uriPolicy';
import { MpeAdapter } from './adapters/mpe';

const descriptions: Record<Reason, string> = {
  BUSY: 'An operation is still running. Please wait, or reload the window if it remains unresponsive.',
  TIMEOUT_UNCERTAIN: 'MPE timed out and auto preview is paused. The operation may still finish later.',
  MPE_MISSING: 'MPE is unavailable. Install or enable {0} in the Extensions view.',
  MPE_ACTIVATE_FAILED: 'MPE could not start. Source is kept; check the MPE logs.',
  MPE_VIEWTYPE_MISMATCH: 'This MPE version does not provide the expected editor. Check the installed version.',
  TARGET_NOT_OBSERVED: 'The matching MPE preview was not found. Source is kept.',
  OPEN_FAILED: 'Could not open the preview. Source and editing protection are kept.',
  DIRTY: 'This file has unsaved changes. Source is kept.',
  DIFF_RESOURCE: 'This file is open in a comparison view. Source is kept.',
  UNTRUSTED: 'Trust this workspace before opening MPE previews.',
  NOT_TEXT_TAB: 'Select a Markdown source tab or an MPE custom editor tab first.',
  UNSUPPORTED_SCHEME: 'Only local Markdown file URIs without query strings are supported.',
  UNSUPPORTED_HOST: 'This version supports local desktop VS Code on Windows and macOS only.',
  STATE_CAPACITY: 'Session protection storage is full. Auto preview is paused; reload the window.',
  INVALID_ARGUMENT: 'This command only accepts the current Markdown tab. Select it first.',
  DISABLED: 'Auto preview is disabled in settings.',
  PAUSED: 'Auto preview is paused in this window.',
  UNSUPPORTED_EXTENSION: 'This file is not a supported Markdown file.',
  OUT_OF_SCOPE: 'This file is outside the configured preview scope.',
  INVALID_CONFIG: 'Check the auto preview settings for invalid values.',
  DOCUMENT_UNAVAILABLE: 'The source document is unavailable. No preview was opened.',
  POSITIONED_SELECTION: 'The cursor position or selection is protected. Source is kept.',
  MANUAL_EXEMPT: 'This file is kept in editing mode. Use Preview Now to read it again.',
  ALREADY_ATTEMPTED: 'Auto preview has already been attempted for this file. Use Preview Now to retry.',
  STARTUP_BASELINE: 'This source tab was already open at startup. Use Preview Now to preview it.',
  PREVIOUS_FAILURE: 'An earlier preview failed. Use Preview Now to retry.',
  STALE_ATTEMPT: 'The editor state changed. The pending action was cancelled.',
  CLEANUP_SKIPPED: 'Source is kept because the editor state could not be verified.',
  CLOSE_FAILED: 'The source tab could not be closed. It has been kept.',
  DISPOSED: 'The extension is no longer active.'
};
export function describe(reason: string): string {
  const message = descriptions[reason as Reason];
  return message ? vscode.l10n.t(message, MPE_EXTENSION) : reason;
}

export class Diagnostics implements vscode.Disposable {
  private readonly output = vscode.window.createOutputChannel('Markdown Auto Preview Bridge');
  private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  private readonly notified = new Set<string>();
  private readonly recent: LogEvent[] = [];
  private lastError?: Reason;
  private scheduler?: Scheduler;
  constructor(private readonly adapter: MpeAdapter, private readonly settings: () => { config: Config; policy: UriPolicy }) {
    this.status.name = vscode.l10n.t('Markdown Auto Preview');
    this.status.command = 'mdPreviewBridge.showDiagnostics';
  }
  attach(scheduler: Scheduler): void { this.scheduler = scheduler; }
  record(event: LogEvent): void {
    this.recent.push(event); if (this.recent.length > 100) this.recent.shift();
    const level = this.settings().config.logLevel;
    if (level !== 'off') this.output.appendLine(JSON.stringify(this.redact(event, level === 'debug')));
    if (event.event === 'failed' || event.event === 'timeout' || event.reason === 'STATE_CAPACITY') {
      this.lastError = event.reason;
      if (event.reason && !this.notified.has(event.reason)) {
        this.notified.add(event.reason);
        void vscode.window.showWarningMessage(vscode.l10n.t('Markdown Auto Preview: {0}', describe(event.reason))).then(undefined, () => undefined);
      }
    }
    this.refresh();
  }
  private redact(event: LogEvent, debug: boolean): LogEvent {
    return { ...event, resourceKey: debug ? event.resourceKey : undefined };
  }
  refresh(): void {
    const resource = this.adapter.read().active?.resource;
    if (!resource || !isMarkdown(resource)) { this.status.hide(); return; }
    const scheduler = this.scheduler;
    const dependency = this.adapter.status();
    const text = scheduler?.session.paused || !this.settings().config.enabled ? vscode.l10n.t('Paused') :
      scheduler?.session.get(resource.key).manualExempt ? vscode.l10n.t('Keep Editing') :
        dependency.reason ? vscode.l10n.t('MPE Unavailable') : vscode.l10n.t('Auto Preview');
    this.status.text = `$(book) ${text}`;
    this.status.tooltip = vscode.l10n.t('Markdown Auto Preview Bridge\nClick for diagnostics. Search for Markdown in the Command Palette to edit, preview, pause or resume.');
    this.status.show();
  }
  summary(): object {
    const { config, policy } = this.settings();
    const debug = config.logLevel === 'debug';
    const associations = vscode.workspace.getConfiguration('workbench').get<Record<string, string>>('editorAssociations', {});
    return { vscode: vscode.version, platform: process.platform, mpe: this.adapter.status(), channel: MPE_VIEW,
      trusted: vscode.workspace.isTrusted, enabled: config.enabled,
      rules: { include: config.include, exclude: config.exclude, additionalRootCount: config.additionalRoots.length,
         skipNonDefaultSelection: config.skipNonDefaultSelection, previewOnReopen: config.previewOnReopen,
         ...policy.summary(debug), errors: config.errors },
      paused: this.scheduler?.session.paused ?? false, busy: this.scheduler?.busy,
      protections: this.scheduler?.session.summary(), lastError: this.lastError,
      dependencySettings: {
        previewMode: vscode.workspace.getConfiguration('markdown-preview-enhanced').get('previewMode'),
        automaticPreview: vscode.workspace.getConfiguration('markdown-preview-enhanced').get('automaticallyShowPreviewOfMarkdownBeingEdited'),
        editorAssociations: debug ? associations : {
          count: Object.keys(associations).length, md: associations['*.md'], markdown: associations['*.markdown']
        }
      },
      note: vscode.l10n.t('A preview tab does not prove rendering is complete. Scope rules apply to all entry points.'),
      recent: this.recent.map(e => this.redact(e, debug)) };
  }
  show(): object {
    const summary = this.summary(); this.output.appendLine(JSON.stringify(summary, null, 2)); this.output.show(true);
    return summary;
  }
  dispose(): void { this.output.dispose(); this.status.dispose(); }
}
