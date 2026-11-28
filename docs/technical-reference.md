# Markdown Auto Preview Bridge：配置与开发参考

本文保留详细配置、实现限制及开发复现信息。面向插件用户的简明说明见项目根目录 `README.md`。

按文件范围，把当前 Markdown 源码阅读焦点交给 **Markdown Preview Enhanced（MPE）**。提供可靠的编辑豁免、暂停和诊断。

**当前交付：0.1.5，发布者 eriseven。** 默认覆盖项目内全部 Markdown，允许定位链接和重复打开。介绍页中英双语；界面支持英文、简体及繁体中文。历史修复与验证见同目录 `fix-0.1.1.md`、`fix-0.1.2.md`、`release-0.1.3.md`、`release-0.1.4.md`；本版记录见 `release-0.1.5.md`。

## 安装与使用

1. 在 VS Code 扩展面板安装并启用 **Markdown Preview Enhanced**（`shd101wyy.markdown-preview-enhanced`）。桥接不强制安装依赖。
2. 从市场安装 `eriseven.markdown-auto-preview-bridge`，或通过 `… → 从 VSIX 安装` 选择 `artifacts/markdown-auto-preview-bridge-0.1.5.vsix`。旧本地测试版需先禁用或卸载，避免同时运行。
3. 打开可信本地工作区；在扩展激活后打开根目录下 `outputs/a.md`，合格源码会自动打开 MPE。
4. 要编辑：命令面板运行 **Markdown：编辑源码并在本会话豁免**，或点 Markdown 标签右上角的铅笔按钮。

默认匹配工作区内 `**/*.md` 和 `**/*.markdown`。已有/恢复的源码标签不会在启动时被转换，可用“立即用 MPE 预览”。无工作区时，需要配置额外根。

> 同范围的 Explorer、Quick Open、Codex 和其他入口都生效。插件无法识别“是否由 Codex 打开”。如果客户端没有把文件交给 VS Code，桥接不会介入。

## 配置范围

所有配置为窗口范围。设置中搜索 `mdPreviewBridge`。

```json
{
  "mdPreviewBridge.enabled": true,
  "mdPreviewBridge.include": ["**/*.md", "**/*.markdown"],
  "mdPreviewBridge.exclude": ["**/node_modules/**", "**/.git/**"],
  "mdPreviewBridge.additionalRoots": [],
  "mdPreviewBridge.skipNonDefaultSelection": false,
  "mdPreviewBridge.previewOnReopen": true,
  "mdPreviewBridge.logLevel": "info"
}
```

额外根必须是**绝对本地目录 URI**，建议写入用户设置。例如文件在 `C:/Documents/Codex/2026/chat/outputs/a.md`：

```json
{
  "mdPreviewBridge.additionalRoots": ["file:///C:/Documents/Codex"],
  "mdPreviewBridge.include": ["**/outputs/**/*.md", "**/outputs/**/*.markdown"]
}
```

- 取最长包含根，在其相对路径上匹配 glob；`exclude` 优先，空 `include` 禁用自动匹配。
- glob 与目录/文件名大小写敏感；Windows 盘符按 URI 规则规范化，后缀资格检查忽略大小写。需要大写后缀可使用 `outputs/**/*.{md,MD,markdown,MARKDOWN}`。
- URI 中真实 `#`、`%` 应写作 `%23`、`%25`；额外根不接受 query/fragment 或相对路径。非法配置使自动范围不匹配，并在诊断中显示原因。
- 目录规则是偏好，不是来源识别或 symlink 安全隔离；不解析真实路径，不把全路径转小写。
- 配置变更和恢复命令不立即转换当前标签，等待下一次活动变化，或手动“立即预览”。

## 命令

聊天链接重复阅读所需的 `previewOnReopen=true` 和 `skipNonDefaultSelection=false` 已是默认值。两个选项对所有入口生效；编辑请使用下方“编辑源码”命令。已有编辑豁免不会因配置更新而清除，已有用户/工作区设置也不会被默认值覆盖。

命令面板输入 `Markdown` 即可找到；默认不绑定快捷键。

| 命令 | ID（前缀 `mdPreviewBridge.`） | 行为 |
| --- | --- | --- |
| 立即用 MPE 预览 | `previewNow` | 一次明确请求；绕过路径、启动 baseline、已尝试状态，安全检查通过后解除编辑豁免 |
| 编辑源码并在本会话豁免 | `editSource` | 先记录编辑意图再打开源码；失败也保留豁免 |
| 暂停本窗口自动预览 | `pause` | 取消尚未发出的工作 |
| 恢复本窗口自动预览 | `resume` | 不清除保护，不立即转换当前标签 |
| 清除当前文件保护记录 | `clearCurrentExemption` | 清除豁免、baseline、尝试和失败记录；不立即预览 |
| 显示自动预览诊断 | `showDiagnostics` | 显示版本、有效范围、MPE 设置摘要、暂停原因和最近结果 |

状态栏在 Markdown 活动时显示“自动预览 / 已暂停 / 编辑豁免 / MPE 不可用”，点击打开输出诊断。`logLevel` 支持 `off/info/debug`，只有 debug 输出完整 URI；不记录正文。插件自身无遥测或网络请求。

## 编辑与数据保护

