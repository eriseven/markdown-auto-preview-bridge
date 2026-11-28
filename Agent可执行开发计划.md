# Agent 可执行开发计划

版本：1.0  
日期：2026-11-28（Asia/Shanghai）  
目标项目：Markdown Auto Preview Bridge（暂定）  
设计基线：[VS Code 自定义扩展开发设计文档](./VSCode自定义扩展开发设计文档.md)

## 1. 给执行 Agent 的任务契约

开发一个 VS Code 桌面扩展：本地 Markdown 源码变为活动标签后，按用户配置的文件范围，安全地打开 MPE 自定义编辑器。源码清理仅在目标预览已观测、源标签 clean、身份和用户意图仍有效时执行。用户可以可靠进入编辑模式、暂停自动行为，并查看跳过原因。

使用公开稳定 API。已核实的 MPE 扩展 ID 是 `shd101wyy.markdown-preview-enhanced`，custom editor ID 是 **`markdown-preview-enhanced`**。不要凭名称推断其他 ID，不要假定能判断打开动作是否来自 Codex。

本计划是执行说明，不表示开发或测试已经完成。初始状态：设计完成；本机 MPE 0.8.41 的 manifest 和打包代码已静态检查；Extension Host、真实 MPE 渲染、真实 Codex 点击均未运行。执行 Agent 必须从 P0 验证开始，不得把文档中的预期结果转抄成测试结果。

### 1.1 必须遵守的硬规则

- 不修改 Markdown 内容，不自动保存或丢弃编辑，不在自动路径关闭 dirty 源码。
- 不用 closeActiveEditor / closeAllEditors 等依赖当前焦点的命令清理源码。
- 不注册 MPE 已占用的 custom editor ID，不修改 MPE 安装文件。
- 不解析 Codex 私有日志、DOM、IPC 或进程，不能用时间接近或目录名宣称识别来源。
- 不将 openWith fulfilled、custom tab 存在和“页面正确渲染”混为一项证据。
- 不因 timeout 就解锁尚未结束的命令并再次发起转换。
- 不使用内置 Markdown 预览悄悄替代 MPE。
- 不自动改写 editor associations、MPE previewMode 或脚本执行选项。
- 不把真实用户环境用作破坏性实验环境；开发与集成测试使用隔离配置。

### 1.2 执行方式

按阶段顺序推进，有依赖的任务不得跳过验证。工作开始先读取目标仓库的 AGENTS.md 与现有结构，复用合适 checkout；本计划不要求创建新 worktree，也不授权改动其他项目。新增第三方依赖时查询当时有效的官方文档并锁版本。

开发过程中保持简短进度：已证实的行为、当前不确定性、下一项能消除不确定性的实验。除用户授权外，不发布 Marketplace、不发送消息给他人、不改变系统默认打开方式。

## 2. 交付物、目录与执行接口

未来实现仓库建议结构：

```text
package.json
package-lock.json
tsconfig.json
src/
  extension.ts
  commands.ts
  diagnostics.ts
  domain/{types,eligibility,reducer}.ts
  services/{uriPolicy,scheduler,sessionState}.ts
  adapters/{vscodeSnapshot,mpe}.ts
test/
  unit/
  integration/
  fixtures/{basic.md,second.md,positioned.md,assets/}
docs/
  verification.md
  decisions.md
  acceptance.md
  scope.md
  manual-test.md
  agent-progress.md
scripts/
dist/
artifacts/
README.md
CHANGELOG.md
LICENSE
.vscodeignore
```

纯领域类型尽量不导入 VS Code runtime；用可序列化快照和注入适配器，让规则/时钟/Promise 可测试。涉及真实 Tab 引用的部分留在 adapter/scheduler 边界。

完成仓库骨架后必须提供以下脚本，并在 README 解释环境要求：

| 脚本 | 作用 | 通过证据 |
| --- | --- | --- |
| `npm ci` | 使用锁文件复现依赖 | 退出码、Node/npm 版本 |
| `npm run check` | 类型检查与 lint | 无错误 |
| `npm run test:unit` | 规则和状态调度测试 | 用例摘要、失败数 |
| `npm run build` | 构建扩展入口 | main 产物存在，vscode external |
| `npm run test:integration` | 隔离 VS Code Extension Host | VS Code 版本、测试结果 |
| `npm run package` | 本地生成 VSIX | 文件名、大小、SHA-256 |

