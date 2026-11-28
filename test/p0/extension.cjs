const vscode = require('vscode');
exports.activate = (context) => {
  for (const [name, view] of [['open', 'markdown-preview-enhanced'], ['source', 'default']]) {
    context.subscriptions.push(vscode.commands.registerCommand(`mdPreviewProbe.${name}`, async () => {
      const group = vscode.window.tabGroups.activeTabGroup;
      const tab = group.activeTab;
      const input = tab?.input;
      if (!(input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom) ||
          input.uri.scheme !== 'file' || tab.isDirty) return;
      await vscode.commands.executeCommand('vscode.openWith', input.uri, view,
        { viewColumn: group.viewColumn, preserveFocus: false, preview: view === 'default' ? false : tab.isPreview });
    }));
  }
};
