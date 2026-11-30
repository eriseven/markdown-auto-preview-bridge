# macOS 预览被平台检查拦截

## 原因

市场安装版 `eriseven.markdown-auto-preview-bridge-0.1.5/dist/extension.js` 和源码均使用
`process.platform === 'win32'` 判断宿主。macOS 因此返回 `UNSUPPORTED_HOST`，自动和显式预览均被拦截。
`additionalRoots` 也仅接受 Windows 盘符或 UNC 目录，拒绝 macOS 的 POSIX 文件 URI。

## 修复

- 允许 Windows/macOS 本地桌面宿主，继续拒绝远程窗口、网页及其他操作系统。
- 按宿主平台校验额外目录；保留 scheme、query、fragment、目录穿越和非法转义保护。
- 更新中英文说明和简繁中文诊断文本；补充平台及 POSIX 路径测试。
- 测试脚本使用跨平台用户目录，兼容 macOS 的 `Code` / `Electron` 可执行文件名，并缩短测试用户目录以避免 Unix socket 路径过长。

## 2026-11-30 本机验证

- macOS，Node v26.0.0，VS Code 1.148.0，MPE 0.8.41。
- `npm run check`：PASS。
- `npm run test:unit`：79/79 PASS。
- `npm run build`、`npm run package`：PASS，VSIX 文件清单检查通过。
- `npm run test:integration`：NOT_COMPLETED。修正可执行文件名和 socket 路径后，隔离 VS Code 及扩展宿主成功启动。停止测试后返回的完整日志显示首项“manifest/runtime defaults and fixed command registration”已通过（含本地宿主支持断言），但完整套件没有完成或产出报告，进程退出码为 1。不能据此宣称真实 MPE 渲染或集成验收通过。

## 本地试用

最初本地修复包暂用 0.1.5；正式发布修复版本为 0.1.6，产物为 `artifacts/markdown-auto-preview-bridge-0.1.6.vsix`。市场发布状态见 `docs/release-0.1.6.md`。
在 VS Code 中执行“扩展 → … → 从 VSIX 安装”，选择该文件，按提示重载。
保持 MPE 启用，在可信本地工作区新打开一个未编辑的 Markdown 文件。
启动时已经恢复的源码标签受到保护，需要执行“Markdown：立即用 MPE 预览”。