脚本未创建前，不执行或声称通过这些命令。执行环境缺网络或图形界面时，先完成不依赖它们的任务；相应真实验证记为 BLOCKED/NOT_RUN，不用单元 mock 代替。

## 3. P0：可行性与范围验证（发布阻断阶段）

目标：用最小实验回答“能否稳定打开 MPE、能否安全获得目标标签、是否需要自定义桥接”。P0 不开发完整配置页和状态栏。

### P0-01 建立证据基线

输入：设计文档第 2 节、本机安装 MPE、目标 VS Code、真实 Codex 入口。

执行：

1. 记录 OS、VS Code 版本/架构、Codex 所在表面（桌面外部打开或 VS Code 内扩展）、MPE 版本、依赖启用情况与有效 previewMode。
2. 读取安装的 MPE manifest，核对 extension ID、customEditors.viewType、selector、engines。
3. 记录 MPE package.json 与执行入口 hash；若版本不同，重新核对源码或制品，不沿用 0.8.41 结论。
4. 从官方 API 文档核对 TabInput 类型、openWith、定向 close、文档 dirty、激活事件。记录稳定 API 和所需最低版本。
5. 创建两个不同本地 Markdown 文件，含标题、中文、表格、代码块和本地图片，保证能区分 a/b 是否错配。

输出：`docs/verification.md` 的环境表、证据链接、hash 和待验证清单。通过条件：没有将 package displayName 当作 editor ID，没有将文件存在等同于扩展宿主可用。

### P0-02 先测无需桥接的路径

在隔离配置中安装指定版 MPE，分别测试：默认设置；用户主动配置 editorAssociations；MPE 的 Previews Only。每次记录相关设置的前后值，测试后恢复该隔离配置。

从 Explorer、Quick Open、真实 Codex 链接打开同类文件。观察是否进入源码、MPE custom editor 或普通 webview，是否能返回源码。

输出对比表，明确：哪些入口已由设置满足、哪些仍打开源码。真实 Codex 入口无法使用时，标为 NOT_RUN；仅能证明普通入口的行为。如果设置已完全满足用户需求，记录“可选简化方案”，仍可继续完成用户要求的桥接原型，但不为了证明扩展必要性制造缺陷。

### P0-03 创建最小 Extension Host 实验

只注册两个实验命令与结构化事件日志，不启用自动切换：

```ts
// 在活动普通文本标签、clean 本地文件上执行；捕获 URI 与分组后再调用。
await vscode.commands.executeCommand(
  'vscode.openWith', uri, 'markdown-preview-enhanced',
  { viewColumn, preserveFocus: false, preview: sourceTab.isPreview }
);
// 返回源码实验；此阶段不做自动关闭。
await vscode.commands.executeCommand(
  'vscode.openWith', uri, 'default',
  { viewColumn, preserveFocus: false, preview: false }
);
```

记录事件时间与标签快照：普通/临时/固定标签，目标已打开与未打开，同 URI 不同组，切换到 MPE 后 activeTextEditor 是否 undefined。检查 MPE target 的 `TabInputCustom.uri` 和 viewType，确认 URI 关联能否用于该版本。

输出：日志样本、截图或人工观察记录、源码与预览标签是否复用/新增的结论。只能观察标签，不能读取外部 MPE webview 内部渲染状态作为稳定协议。

### P0-04 验证定向清理和失败路径

在隔离环境用 captured Tab 做定向 close 实验。先证明目标 custom tab 存在，再关闭 clean 的捕获源码 tab。测试用户换焦点、源码输入变 dirty、关源标签、移动分组、另组同名文件与不同 URI。

使用可控的测试 adapter 模拟延迟、抛错和永不结束的 Promise，验证不会因 5s timeout 发送第二次调用。真实 MPE 失败和模拟失败分别记证据。

