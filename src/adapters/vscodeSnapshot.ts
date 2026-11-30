import * as vscode from 'vscode';
import { MPE_VIEW, Snapshot, TabSnapshot } from '../domain/types';
import { resourceOf } from './configuration';
import { isSupportedHost } from '../services/hostPolicy';

export class VscodeSnapshot {
  private serial = 0;
  private readonly ids = new WeakMap<object, number>();
  private id(value: object): number {
    let id = this.ids.get(value);
    if (id === undefined) { id = ++this.serial; this.ids.set(value, id); }
    return id;
  }
  tab(tab: vscode.Tab): TabSnapshot {
    const input = tab.input;
    return { id: this.id(tab), group: this.id(tab.group), column: tab.group.viewColumn,
      kind: input instanceof vscode.TabInputText ? 'text' :
        input instanceof vscode.TabInputCustom && input.viewType === MPE_VIEW ? 'mpe' :
          input instanceof vscode.TabInputTextDiff ? 'diff' : 'other',
      resource: input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom ? resourceOf(input.uri) : undefined,
      dirty: tab.isDirty, preview: tab.isPreview };
  }
  find(source: TabSnapshot): vscode.Tab | undefined {
    const group = vscode.window.tabGroups.all.find(g => this.id(g) === source.group);
    if (!group || group.viewColumn !== source.column) return undefined;
    return group.tabs.find(t => this.id(t) === source.id);
  }
  read(): Snapshot {
    const groups = vscode.window.tabGroups.all;
    const active = vscode.window.tabGroups.activeTabGroup.activeTab;
    const editor = vscode.window.activeTextEditor;
    const diffKeys = new Set<string>();
    for (const group of groups) for (const tab of group.tabs) {
      if (tab.input instanceof vscode.TabInputTextDiff) {
        diffKeys.add(resourceOf(tab.input.original).key); diffKeys.add(resourceOf(tab.input.modified).key);
      }
    }
    return {
      trusted: vscode.workspace.isTrusted,
      supportedHost: isSupportedHost(process.platform, vscode.env.uiKind === vscode.UIKind.Desktop, vscode.env.remoteName),
      active: active ? this.tab(active) : undefined,
      editorKey: editor ? resourceOf(editor.document.uri).key : undefined,
      editorColumn: editor?.viewColumn,
      positioned: !!editor && (editor.selections.length !== 1 || editor.selections.some(s => !s.isEmpty || s.active.line !== 0 || s.active.character !== 0)),
      tabs: groups.flatMap(g => g.tabs.map(t => this.tab(t))), groups: groups.map(g => this.id(g)),
      documents: new Map(vscode.workspace.textDocuments.map(d => [resourceOf(d.uri).key, { dirty: d.isDirty, version: d.version }])),
      diffKeys
    };
  }
}
