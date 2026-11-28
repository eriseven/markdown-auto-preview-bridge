import * as vscode from 'vscode';
import { Config, LogEvent, MPE_EXTENSION, MPE_VIEW, Reason } from './domain/types';
import { Scheduler } from './services/scheduler';
import { UriPolicy, isMarkdown } from './services/uriPolicy';
import { MpeAdapter } from './adapters/mpe';

const descriptions: Partial<Record<Reason, string>> = {
  BUSY: '已有操作尚未结束。已发出的操作无法取消，请等待；长期无响应可重载窗口。',
  TIMEOUT_UNCERTAIN: 'MPE 操作超时，自动预览已暂停。操作仍可能迟到完成；恢复不能取消它。',
  MPE_MISSING: `当前宿主找不到已启用的 MPE。请在扩展面板搜索 ${MPE_EXTENSION}，手动安装或启用。`,
  MPE_ACTIVATE_FAILED: 'MPE 激活失败，源码已保留。请检查 MPE 日志。',
  MPE_VIEWTYPE_MISMATCH: '当前 MPE 未声明预期的自定义编辑器，请检查版本。',
  TARGET_NOT_OBSERVED: '未观测到同组同文件的 MPE 标签，源码已保留。',
  OPEN_FAILED: '打开失败，源码及编辑保护已保留。',
  DIRTY: '文件含未保存编辑，已保留源码。',
  DIFF_RESOURCE: '文件正在比较视图中使用，已保留源码。',
  UNTRUSTED: '当前工作区未受信任，桥接不会委托 MPE。',
  NOT_TEXT_TAB: '无法可靠确定源文件。请选择 Markdown 源码或 MPE 自定义编辑器标签。',
  UNSUPPORTED_SCHEME: '仅支持无 query 的本地 Markdown 文件 URI。',
  UNSUPPORTED_HOST: '首版仅支持 Windows 本地桌面 VS Code。',
  STATE_CAPACITY: '本会话保护记录已达容量上限，自动预览暂停；请重载窗口。',
  INVALID_ARGUMENT: '命令仅处理当前明确的 Markdown 标签，请先选中目标标签。'
};
export function describe(reason: string): string { return descriptions[reason as Reason] ?? reason; }

export class Diagnostics implements vscode.Disposable {
  private readonly output = vscode.window.createOutputChannel('Markdown Auto Preview Bridge');
  private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  private readonly notified = new Set<string>();
  private readonly recent: LogEvent[] = [];
  private lastError?: Reason;
  private scheduler?: Scheduler;
  constructor(private readonly adapter: MpeAdapter, private readonly settings: () => { config: Config; policy: UriPolicy }) {
    this.status.name = 'Markdown 自动预览';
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
        void vscode.window.showWarningMessage(`Markdown 自动预览：${describe(event.reason)}`).then(undefined, () => undefined);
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
    const text = scheduler?.session.paused || !this.settings().config.enabled ? '已暂停' :
      scheduler?.session.get(resource.key).manualExempt ? '编辑豁免' : dependency.reason ? 'MPE 不可用' : '自动预览';
    this.status.text = `$(book) ${text}`;
    this.status.tooltip = 'Markdown Auto Preview Bridge\n点击查看诊断。命令面板输入“Markdown”可编辑源码、立即预览、暂停或恢复。';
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
      note: 'custom tab 观测不代表页面渲染完成；同范围所有来源生效。',
      recent: this.recent.map(e => this.redact(e, debug)) };
  }
  show(): object {
    const summary = this.summary(); this.output.appendLine(JSON.stringify(summary, null, 2)); this.output.show(true);
    return summary;
  }
  dispose(): void { this.output.dispose(); this.status.dispose(); }
}