通过：没有关闭错误标签；dirty 源码无自动关闭；目标不存在时源码保留。若 UI 交互无法稳定复现，用可靠注入覆盖规则，并保留真实交互 NOT_RUN 项，不能据此宣称真实竞态已消失。

### P0-05 冻结 v1 支持矩阵与 ADR

候选最低 VS Code 为 1.82.0，只因与已安装 MPE 的 engine 对齐；必须验证，不是既定支持承诺。若当前 MPE 无法在该版本运行，先核实依赖实际要求，选择可通过的更高最低版本，记录理由。

| 决策门 | 结果 | 后续路径 |
| --- | --- | --- |
| G0-A | 打开、定位目标、清理均可靠 | 继续单预览体验 |
| G0-B | 能可靠打开 MPE，无法安全清理 | 默认保留源码，产品描述改为“自动打开并聚焦 MPE”；记录偏差 |
| G0-C | 自动路径焦点/生命周期不可接受，但显式命令可靠 | 只交付显式命令版本；标明自动目标未达成 |
| G0-D | 公共接口无法可靠委托 MPE | 停止扩大实现，交付证据与阻断项；不得改用私有接口凑功能 |

输出：`docs/scope.md`、`docs/decisions.md`。任何降级都要写清原目标未满足部分；影响用户目标时说明并获取范围选择，期间继续完成无争议的诊断、文档和安全测试。

## 4. P1：骨架、配置与纯规则

依赖：P0 的 editor ID 与主通道已确认，至少 G0-B。

### P1-01 仓库与构建骨架

创建 TypeScript strict 项目、锁文件、打包脚本、检查脚本、最小 README/LICENSE。main 指向实际产物；`vscode` 不打进 bundle。设置候选 engines、extensionKind ui、onStartupFinished、limited workspace trust；不声明 browser 支持。

实现 activation/dispose：监听只注册一次，计时器、输出通道与订阅可释放。初始化先注册监听和会话 baseline，再处理显式命令；不在启动时无条件激活 MPE。

验证：构建及检查通过，在 Extension Development Host 里激活/停用不报错；没有自动 UI 行为。

### P1-02 配置与 URI 范围

实现设计文档第 9 节配置，确保 package manifest、运行时默认、测试期望三者一致。`include` 默认只含根下 outputs；`additionalRoots` 为绝对本地目录 URI。窗口范围一致，非法配置给出诊断且收敛为不匹配，不能回退成全目录。

实现最长包含根、路径分段边界、相对路径 glob、排除优先、扩展名过滤。拒绝 query 和不支持 scheme；fragment 不参与文件 key。不要使用拼接 `file:///` 或对全路径小写化的方式构造身份。

验证：覆盖 docs/docs2、重叠根、中文空格/#/%、非 file、空 include、外部文件无额外根、大小写后缀。目录规则不是来源证据，也不是 symlink 安全边界。

### P1-03 资格判定器与会话状态

实现设计第 6 节有顺序的规则，返回结构化 allow 或唯一 skip reason。session store 支持 baseline、manualExempt、attempted、previewed、failure、paused。onDidCloseTextDocument 不能直接清理 URI 会话保护。

验证：表驱动用例证明 dirty/diff/非 file 优先阻断；`enabled` 不改变显式诊断可用性；恢复不会清空豁免；重载窗口清空临时状态。超过状态容量必须暂停，不能悄悄淘汰保护记录。

阶段通过条件：`check`、纯规则测试、`build` 通过；未接入自动 openWith，不会提前抢用户焦点。

## 5. P2：快照、状态机与单窗口调度

依赖：P1 通过。

### P2-01 统一活动快照

接入 activeTextEditor、tabs/groups 变化；每次重读当前活动 editor 与 tab，不使用回调里的旧 URI 直接打开。document open 只辅助；document change 取消候选并在相关情况下加编辑豁免。

维护存活 text diff 的 original/modified URI 集合。只认已知普通 text tab；未知、notebook、custom diff 直接跳过活动转换。记录同 URI 存活其他分屏，但不将其关闭。

输出：adapter + Integration 中的快照检查。测试文档先 openTextDocument 但不显示、已加载文档再显示、active editor undefined；证明没有依赖单一 onDidOpenTextDocument。

