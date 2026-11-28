# 交付验收报告

> 本文记录 0.1.0。后续 0.1.1 链接事件修复与回归见 [fix-0.1.1.md](fix-0.1.1.md)；0.1.0 的集成/安装/打包报告已归档到 `artifacts/0.1.0/`。

日期：2026-11-28。版本：0.1.0，本地预览版。

**实现、自动规则/调度、两版真实宿主标签链路、VSIX 打包已完成。尚未完成真实 Codex 入口验收，不能宣称全部发布门槛通过。** 原始设计与开发计划保留不改。

## 1. MPE editor ID 核实

- 本机复制制品：MPE **0.8.41**。
- extension ID：`shd101wyy.markdown-preview-enhanced`。
- `contributes.customEditors.viewType`：**`markdown-preview-enhanced`**；priority `option`；selector `*.{md,markdown,mdown,mkdn,mkd,rmd,qmd}`。
- manifest SHA-256：`D45F052357C5BE71D57EDC8A6964DD10DEE3A4B40C43AFE051A345A29110E09D`。
- native entry SHA-256：`A970998C6DAE11D0B12DFE28642738438832E2A3C835C9E39D7DD2A703DC00AE`。
- 实际 `activate`、`openWith`、同组精确 URI custom tab 均运行验证；未注册 MPE viewType，未改动用户安装目录。

证据：`artifacts/p0-1.82.0.json`、`artifacts/p0-1.148.0.json`。每版八项 P0 实验通过。三种 previewMode × 临时/固定标签 + 原生无关联/有关联打开；不能将 `vscode.open` 当作 Explorer/Quick Open 的真实鼠标入口。

## 2. VS Code API 与版本核实

| 环境 | 实际验证 |
| --- | --- |
| Windows x64 / VS Code 1.82.0 / host Node 18.15.0 | P0、完整集成、最终 VSIX 安装冒烟、A/B 内容截图通过 |
| Windows x64 / VS Code 1.148.0 / host Node 24.22.1 | P0、完整集成、缺依赖、受限模式、安装冒烟通过 |
| 开发工具 | Node 22.17.0 / npm 10.9.2；TypeScript 5.9.3、esbuild 0.28.2、test-electron 3.1.0、vsce 4.1.1 |

`engines.vscode=^1.82.0`；类型固定 1.82.0，bundle target Node18；稳定 `TabInputText/TextDiff/Custom`、文档 dirty、`tabGroups.close`、事件和 `openWith`。`vscode` external 已由构建脚本断言。

1.82.0 的一次 diff 实验出现 activeTextEditor / activeTab 不一致，按先序规则返回 NOT_TEXT_TAB，未发生预览/关闭；修正测试原因断言后完整回归通过。说明见 ADR-10。

远程、Web、其他 OS、ARM64、UNC 实机、中间 VS Code 版本未验收；不宣称覆盖。

## 3. 规则与调度自动测试

最终顺序执行，均退出 0：

| 命令 | 实际结果 / 证据 |
| --- | --- |
| `npm ci` | 锁文件可复现；`artifacts/ci.log` |
| `npm run check` | strict 类型与 ESLint 无错误；`artifacts/check.log` |
| `npm run test:unit` | **57 / 57 PASS，0 fail，0 skip**；`artifacts/unit.log` |
| `npm run build` | `dist/extension.js` 存在、vscode external；`artifacts/build.log`、`dist/meta.json` |
| `npm run test:integration` | **1.148.0：15 / 15 PASS**；`artifacts/integration-1.148.0.json` |
| `VSCODE_TEST_VERSION=1.82.0 npm run test:integration` | **1.82.0：15 / 15 PASS**；`artifacts/integration-1.82.0.json` |

可控时钟/Promise 覆盖 100 个重复事件、A→B→A、latest pending、owner attempt 重查、激活/打开超时后的 fulfill/reject、永久 pending、暂停/配置/编辑/选区/dispose、缺目标、错误 URI、dirty/diff、移动组、close false/异常、启动 baseline、容量熔断。超时不释放执行槽，没有并发第二次请求，也没有迟到清理。

真实额外环境：

- `node scripts/integration.mjs missing`：PASS；无 MPE 时源码保留、诊断可用、无内置预览替代。
- `node scripts/integration.mjs untrusted`：PASS；`isTrusted=false`，自动和显式委托均拒绝，attempted=0。
- 测试工具 3.1.0 默认强制附加 disable-workspace-trust；首次受限环境自检失败后，改用文档公开 CLI 启动该单项。没有将受信任环境冒充受限模式。

