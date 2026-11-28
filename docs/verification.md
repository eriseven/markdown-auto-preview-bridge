# 验证基线（2026-11-28）

## 环境与静态证据

- Windows NT 10.0.26300.0 x64；开发 Node 22.17.0、npm 10.9.2。
- 本机 VS Code 1.148.0，commit `661626d0e72f97806550790a98fb87116c9db825`。
- MPE 0.8.41，extension ID `shd101wyy.markdown-preview-enhanced`，viewType `markdown-preview-enhanced`，priority `option`，engine `^1.82.0`。
- manifest SHA-256：`D45F052357C5BE71D57EDC8A6964DD10DEE3A4B40C43AFE051A345A29110E09D`。
- out/native/extension.js SHA-256：`A970998C6DAE11D0B12DFE28642738438832E2A3C835C9E39D7DD2A703DC00AE`。
- 真实 Codex 所在表面、用户有效 previewMode：NOT_RUN（不读取私有客户端信息）。

## P0 当前宿主实验

`npm run test:p0` 退出 0；原始证据 `artifacts/p0-1.148.0.json`，包含真实 tabs/editor/groups 事件。
隔离 user-data、extensions、home、工作区副本；MPE 从已核实制品复制，用户安装目录只读。

三个 previewMode × 临时/固定标签均观测到同组同 URI `TabInputCustom`。
临时源码标签被宿主替换，固定源码保留并通过 captured Tab 定向 close 返回 true；目标仍存活。
仅证明目标标签与清理 API，不证明页面内容已正确渲染。

原生 `vscode.open` 已测试无关联/主动关联两个条件；Explorer/Quick Open 的真实 UI 点击、Codex 点击仍 NOT_RUN。
测试过程中只修改隔离配置并在 finally 恢复。可选简化方案：主动 editorAssociations 可覆盖普通资源打开，但显式 default 路径仍会显示源码。

## 官方依据与版本

- [公开 API](https://code.visualstudio.com/api/references/vscode-api)；另核对 VS Code 1.82.0 标签的 `src/vscode-dts/vscode.d.ts`：TabInputText/Custom/TextDiff、tabGroups.close、dirty、激活事件均在稳定接口。
- [openWith](https://code.visualstudio.com/api/references/commands)：无渲染就绪结果，无取消句柄。
- [隔离 Extension Host](https://code.visualstudio.com/api/working-with-extensions/testing-extension)：使用固定 @vscode/test-electron，自定义 runner。
- [VSIX](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)：仅本地 package。
- [picomatch](https://github.com/micromatch/picomatch#readme)：编译相对路径 glob，dot/strictBrackets，精确锁版本。
- 工具版本于 npm registry 实查并锁定。TypeScript 5.9.3 与 typescript-eslint 的 `<6.1` 支持范围对齐；构建目标 Node 18，开发 Node 与宿主 Node 分开记录。

最低 VS Code 1.82.0 / Node 18.15.0 的 P0 八项实验已通过（`artifacts/p0-1.82.0.json`）。该版本临时与固定源码都保留后由 captured Tab 定向关闭；1.148.0 临时标签通常由宿主替换。

## 实际渲染观测（截图独立于标签结果）

在安装 VSIX 的隔离 1.148.0 中，以 Multiple Previews、MPE 自有自动预览关闭的条件截图：

- `artifacts/render-1.148.0-basic.md.png`：目标出现后等待 1.8 秒，A 区域仍空白，不能判渲染通过。
- `artifacts/render-1.148.0-second.md.png`：B 的标题、中文、表格山峰 99、Python、橙色圆形、公式均可见。
- 第二次独立冷启动的 `artifacts/render-1.148.0-basic.md-6000ms.png`：A 的标题、中文、海洋 42、JS、蓝色方块、公式均可见。
- `artifacts/render-1.148.0-second.md-6000ms.png`：B 内容正确且与 A 区分。

截图使用测试宿主 PID 的父进程链定位该 Code 窗口并 PrintWindow；未读 MPE webview 私有 DOM。实际截图还包含 PowerShell 启动开销，因此 1.8/6 秒是采样等待预算，不是准确渲染就绪时间。

此轮结果是两个 fixture 的真实内容冒烟通过；后续补验见下文。完整规则、竞态、性能、真实 Codex、最终安装证据见 `docs/acceptance.md`。

最低版最终 VSIX 安装的 A/B 六秒窗口截图也已实际查看并确认内容正确：`artifacts/render-1.82.0-*-6000ms.png`。

## 后续三模式与20独立文件内容核对

`node scripts/integration.mjs visual` 在最终 VSIX 的隔离当前宿主捕获26张原始窗口图。
实际查看 `artifacts/visual/sheet-0.png`—`sheet-4.png`：三模式各A/B + Multiple Previews另20文件全部显示正确的唯一正文编号、交替A/B内容、中文、表格、代码、本地图片及公式。
审核结果见 `artifacts/visual-review.json`，采集过程见 `artifacts/visual-1.148.0.json`；后者只标CAPTURED，不自动宣称内容正确。
没有更改桥接运行参数；只对测试用MPE设置切换previewMode。MPE自有自动预览保持关闭，其开启后的冲突组合需另验收。