### P2-02 去抖、版本与状态转换

采用注入时钟实现 150ms 去抖。pending 只保留最新候选；单窗口一个 inFlight。每次候选持有 generation、configRevision、userEpoch、captured sourceTab/group。

特别处理两类容易误实现的情况：

1. 自身 openWith 预期产生的源码→目标 custom tab / active editor undefined 不能一概视作用户取消，否则清理永远无法成功。操作阶段可以接受该受限转换；切往其他 URI、编辑输入、明确用户命令一律使后续清理过期。对无法分类事件保守停止清理。
2. 领取执行槽时写入 attempted，但本次 attempt 的重新检查不能被自己的 attempted 拒绝。资格检查传入匹配的 owner attempt ID；只有同一 owner 可继续，其他候选仍被阻止。不要通过临时从 Set 删除 URI 规避。

`attempted` 限制是每 URI 每窗口会话一次自动尝试。它不是每 500ms 冷却，也不是文档关闭后重置。失败不会由 focus 自动重试。

### P2-03 可控 Promise 与熔断

为 MPE 激活、openWith 分别注入延迟/拒绝/不结束行为；超时进入 uncertain，保留执行槽。底层 promise 未结束之前不接受新的自动或显式转换；pause/resume 不能冒充取消。

迟到结果只能记录，不得清理过期标签。任务自然结束后释放执行槽，timeout 情况仍保持自动暂停，直到用户明确 resume；相应 URI 的保护状态继续存在。

验证：至少覆盖 100 个重复事件、A→B→A、暂停时的 pending、配置修改时 await、late fulfill、late reject、dispose 后 late fulfill。确认无未处理 Promise rejection、无递归增长、无无界计时器。

阶段通过条件：状态与时间相关测试均通过，adapter 操作计数满足不变量；尚未接真实 MPE 时只可标记“调度测试通过”。

## 6. P3：MPE 适配与受保护清理

依赖：P2 通过、P0 的 G0-A 或 G0-B 决策已记录。

### P3-01 依赖能力检测

查 `extensions.getExtension`，读取 packageJSON 的 version/customEditors，再按需 activate。缺失、不可见、激活失败、viewType 不匹配分别报告。缓存可用性结果，扩展集合改变时失效，不在每次 focus 扫磁盘。

MPE 不作为 extensionDependencies 强制安装；诊断命令在缺依赖时仍工作。使用固定 custom editor ID；不能接受配置中的任意 command/editorId。

### P3-02 打开并观察目标

调用前重查活动源码、dirty/diff、配置和 token。使用明确 URI 与捕获 column；保留临时标签意图。命令 fulfilled 后，在固定窗口内用 tabs 事件检查目标，避免无限轮询。

检查必须是同组、同 URI、`TabInputCustom`、viewType 精确匹配。未观测到目标时保留源码，记录 `TARGET_NOT_OBSERVED`。不要根据标题“Preview a.md”猜 URI，不用普通 webview 当可证明目标。

### P3-03 定向源码清理

只有 G0-A 路径实现自动清理；G0-B 直接记录保留源码。

按设计第 7.3 节同时核对：捕获 Tab 存活、同 URI 普通文本、target 当前活动、文档与 tab clean、意图未变化、规则仍适用、无 diff。若原源码已经被宿主替换，直接成功结束，不再 close。

执行 `tabGroups.close(capturedSourceTab, true)`；处理 false 与异常，不重试，不自动点击确认框。禁止 close 当前标签等替代。清理结果记录 `converted` / `previewOpenedSourceKept` / `failed`，不要把部分成功全部标绿。

验证：真实 tabs API 的定向关闭；错误目标、不存在目标、分组移动、同名不同路径、另组 dirty 文件。用真实 MPE 0.8.41 重测，不只跑测试 provider。

阶段通过条件：同组正确目标和保护用例通过；外部 MPE 渲染仍需后续人工验收。

## 7. P4：编辑豁免、命令与诊断

依赖：P3 主链路可用。

### P4-01 编辑意图