暖态每版 20 个独立文件的 **custom-tab** 采样：1.82.0 p95 **195ms**，1.148.0 p95 **202ms**。时钟从调用 showTextDocument 到观察到目标，包含源码打开时间，保守于单纯事件起点。两组均 ≤1s；未包含正确渲染就绪，未混入冷启动时间。原始数组在对应 JSON。

## 4. 真实 MPE 渲染验收

当前版 1.148.0 + MPE 0.8.41 + Multiple Previews，安装 VSIX 的隔离宿主：

| 文件 | 实际观察 |
| --- | --- |
| basic.md / A 蓝色海洋 | 冷态 1.8 秒截图仍空白；另一次冷启动六秒观察窗口后，中文、海洋 42 表格、JS、蓝方块、E=mc² 均正确 |
| second.md / B 橙色山峰 | 1.8 秒与六秒截图均显示不同的 B 标题、山峰 99、Python、橙圆、a²+b²=c² |

证据：`artifacts/render-1.148.0-*.png`，由测试宿主窗口 PrintWindow 后实际查看，未读取 MPE 内部 DOM。六秒是采样等待预算，不是准确完成时间；A 早期空白不被抹去。

最低版 1.82.0 的最终 VSIX 安装宿主也已截图核对：`artifacts/render-1.82.0-basic.md-6000ms.png`、`artifacts/render-1.82.0-second.md-6000ms.png`。A/B 的中文、不同表格/代码/形状/公式均正确显示。

随后在当前版最终 VSIX 隔离配置中补充了 **26 个实际内容截图**，并逐项查看五张汇总图：

- 三模式各 A/B 两文件（`mode-0/1/2-A/B`）：六项全部正确。
- Multiple Previews 下 `sample-00`—`sample-19` 二十个独立文件：每个正文标题都含该文件唯一编号，A/B 交替、表格/代码/图片/公式全部正确，没有沿用旧文档内容。
- 原始窗口图：`artifacts/visual/*.png`；五张汇总图 `sheet-0.png`—`sheet-4.png`；采集记录 `artifacts/visual-1.148.0.json`；实际内容审核 `artifacts/visual-review.json`。

结论：**两版 A/B 冒烟、当前版三模式及二十文件内容核对 PASS**。测试配置关闭了 MPE 自有自动预览；并非已覆盖所有依赖功能组合。标签观察、command fulfilled 和页面内容三类证据分别记录。

## 5. 真实 Codex 链接验收

**BLOCKED / NOT_RUN**。未取得用户所用 Codex 客户端表面及真实聊天中两链接点击的观察记录。

已实现按路径范围处理，并用公开 showTextDocument / openWith 测试普通宿主事件；这不等于 Codex 点击。所有来源同范围生效。重复源码打开遵守每 URI 每会话一次自动尝试的取舍。

补验步骤在 `docs/manual-test.md`。若客户端不打开 VS Code，属于宿主外路由，桥接无法修正。

## 6. 数据保护与编辑豁免

- 真实 dirty buffer 添加 sentinel，自动/显式请求都保留源码与 sentinel，确认 `isDirty=true`；之后只有测试代码模拟用户显式保存。
- 真实 file/file diff、另组 diff、同 URI 双分屏、固定/临时标签、已有 MPE、中文/空格/#/% 路径通过；只允许清理捕获 Tab。
- 编辑命令、关闭重开、明确立即预览、参数拒绝、范围外文件、空 include、非法额外根、正确额外根通过。
- A/B fixture 前后 SHA-256 一致（见集成 JSON）；MPE previewMode、脚本执行设置与 editorAssociations 前后未被桥接改写。
- 原子输入/close 竞态无法由公开 API 消除：发生确认框时不自动选择。快速用户输入/移动/迟到结果保护主要由注入测试验证，未伪装成真实人工竞态操作。
- 初次原生 Reopen With、MPE 自有返回源码的所有组合、真实 Git UI diff 及多窗口人工交互尚未完成全矩阵。

## 7. 打包与干净安装

VSIX：`artifacts/markdown-auto-preview-bridge-0.1.0.vsix`。

本次最终包：**32,648 bytes**；SHA-256：

```text
ab28c811323449ec15454f79177e421d98a28cd9f21aa07dd23a1ac3883601f4
```

自动生成记录：`artifacts/package-report.json`、`.vsix.sha256`、`artifacts/vsix-files.txt`。重新打包可能因 ZIP 时间戳更改 hash，以对应报告为准。

vsce ls 审核六个扩展 payload：package.json、README、CHANGELOG、LICENSE、THIRD_PARTY_NOTICES、dist/extension.js；VSIX 另含两项标准元数据。无测试配置/缓存、日志、凭据、MPE 制品或本机目录。运行只含 picomatch 4.0.7（MIT）。

