# Markdown Auto Preview Bridge

**打开 Markdown，直接阅读预览。**

配合 **Markdown Preview Enhanced（MPE）**，自动将打开的 Markdown 文件切换为预览。适合阅读项目文档，以及从 Codex 聊天中点击文档链接。

## 开始使用

1. 安装并启用 [Markdown Preview Enhanced](https://marketplace.visualstudio.com/items?itemName=shd101wyy.markdown-preview-enhanced)。
2. 在 VS Code 扩展面板点击 **… → 从 VSIX 安装**，选择本插件的 `.vsix` 文件，按提示重载窗口。
3. 打开一个受信任的本地项目文件夹，再打开 Markdown 文件。

**默认自动预览项目中的 `.md` 和 `.markdown` 文件**，跳过 `node_modules` 和 `.git` 文件夹。安装后即可使用，无需额外配置。

适用于 Windows 本地桌面版 VS Code 1.82 及以上版本。

## 阅读聊天中的文档链接

默认支持：

- 自动预览项目中的 Markdown 文档。
- 允许带行号或选区的聊天链接打开预览。
- 允许再次点击已预览过的文档链接。

资源管理器和聊天链接等入口都适用。链接需要在当前 VS Code 窗口中打开本地文件；预览页不保证滚动到链接指定行。

需要调整预览范围或行为时，在 VS Code 设置中搜索 `mdPreviewBridge`。

## 想编辑文档？

按 `Ctrl+Shift+P`，运行 **Markdown：编辑源码并在本会话豁免**，或点击 Markdown 标签右上角的铅笔按钮。

该文件会保持编辑状态，关闭后重新打开也不会自动切回预览。想继续阅读时，运行 **Markdown：立即用 MPE 预览**。

插件不会修改正文，也不会自动保存或丢弃你的修改。

## 常用操作

在命令面板中搜索以下命令：

| 想做什么 | 命令 |
| --- | --- |
| 预览当前文档 | Markdown：立即用 MPE 预览 |
| 暂时关闭自动预览 | Markdown：暂停本窗口自动预览 |
| 重新开启自动预览 | Markdown：恢复本窗口自动预览 |
| 查看未预览的原因 | Markdown：显示自动预览诊断 |

## 没有自动预览？

- 确认 MPE 已启用，项目已受信任，文件位于设置的预览范围内。
- 启动时已经打开的文档、正在编辑或含未保存修改的文档、文件对比页面，会保持源码显示。
- 当前文档可尝试 **Markdown：立即用 MPE 预览**；有未保存修改时，请先自行处理。
- 仍有问题时，运行 **Markdown：显示自动预览诊断**，提供诊断结果以便排查。

不再需要时，在扩展面板禁用或卸载本插件即可。