实现 `editSource`：先写 URI 会话豁免、增加 epoch、取消候选，再 await 打开 default。打开失败仍保留豁免。不要为了编辑而自动关闭 MPE。

从普通 text tab 或明确 MPE custom tab 解析 URI；未知 webview 时提示无法可靠确定目标，不能回退为“最近处理文件”。预览成功后的源码重现加入保守豁免；首次原生 Reopen With 无法可靠识别的限制写入 README。

验证：切焦点、保存、关闭重开、分屏、MPE 自有返回源码命令，不被桥接反复夺回预览。若 MPE 自身自动行为抢焦点，记录依赖冲突，不能谎称桥接豁免能禁止其他扩展。

### P4-02 命令完整实现

实现并测试：previewNow、editSource、pause、resume、clearCurrentExemption、showDiagnostics。ID 与设计一致。

previewNow 是一次明确用户请求，可绕过路径/baseline/attempted；执行前清除该 URI manual exemption，但不能绕过 dirty/diff/scheme/trust 或未结束的 inFlight。若前置安全检查失败，不清除保护，返回原因。pause/resume 仅影响自动流程，恢复不立即转换现有标签。

clearCurrentExemption 同时清指定 URI 的会话保护记录；不自动调用预览。未结束任务的 URI 不允许清。命令参数严格验证，不将任意输入执行为命令。

### P4-03 用户界面与日志

增加中文友好标题、相关 Markdown 状态栏、精简菜单入口。默认不覆盖快捷键。

日志每条包含 attemptId、事件、phase、结果/skip reason、耗时；info 默认隐藏完整 URI，debug 可显示路径但不记录内容。showDiagnostics 输出：VS Code/MPE 版本、主通道、有效 include/exclude/root 摘要、暂停原因、保护计数、最近错误。

自动失败提示同类每窗口限一次；依赖缺失时提示安装 MPE 的人工路径，不自动安装。超时说明已发出操作不可取消，避免“点击恢复即可取消”这样的文案。

阶段通过条件：不看源码也能发现编辑、暂停、诊断；命令、设置文档和实际行为一致。

## 8. P5：集成测试与真实入口验收

依赖：P4 完成。

### P5-01 自动检查

