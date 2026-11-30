# Changelog

## 0.1.6 — 2026-11-30

- Support local desktop VS Code on macOS, including POSIX file URIs in `additionalRoots`.
- Fix the Windows-only host guard that blocked both automatic and explicit previews on macOS.
- 支持 macOS 本地桌面版 VS Code，以及额外预览目录中的 POSIX 文件 URI。
- 修复仅允许 Windows 的平台检查导致 macOS 自动及手动预览均被拦截的问题。

## 0.1.5 — 2026-11-28

- Prepare the first Marketplace release under publisher `eriseven`, with an original icon and repository/support links.
- Update installation instructions and tests for the new extension ID.
- 准备以 eriseven 发布首个市场版本，添加原创图标、源码与反馈入口。
- 更新安装说明及新扩展 ID 的测试；本地测试版用户需禁用或卸载旧版。

## 0.1.4 — 2026-11-28

- Bilingual English/Chinese README with language navigation.
- Commands, settings, status bar and messages follow the VS Code display language: English, Simplified Chinese and Traditional Chinese; English fallback.
- 介绍页改为中英双语，顶部提供语言跳转。
- 命令、设置、状态栏及提示支持简体/繁体中文，其他显示语言默认英文。

## 0.1.3 — 2026-11-28

- 新安装默认预览项目内所有 Markdown，支持带位置的链接和重复打开，无需额外配置。
- 日志默认保持 info，不启用 debug。
- 精简扩展说明页，聚焦安装和日常使用。

## 0.1.2 — 2026-11-28

- 新增可选 `previewOnReopen`，允许成功转换后新开的 clean 源码标签再次自动预览，解决聊天中重复打开 Markdown 被推断为编辑的问题。
- 默认仍保守保护重新打开的源码；启用后保留明确编辑/实际修改、启动标签、失败/超时和原有分屏源码保护。

## 0.1.1 — 2026-11-28

- 修复链接打开文件后程序设置光标导致待执行自动预览被永久取消的问题：未发出请求时重新去抖并检查资格。
- 保留非起点选区配置、键鼠操作取消以及已发出任务的失效保护。
- 根据真实 Codex 点击日志修复；更新后的真实客户端点击需重载后复验。

## 0.1.0 — 2026-11-28

- Windows 本地 Markdown 按范围自动委托 MPE 自定义编辑器。
- 150ms 去抖、每 URI 每会话一次自动尝试、单执行槽和超时熔断。
- dirty、diff、定位选区、启动 baseline 与编辑豁免保护。
- 受保护的捕获源码 Tab 定向清理；不确定时保留源码。
- 六个中文命令、Markdown 状态栏、脱敏诊断。
- 锁定依赖、单元与真实 Extension Host 测试、可复现的本地 VSIX 打包。
- 本地预览版：真实 Codex 点击与完整渲染验收仍待完成。
