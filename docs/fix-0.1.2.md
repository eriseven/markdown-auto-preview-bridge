# 0.1.2：重复链接打开策略

日期：2026-11-28。

## 现场原因

用户确认 0.1.1 配合 `skipNonDefaultSelection=false` 可以预览 Codex Markdown 链接。随后反馈点击 JSON、关闭源码编辑器后，再点 Markdown 不再预览。

本机日志观察到两个 Markdown 文件成功 `converted`，JSON 被正常判为 `UNSUPPORTED_EXTENSION`；随后同一已预览 Markdown 以源码重新出现，被判为 `MANUAL_EXEMPT`。没有全局暂停或 JSON 委托请求。原因是既有“预览后再现源码意味着编辑意图”的会话策略。

## 行为调整

新增 `mdPreviewBridge.previewOnReopen`，默认 false。开启后，成功转换且安全清理源码的文件，如果再次出现新的 clean 源码标签，可重新通过全部资格检查后自动预览。

- 仅在无执行中操作时重置成功文件的尝试标记；失败、超时、清理未完成不会自动重试。
- 保留明确编辑命令、实际修改、dirty、diff、启动 baseline 保护。
- 记录成功转换时已经存在的同 URI 源码 Tab ID，避免重新转换原有分屏或残留源码。
- 单槽、去抖及定向关闭不变。
- 所有入口同样生效，不能识别 Codex 或原生 Reopen With 来源。开启后可靠编辑入口是“Markdown：编辑源码并在本会话豁免”。

## 验证

- check、build：PASS。
- 单元测试：71/71 PASS（含连续三次新源码标签、原有分屏、失败清理、编辑/修改/启动/失败/dirty/diff 保护）。
- VS Code 1.148.0 和 1.82.0 / MPE 0.8.41：各18项集成 PASS。
- 新增真实宿主 API 场景：MD 成功预览 → JSON 打开/关闭 → 相同 MD 带位置链接再打开两次 → 新 MD → 明确编辑并关闭重开仍保留源码。
- 日志：`artifacts/fix-0.1.2-*.log`；集成报告：`artifacts/integration-<version>.json`，bridgeVersion=0.1.2。
- 0.1.1 对应报告备份于 `artifacts/0.1.1/`。

此回归通过公开宿主 API 模拟事件顺序；更新后的真实 Codex 重复点击仍需用户确认。

## 打包及本机更新

- 最终包 `artifacts/markdown-auto-preview-bridge-0.1.2.vsix`，33,760 bytes；SHA-256 `c4dda0abfda42d31cd362b758e54616d9bb9093f5c6bb3c19b1927ada70ae153`。
- 当前版隔离 VSIX 安装冒烟 PASS，报告 `artifacts/installed-1.148.0.json`。
- 本机 CLI 安装成功，扩展列表确认 0.1.2；用户设置新增 `previewOnReopen=true`，保留 `skipNonDefaultSelection=false`。
- 用户需关闭测试文件的 clean 源码标签后重载窗口，清除旧的会话豁免；运行中窗口未代为重载。