依次运行 ci、check、test:unit、build、test:integration。上游 VS Code 测试工具以[官方说明](https://code.visualstudio.com/api/working-with-extensions/testing-extension.md)为准，固定 `@vscode/test-electron` 与测试 VS Code 版本。测试用单独 user-data/extensions 目录，不能卸载用户的 MPE。

最低支持版和当前稳定版分别记录；若某一版本不跑，支持声明必须相应收窄。引入新变更后重跑受影响项及相关保护测试，不在无变化时无限重复全套。

### P5-02 真实 MPE 验收

执行设计 T01—T21、T23。覆盖 MPE 的三种 previewMode；关闭或记录 MPE 自有自动预览设置，测试原生关联已开启/未开启的情况。检查本地图片、中文、表格、代码块和公式是否确实显示。

两个文件必须有显著不同内容，防止仅改标签标题却渲染旧文档的错配漏测。渲染失败须归因与记录：桥接目标错误、MPE 自身问题或资源路径问题；不能只因依赖问题就自动给核心体验判通过。

### P5-03 真实 Codex 入口专项验收

测试前确保扩展已激活、目标不是 startup baseline 或已有豁免、目标根与 glob 匹配且是 clean 普通本地文件。没有工作区时先配置额外根。

1. 在真实聊天中提供可点击的 a.md 和 b.md 本地链接。
2. 点击 a，记录从源码出现到目标 custom tab、正确内容可见的过程。
3. 切到其他文件后点击 b，确认显示 b 内容，未关闭其他文件。
4. 重复点击已经自动处理过的 a；若重新进入源码，按会话保护保留源码，这是首版声明的取舍。
5. 使用“编辑源码并在本会话豁免”，切换后再打开，确认编辑保持。
6. 用同条件 Explorer / Quick Open 对照，证明实现按范围生效，不宣称 Codex 独享。
7. 测试带行号链接：可观察选区默认跳过；L1C1 及无法观测的锚点记录局限。

若点击没有进入 VS Code，先记录客户端实际打开目标。扩展不能在其宿主以外改变文件打开行为；标为真实入口未满足，不能继续调事件 debounce 来解决宿主外路由。

### P5-04 性能、失败与数据保护验收

20 次独立合格文件暖态打开，记录事件到 custom tab 的延迟，计算 p95，目标 ≤1s；冷启动、内容渲染时间分别列示。无充分样本时写“样本不足”，不要编造百分位。

对 dirty 源码、diff、非文件 URI、超时、另组 dirty 文件、快速切换进行回归。测试前后比较 fixture 内容 hash；需要模拟用户编辑时记录预期的唯一内容变化，检查未保存 buffer 也未丢失，不能只看磁盘 hash。

通过条件：设计发布门槛均满足。`NOT_RUN` 不算通过；模拟结果不替代真实依赖/真实入口。

## 9. P6：打包、安装验证与交付

依赖：P5 通过，或范围变更已明确且对应新验收通过。

### P6-01 准备发布材料

README 必须包含：支持矩阵、安装 MPE、默认路径范围、额外根示例、所有来源同范围生效、编辑豁免、重复打开取舍、dirty/diff/非 file 限制、源码闪现与迟到焦点限制、已知问题、卸载回滚。

CHANGELOG 描述最终行为；不要保留已放弃方案的宣传。检查 package.json 的命令和配置都在产物中实现。LICENSE 和第三方依赖许可明确。

### P6-02 审核 VSIX 内容

使用固定版本的 `@vscode/vsce`，先列包文件（`vsce ls`），再 package。官方依据：[发布扩展](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)。确认包含 main、README、LICENSE 和运行所需文件；不包含测试用户目录、日志、缓存、凭据或本机专属设置。

输出 `artifacts/<extension>-<version>.vsix` 与 SHA-256，记录构建环境。不要仅因构建成功就声称 VSIX 安装可用。

### P6-03 干净安装验证

在全新隔离配置中安装 VSIX 与明确版本 MPE，验证自动范围、编辑豁免、dirty/diff、禁用桥接后的正常源码打开。再检查桥接安装/运行前后 editorAssociations 与 MPE 设置未被桥接改写。

安装失败先检查包清单、main、engine 与依赖，不能通过改变用户环境掩盖打包缺陷。测试通过后交付源码、锁文件、VSIX、hash、验收报告；Marketplace 发布必须另有明确请求。

## 10. 任务依赖与完成记录

```mermaid
flowchart LR
  P0[P0 实验与范围冻结] --> P1[P1 骨架与纯规则]
  P1 --> P2[P2 快照与调度]
  P2 --> P3[P3 MPE 与定向清理]
  P3 --> P4[P4 编辑豁免与诊断]
  P4 --> P5[P5 集成和真实入口验收]
  P5 --> P6[P6 VSIX 与交付]
```

每个任务完成后更新 `docs/agent-progress.md`，至少包含：任务 ID、状态、修改文件、验证命令/手动步骤、结果位置、尚未解决风险、下一步。不要只写“已完成”。

建议状态限定为：`TODO`、`IN_PROGRESS`、`PASS`、`FAIL`、`BLOCKED`、`NOT_RUN`、`DEFERRED`。BLOCKED 要注明缺少什么证据或条件，以及还能继续的独立工作。DEFERRED 必须进入范围变更记录。

## 11. 测试与需求追踪

| 需求 | 实现任务 | 必须关联的测试 | 交付证据 |
| --- | --- | --- | --- |
| 范围内自动 MPE | P1-02、P2、P3 | T01/T03/T17/T20/T22 | 真实入口日志 + 内容观察 |
| 不处理非目标 | P1-03、P2-01 | T02/T08/T09/T15/T19/T21 | 零副作用计数与集成结果 |
| 循环防护 | P2-02/P2-03 | T04/T11/T13/T14 | 操作计数与状态序列 |
| 手动编辑 | P4-01/P4-02 | T05/T06/T07/T18 | 切焦点/保存/关开记录 |
| 失败保留源码 | P3-01/P3-02 | T12/T13 | 缺依赖/失败截图与日志 |
| 安全源码清理 | P3-03 | T07/T10/T11/T14/T17 | 精确 Tab 身份与结果 |
| 诊断与依赖冲突 | P4-03/P5-02 | T12/T23 | 原因可见、设置前后比较 |
| 可安装交付 | P6 | 安装/卸载冒烟 | VSIX、hash、安装报告 |

T 编号以设计文档第 11.2 节为唯一列表，执行时不能重新赋予不同含义。

## 12. 范围收敛和异常处理机制

### 12.1 优先级

| 级别 | 内容 | 处理 |
| --- | --- | --- |
| Must | 本地合格文件委托 MPE、dirty/diff 防护、单执行槽、编辑豁免、诊断、VSIX | 不能用时间不足静默删除 |
| Conditional Must | 自动清理源码 | 仅 G0-A 承诺；失败按 G0-B 修改交付范围 |
| Later | 远程、浏览器版、其他后缀、精确锚点、自动设置迁移、跨会话豁免 | 首版不实现 |
| Excluded | 来源识别猜测、Codex 私有协议、自动保存/丢弃、任意命令执行配置 | 不为绕过问题加入 |

### 12.2 实验止损规则

同一假设先做最小复现；最多两轮有不同证据或变量的修正实验。两轮仍不能证明公共接口可靠，就写清结果并采用已定义降级方案，不能重复调延迟值直到“偶尔成功”。如果安全或核心体验失败，不通过删除测试提高通过率。

可逆的实现选择自行推进；需要改变用户核心目标时，先形成具体结果：已实现能力、失败证据、两种可交付范围、各自验收标准，再让用户选择。不要只问“是否继续研究”。未获选择前，可继续整理证据、修复无争议问题和完成已有范围内工作。

### 12.3 变更记录格式

每项范围变化记录到 `docs/decisions.md`：

```text
ID / 日期 / 对应任务
原承诺：
观察结果与证据：
选择的实现范围：
用户可见行为差异：
影响的测试与文档：
是否需要用户选择 / 已有授权依据：
后续恢复原目标的必要条件：
```

不得用“兼容性优化”掩盖取消 dirty 保护、放宽 diff 限制或改用内置预览。

## 13. 最终验收报告模板与停止条件

最终 `docs/acceptance.md` 必须分别列出以下标题，不合并为“测试通过”：

1. **MPE editor ID 核实**：本机版本、manifest/provider、hash。
2. **VS Code API 与版本核实**：最低和当前稳定版，公开接口，未支持环境。
3. **规则与调度自动测试**：运行命令、用例统计、超时和竞态结果。
4. **真实 MPE 渲染验收**：文件、内容、版本、观察方式。
5. **真实 Codex 链接验收**：客户端表面、两文件点击、重复点击取舍、实际结果。
6. **数据保护与编辑豁免**：dirty、diff、分屏、保存、关开、手动编辑结果。
7. **打包与干净安装**：VSIX/hash、安装环境、禁用回滚。
8. **未验证事项与范围偏差**：每项状态、影响、后续条件。

停止条件：已选范围的验收全部通过、交付物可获取、没有未报告的失败。若真实链路仍受外部条件阻断，交付已完成产物与具体阻断项，明确“尚未完成真实入口验收”，不得将目标标为全部完成。

最终对用户说明应简短：做成了什么、如何安装使用、怎样回到编辑、实际验证到哪一层、还有什么限制。证据留在报告里，不把长日志直接塞进聊天。

## 14. 开工检查清单

- [ ] 读取适用仓库说明与本设计文档。
- [ ] 确认此次是实现任务，而不是把设计交付误当成授权修改现有 VS Code 设置。
- [ ] 建立 P0 的隔离配置与版本证据。
- [ ] 核实 `markdown-preview-enhanced` 的 editor ID 与可用 provider。
- [ ] 明确“按文件范围”语义；没有 Codex 来源识别假设。
- [ ] 冻结 G0-A/B/C/D 结论与最低版本支持矩阵。
- [ ] 按 P1→P6 推进，每阶段更新证据与未验证事项。
- [ ] 交付前将模拟、真实 MPE、真实 Codex、VSIX 安装结果分开报告。