- 默认仅成功转换并清理源码的文件可在新源码标签上再次预览；原有分屏源码、明确编辑、实际修改、启动保护和失败不会被自动清除。关闭 `previewOnReopen` 后每 URI 每窗口会话最多一次自动尝试。也可运行“立即预览”。
- 编辑豁免跨分屏、保存、关闭重开持续有效，重载窗口清空。dirty 后保存也不会自动夺回预览。
- 不处理 dirty、已知 diff 涉及的 URI、未知标签、非 `file:` 或带 query 的 URI；不可信工作区禁止自动和显式 MPE 委托。
- 打开 MPE 后，仅在同组同 URI 目标已观测且当前活动、捕获源码 clean、意图和配置均未变化时定向关闭源码；其他分屏不关闭。宿主已替换源码时不重复 close。
- 没有正确目标、失败或不确定事件时保留源码。扩展不修改正文，不自动保存或丢弃修改。
- 单窗口最多一个未完成操作。5 秒超时会暂停，**不会释放仍在运行的 Promise**。恢复不能取消它；长期未结束时可手动操作或重载窗口。
- 10,000 个 URI 的保护容量用尽后暂停到重载，不淘汰旧保护。

## 兼容与已知限制

- `engines.vscode` 为 `^1.82.0`，实际自动回归版本为 1.82.0 和 1.148.0；中间版本、ARM64、UNC 实机、其他系统、远程和浏览器版未验收。首版运行时拒绝远程宿主。
- MPE 不是本插件的渲染器实现；升级 MPE 后应重新验收。三个 previewMode 在两版 VS Code 的 P0 主通道实验通过；不承诺与其所有自动功能无冲突。
- 桥接不更改 editor associations、MPE previewMode 或脚本执行选项。建议只使用一个自动预览控制方；桥接豁免不能约束 MPE 自身行为。
- 若只需要普通 Markdown 默认打开，可手动配置原生 editor association 指向 `markdown-preview-enhanced`；显式打开文本的入口可能绕过关联。
- 源码可能短暂闪现；已发出的操作可能迟到抢焦点，桥接不能原子撤销，也不会主动切回制造更多切换。
- 实测冷启动曾在目标标签出现 1.8 秒后的截图仍为空白；另一轮 6 秒观察窗口内 A/B 均正确渲染。标签打开速度不等于 MPE 内容渲染速度。
- 首次原生 Reopen With 的意图无法可靠识别；可靠编辑请使用桥接的编辑命令或先暂停。普通 MPE webview 不一定提供 URI，无法证明目标时命令会拒绝，不猜最近文件。
- 默认允许带非起点/非空选区的链接预览；可通过 `skipNonDefaultSelection=true` 保留定位源码。L1C1 或不可观察的标题锚点无法区分，不承诺预览精准定位。
- VS Code 1.82 的 diff 有时令 activeTextEditor 与活动标签不一致，按 `NOT_TEXT_TAB` 保守跳过。重新选中源码标签后可手动预览。
- 最终检查与关闭之间没有公开原子锁；极小竞态可能出现保存确认。本插件不会代替用户点击保存或丢弃。

## 开发与复现

Windows、Node **22.17+** / npm 10+。构建目标 Node 18，VS Code 运行时由宿主提供。工具及运行依赖均精确锁定。

```powershell
npm ci
npm run check
npm run test:unit
npm run build
npm run test:integration
npm run package
```

- `check`：TypeScript strict + ESLint；`test:unit`：注入时钟/Promise 的规则与调度测试。
- `build`：esbuild 打包到 `dist/extension.js`，`vscode` external。
- `test:integration`：真实 VS Code 与真实 MPE；创建 `.test-runtime/` 隔离 user-data/extensions/home/workspace。测试代码会在工作区**副本**中模拟编辑及显式保存。
- `test:p0`：最小主通道实验；`package`：审核 `vsce ls`、构建 VSIX、输出 SHA-256。

集成默认读取本机 VS Code 1.148.0 安装及 `~/.vscode/extensions/shd101wyy.markdown-preview-enhanced-0.8.41`。其他机器先设置：

```powershell
$env:MPE_EXTENSION_PATH = 'C:\path\to\shd101wyy.markdown-preview-enhanced-0.8.41'
$env:VSCODE_EXECUTABLE_PATH = 'C:\path\to\Code.exe'
$env:VSCODE_TEST_VERSION = '1.148.0'
npm run test:integration
# 测试最低版：清除自定义 executable，使 runner 下载固定版本
Remove-Item Env:VSCODE_EXECUTABLE_PATH -ErrorAction SilentlyContinue
$env:VSCODE_TEST_VERSION = '1.82.0'
npm run test:integration
```

其他隔离测试：`node scripts/integration.mjs missing`、`node scripts/integration.mjs untrusted`、打包后的 `node scripts/integration.mjs installed`。
`BRIDGE_CAPTURE=1` 可在安装冒烟时截取测试宿主窗口，需人工查看截图确认渲染；不读取外部 webview 私有内容。

证据与阶段记录在 `docs/acceptance.md`、`docs/verification.md`、`docs/agent-progress.md` 和 `artifacts/`。0.1.0—0.1.4 使用本地 publisher `local-md-preview-bridge`；0.1.5 起使用市场 publisher `eriseven`，发布状态见对应版本记录。

## 卸载 / 回滚

先暂停或禁用桥接，再按需卸载；`enabled=false` 也可关闭自动功能。桥接没有改写 MPE/关联设置，无需恢复这些配置。你主动修改的设置需自行恢复。正常处理未保存内容后再关闭窗口或预览。
