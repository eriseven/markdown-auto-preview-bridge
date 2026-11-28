# 0.1.1：链接打开后的选区事件修复

> 后续用户已确认关闭定位保护后 Codex 链接可以预览。重复打开问题及 0.1.2 处理见 [fix-0.1.2.md](fix-0.1.2.md)。本版集成/安装/打包报告已归档到 `artifacts/0.1.1/`。

日期：2026-11-28。

## 现场证据与原因

用户实际点击 Codex 聊天链接后，本机 0.1.0 日志出现同一普通本地 Markdown URI 的 `NOT_TEXT_TAB`，随后出现 `selection-change / STALE_ATTEMPT`，没有 MPE 请求记录。源码逻辑表明选区事件可以无条件取消该 URI 的待执行预览。旧日志未记录选区事件 kind 或光标位置，因此不能仅据此断言 Codex 传入了哪种选区。

之前怀疑的非本地 URI、范围配置不能解释这次已经进入待执行任务的取消。修复针对已确定的取消路径。

## 修复

- 键盘/鼠标选区事件继续取消待执行任务。
- 程序设置光标时，仅对尚未发出请求的匹配待执行任务重新去抖，按最终快照重新检查全部资格。
- 已发出的操作继续失效，不重启、不释放未 settled 执行槽。
- 默认非起点/非空选区保护仍有效；如明确希望带行号链接也预览，可设置 `mdPreviewBridge.skipNonDefaultSelection=false`，但不保证预览滚动到对应行。
- 已编辑、已处理、启动时已有标签的会话保护仍有效。

## 验证

- `npm run check`：PASS。
- `npm run test:unit`：62/62 PASS，含程序光标重新去抖、定位选区开关、键鼠取消和已发出任务不得复活。
- `npm run build`：PASS。
- VS Code 1.148.0 / 1.82.0 + MPE 0.8.41：各17项集成 PASS。
- 新增真实宿主 API 测试：`vscode.open` 携带起点 selection；打开后延迟设置 selection（实际观察到 Command 事件），关闭定位保护后预览并清理源码。
- 证据：`artifacts/fix-0.1.1-integration.log`、`artifacts/fix-0.1.1-minimum.log`、`artifacts/integration-1.148.0.json`、`artifacts/integration-1.82.0.json`。JSON 含 bridgeVersion=0.1.1。
- 0.1.0 对应集成/安装/打包报告已留存于 `artifacts/0.1.0/`；旧版内容截图仅作为旧版证据。

## 包与安装

- `artifacts/markdown-auto-preview-bridge-0.1.1.vsix`，32,987 bytes。
- SHA-256：`a911f84014e3a588402d2647314be5a098bdb98c07e387b9c0fe58c52875f7d3`。
- 当前版隔离 VSIX 安装冒烟 PASS：A/B 自动转换、编辑豁免、dirty/diff、enabled=false、依赖设置不变。见 `artifacts/installed-1.148.0.json`。
- 已通过 `code --install-extension … --force` 更新本机日常 VS Code；扩展列表确认 `local-md-preview-bridge.markdown-auto-preview-bridge@0.1.1`。运行中的窗口尚需用户重载；未代为关闭标签、保存文档或重载窗口。

## 实际客户端复验

更新插件后先关闭此次测试的 clean Markdown 源码标签，再重载窗口，避免该标签被作为启动已有源码保护。从 Codex 点击链接，确认 MPE 内容与目标文件一致。若仍为源码，读取本次日志区分 `POSITIONED_SELECTION`、会话保护及其他原因。

目前已取得旧版实际点击的失败证据；0.1.1 真实 Codex 点击成功仍待用户重载后验证。

### 用户复验：定位保护

用户反馈 0.1.1 仍显示源码。重载后的最新日志显示 `selection-change / STALE_ATTEMPT` 后紧接 `skip / POSITIONED_SELECTION`，表明重新检查已生效，当前阻断为非起点或非空选区保护。
已在用户 VS Code 设置中将 `mdPreviewBridge.skipNonDefaultSelection` 设为 `false`（工作区设置没有覆盖）。此选项适用于所有入口，不保证预览定位到指定行。配置热更新后需重新打开链接触发检查；实际成功仍待确认。