最终 VSIX 已在 **1.82.0 和 1.148.0** 全新隔离配置通过 CLI 安装并从 `extensions/` 加载（不是从源码开发路径替代）。A/B 自动及定向清理、编辑、dirty、diff、enabled=false 回滚及设置前后对比均通过。报告：`artifacts/installed-1.82.0.json`、`artifacts/installed-1.148.0.json`。该 JSON 中 rendering 字段由自动脚本保守保留 NOT_RUN；后续实际截图查看的证据在本报告第 4 节单独记录。

随后仅在上述 1.148.0 的可丢弃配置中通过 CLI 卸载桥接，核对扩展列表：桥接已移除，MPE 0.8.41 仍在。证据 `artifacts/uninstall-report.json`、`artifacts/uninstall.log`。用户日常配置未卸载或安装任何扩展。

本地侧载 publisher：`local-md-preview-bridge`。未发布 Marketplace，未安装到用户日常配置。

## 8. 未验证事项与范围偏差

| 项目 | 状态 | 影响 / 后续条件 |
| --- | --- | --- |
| 真实 Codex 两文件点击、重复打开、行列链接 | BLOCKED | 用户目标入口尚未完成；需真实客户端配合验收 |
| MPE 自有自动预览开启后的冲突组合 | NOT_RUN | 关闭该功能时，当前版三模式六文件及另外20个独立文件内容均已截图核对通过 |
| Explorer / Quick Open 的真实 UI 点击 | NOT_RUN | 原生资源 API 对照已测，但不算鼠标/键盘入口证据 |
| 精确渲染耗时与冷启动分布 | NOT_RUN | 已发现冷态空白窗口；仅报告 bounded screenshot 与 custom-tab 延迟 |
| 用户手动竞态、MPE 自有自动行为全部组合 | NOT_RUN | 规则保护已注入验证，需按手工清单补齐 |
| 日常用户配置安装/卸载与实际客户端联动 | NOT_RUN | 两版隔离安装、enabled=false 回滚、隔离 CLI 卸载通过；用户配置由用户选择安装 |

G0-A 功能范围保持，无静默降级；交付可安装的本地预览版与证据，不将 NOT_RUN 当 PASS。

开发依赖审计：npm ci 报告 vsce→minimatch 的两项 moderate 链路提示（GHSA-g3hv-75wg-m249）。它们是打包工具依赖，未进入 VSIX；未盲目执行会降级工具主版本的 `npm audit fix --force`。运行时只有精确锁定的 picomatch。
`npm audit --omit=dev --json` 退出 0，运行依赖审计无漏洞项；证据 `artifacts/runtime-audit.json`。

### T 编号追踪摘要

| 编号 | 当前覆盖 |
| --- | --- |
| T01 | 两版自动标签/清理 + 两版 A/B 内容冒烟；当前版另20个独立文件真实内容全部通过 |
| T02 | 后台文档、范围外、空 include 真实集成；非 Markdown/未知 input 规则测试 |
| T03 | 同范围事件语义实现；真实 Explorer/Quick Open 点击 NOT_RUN |
| T04 | 100 事件及 self 回流单元通过 |
| T05 | 编辑、关开、保存/显式再次预览集成与单元通过 |
| T06 | 预览后源码再现的保守豁免测试；原生 UI reopen NOT_RUN |
| T07 | 真实 dirty sentinel + 注入去抖/激活中编辑通过 |
| T08 | file/file、另组 diff 真实通过；Git UI NOT_RUN |
| T09 | 七类 scheme 与 query 纯规则通过 |
| T10 | 同 URI 双分屏真实定向清理；其他 dirty 组合人工 NOT_RUN |
| T11 | A→B→A、移动、错误目标、关源注入通过；人工竞态 NOT_RUN |
| T12 | 真实缺依赖 + 激活/open 异常注入通过 |
| T13 | 两阶段超时、迟到 fulfill/reject、永久 pending、dispose 通过 |
| T14 | 暂停/配置 async 失效注入通过 |
| T15 | 路径边界、排除优先、多根、空 include、非法配置通过 |
| T16 | 中文空格/#/% URI 真实通过，目录大小写规则通过；长路径边界 NOT_RUN |
| T17 | 两版 P0 三模式临时/固定、已有 MPE 集成通过 |
| T18 | baseline 及新 session 纯测试通过；真实恢复窗口人工 NOT_RUN |
| T19 | 非起点真实集成通过；L1C1/锚点局限文档化 |
| T20 | 无根规则、额外根配置真实 adapter 通过；无工作区 UI NOT_RUN |
| T21 | 真实受限工作区禁止委托通过；人工授权后转换 NOT_RUN |
| T22 | 真实 Codex BLOCKED |
| T23 | 三模式主通道 P0 及当前版各A/B内容通过；MPE 自有自动预览开启的冲突组合 NOT_RUN |
