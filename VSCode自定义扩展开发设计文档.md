# VS Code 自定义扩展开发设计文档

版本：1.0（供开发执行的设计基线）  
核实日期：2026-11-28（Asia/Shanghai）  
暂定名称：Markdown Auto Preview Bridge  
扩展配置与命令前缀：`mdPreviewBridge`  
配套计划：[Agent 可执行开发计划](./Agent可执行开发计划.md)

## 1. 目标与交付边界

用户从 Codex 聊天点击 Markdown 文件链接后，如果 VS Code 显示该文件的源码编辑器，本扩展在满足范围与保护规则时将阅读焦点交给 Markdown Preview Enhanced（以下简称 MPE）。扩展复用 MPE 自定义编辑器，不实现 Markdown 渲染器，不修改 Codex，不接管系统文件关联。

**产品承诺必须写成“按文件范围自动预览”，不能写成“仅拦截 Codex 链接”。** 当前核实的公开编辑器事件没有调用方来源字段；同一文件经资源管理器、快速打开、其他扩展、Codex 打开，可以呈现相同的事件。目录规则只能缩小影响范围，不能证明打开来源。

v1 支持 Windows 桌面 VS Code、已安装且可激活的 MPE、本地 `file:` 文件、扩展名 `.md` / `.markdown`、普通文本标签。自动操作只处理当前活动文本标签。WSL、SSH、容器、浏览器版、虚拟文档、Markdown 衍生语言及自定义 diff 进入后续版本，不用猜测性兼容代码扩大首版。

交付的是本设计与配套计划；本次没有实现、安装或运行新扩展，也没有修改用户的 VS Code/MPE 设置。

## 2. 事实核实、证据与置信度

### 2.1 MPE editor ID 专项核实

本机只读检查位置：`C:/Users/Avg/.vscode/extensions/shd101wyy.markdown-preview-enhanced-0.8.41/`。

| 项目 | 核实结果 | 证据层级 |
| --- | --- | --- |
| 扩展唯一 ID | `shd101wyy.markdown-preview-enhanced` | 本机 manifest 的 publisher + name |
| 本机版本 | `0.8.41` | 本机 package.json；不等于声明 Marketplace 最新版本 |
| 自定义编辑器 viewType / openWith 的 viewId | **`markdown-preview-enhanced`** | 本机 `contributes.customEditors`，且打包 JS 中有同值的 provider 注册 |
| provider 类型 | `CustomTextEditorProvider` | 上游 provider 源码静态检查 |
| custom editor priority | `option` | 本机 manifest；不能据此认为默认自动接管所有 Markdown |
| selector | `*.{md,markdown,mdown,mkdn,mkd,rmd,qmd}` | 本机 manifest；首版主动缩小为 md/markdown |
| MPE VS Code engine 声明 | `^1.82.0` | 本机 manifest；桥接扩展最低版本仍须实测 |
| previewMode | `Single Preview` / `Multiple Previews` / `Previews Only`，默认 Single Preview | 本机 manifest |
| 命令 | `markdown-preview-enhanced.openPreview`、`markdown-preview-enhanced.openPreviewToTheSide` | 本机打包代码与上游注册代码 |

不要混淆 extension ID、custom editor ID 和 command ID。不能把扩展 ID 直接传给 `vscode.openWith`。

本机证据指纹（SHA-256）：

```text
package.json
D45F052357C5BE71D57EDC8A6964DD10DEE3A4B40C43AFE051A345A29110E09D
out/native/extension.js
A970998C6DAE11D0B12DFE28642738438832E2A3C835C9E39D7DD2A703DC00AE
```

上游对应入口：[manifest](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/blob/develop/package.json)、[注册与命令实现](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/blob/develop/src/extension-common.ts)、[custom editor provider](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/blob/develop/src/preview-custom-editor-provider.ts)。这些链接指向会变化的 develop 分支；开发阶段应记录测试版本、源码 commit 或制品 hash，不能把当前页面永久当作兼容保证。

### 2.2 VS Code API 专项核实

公开 API 与文档已核对以下能力；这里核实的是接口语义，不是本机运行结果。

| 接口 | 可用于本项目的能力 | 必须保留的限制 |
| --- | --- | --- |
| `window.onDidChangeActiveTextEditor` | 活动文本编辑器变化 | 可能为 undefined；没有 Codex 来源 |
| `workspace.onDidOpenTextDocument` | 文档打开或语言变化 | 已加载文档再显示不一定触发；不能作为唯一入口 |
| `window.tabGroups` 与 tabs/groups 变化事件 | 识别普通文本、custom editor、diff；捕获具体 Tab | 事件顺序不能当成事务；未知 input 应跳过 |
| `TabInputText` / `TabInputTextDiff` / `TabInputCustom` | 分类标签并检查 URI / viewType | webview 并不必然暴露对应源文件 URI |
| `commands.executeCommand('vscode.openWith', uri, viewId, options)` | 指定编辑器打开资源；`default` 表示默认文本编辑器 | 没有渲染就绪返回值；不是已核实的原位替换事务 |
| `tabGroups.close(capturedTab, true)` | 定向关闭已捕获标签 | dirty 可能弹确认；返回 boolean；标签关闭后引用失效 |
| `TextDocument.isDirty` / `Tab.isDirty` | 防止自动处理未保存编辑 | 必须在实际操作前重查 |
| `extensions.getExtension` / `activate` | 查找并激活 MPE | 有安装目录不等于当前宿主可用或成功激活 |

依据：[VS Code API](https://code.visualstudio.com/api/references/vscode-api)、[内置命令](https://code.visualstudio.com/api/references/commands)、[Custom Editor API](https://code.visualstudio.com/api/extension-guides/custom-editors)。从这些公开接口中未发现可取消“任何来源打开文件”动作的通用前置拦截器，也未发现通用的来源识别字段；这是本方案的能力边界判断，不是对所有未来或私有 API 的断言。

### 2.3 已知设置路径及其适用边界

若只要求 Markdown 默认以 MPE 打开，可先试用户主动配置：

```json
{
  "workbench.editorAssociations": {
    "*.md": "markdown-preview-enhanced",
    "*.markdown": "markdown-preview-enhanced"
  }
}
```

这属于 VS Code 的编辑器选择机制，不保证覆盖显式请求文本编辑器的打开方式。MPE 的 `Previews Only` 模式也会同步 editor associations；本机打包代码及[上游管理器](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/blob/develop/src/notebooks-manager.ts)支持这一结论。桥接扩展只读取并诊断冲突，首版不自动改写这些设置。开发者应先验证无需桥接的方案是否已经满足用户场景，再决定是否启用事件补救。

### 2.4 本次未验证与后续验证清单

| ID | 未验证事项 / 假设 | 验证方法 | 失败处理 |
| --- | --- | --- | --- |
| U01 | 用户点击链接的真实链路：Codex 桌面外部打开或 VS Code 内 Codex 扩展 | 在目标 VS Code 开日志，点击真实链接，记录宿主与事件 | 若未进入 VS Code，明确不在扩展能力范围 |
| U02 | 当前点击是否显式绕过 editor association | 对比同一文件从不同入口打开的标签输入及结果 | 采用事件补救；不声称已识别调用方 |
| U03 | `openWith` 在目标版本中复用还是新增标签 | 源码打开后调用；检查同组 tabs，普通/固定/临时标签各测 | 只有定向清理通过才发布“替换”体验 |
| U04 | MPE 是否成功渲染、图片和公式是否正常 | 真实 MPE 验收文件 + 人工观察 | 不能以 custom tab 存在代替内容验收 |
| U05 | MPE 激活耗时、失效及重复调用行为 | 冷启动、禁用、异常、版本升级测试 | 熔断、保留源码、报告原因 |
| U06 | 最低 VS Code 版本与 Tab API 行为 | 固定声明的最低版本及当前稳定版跑真实集成 | 提高最低版本并重测，不能只放宽 engines |
| U07 | 行号、列号和标题锚点是否能稳定映射到预览 | 用真实 Codex 带位置链接对照 MPE | v1 对可观察的非默认选区保留源码；不承诺精确跳转 |
| U08 | MPE 自有自动预览、Single/Multiple/Previews Only 与桥接互相作用 | 分别测试；记录相关设置有效值 | 文档建议单一自动控制方；不循环切换设置 |
| U09 | 多窗口、远程、只读文件、UNC 路径 | 独立测试；远程不计首版支持 | 不通过时保留源码并标注范围 |

**本次只有只读静态核实，没有执行 VS Code Extension Host 测试，也没有实际点击 Codex 链接复现。** 上表不得被 Agent 改成“已通过”，除非附上运行证据。

## 3. 需求与不可破坏的约束

### 3.1 功能需求

| ID | 要求 |
| --- | --- |
| F01 | 匹配路径的本地 Markdown 源码首次获得阅读资格时自动进入 MPE |
| F02 | 非活动文件、范围外文件、未知 tab input 不触发 |
| F03 | 一键“编辑源码并在本窗口会话豁免”，切换焦点、保存、关开文件都不立即夺回预览 |
| F04 | 可以暂停本窗口自动预览、恢复、清除指定文件豁免、立即预览当前文件 |
| F05 | 解释每次 skip 的原因，输出 MPE 版本、有效规则和状态摘要 |
| F06 | MPE 缺失、异常或超时保留源码，不静默替换成内置 Markdown 预览 |

### 3.2 不变量

1. 不保存、不丢弃、不编辑文件内容；自动路径不主动关闭 dirty 标签。
2. 绝不使用“关闭当前编辑器”作为清理方式；只考虑捕获并重新验证的源码 Tab。
3. 一个窗口最多一个已发出的转换请求；同一 URI 不因自发事件递归转换。
4. 每个 async 等待后检查 token、epoch、活动标签和最新配置；过期任务不继续清理。
5. 明确手动编辑优先于自动预览。无法确定意图时保留源码。
6. 不依赖 Codex 内部命令、DOM、日志、进程名或聊天协议识别来源。
7. 不注册 MPE 已有的 viewType，不修改其他扩展，不自动启用脚本或代码块执行。

## 4. 方案选择与范围收敛

| 方案 | 收益 | 局限 | 结论 |
| --- | --- | --- | --- |
| 仅 editor associations / MPE 原生设置 | 配置最少，不需要补救调度 | 可能被显式文本打开绕过；缺少桥接的编辑豁免 | P0 先验证 |
| 监听源码活动变化 + `vscode.openWith` | 使用公开 API 与已核实的 MPE editor ID | 已经打开后才能切换，可能有源码闪现及标签清理问题 | v1 主方案 |
| 调用 MPE `openPreview` 命令 | 可复用常规预览 | 不等于 custom editor 替换；上游实现依赖活动 editor | 只做人工实验，不作为自动 fallback |
| 自建 custom editor / 修改 Codex | 可控但工作量及耦合明显增大 | 违背薄桥接定位 | 首版排除 |

`vscode.openWith` 的最小调用形态：

```ts
await vscode.commands.executeCommand(
  'vscode.openWith',
  resourceUri,
  'markdown-preview-enhanced',
  { viewColumn: capturedColumn, preserveFocus: false, preview: sourceWasPreview }
);
```

这是设计示例，不是本次已运行代码。`preview` 表示 VS Code 临时标签行为，与 MPE 的 previewMode 是两个概念。先保留原标签的临时/固定意图；具体行为由 P0 的真实实验决定。

如果 P0 证明无法安全得到单预览体验，降级为“打开并聚焦 MPE，保留源码”，在 README 和验收报告写明这是一项范围变更，不能仍宣称完成了自动替换。若连稳定打开 MPE 都无法做到，收敛为显式命令工具；不要为维持宣传文案继续引入私有 API。

## 5. 总体架构

```mermaid
flowchart TD
  E[活动 editor / tabs / groups 事件] --> N[事件归一化与活动快照]
  N --> G[资格判定器]
  C[配置与会话状态] --> G
  G -->|跳过及原因| L[诊断日志]
  G -->|候选| S[去抖与单窗口调度器]
  S --> R[重新验证]
  R --> A[MPE 可用性适配器]
  A --> O[openWith]
  O --> V[检查 custom tab]
  V --> K[受保护的定向源码清理]
  K --> L
  M[用户命令] --> C
  M --> S
```

### 5.1 建议模块

| 文件 | 职责 |
| --- | --- |
| `extension.ts` | 注册事件、命令、释放资源；无资格规则 |
| `domain/types.ts` | 快照、状态、skip reason、效果定义 |
| `domain/eligibility.ts` | 输入快照到 allow/skip 的纯函数 |
| `domain/reducer.ts` | 状态转换；不直接调用 VS Code |
| `services/uriPolicy.ts` | 资源身份、根目录边界、glob 匹配 |
| `services/scheduler.ts` | 去抖、epoch、单执行槽、超时与熔断 |
| `adapters/vscodeSnapshot.ts` | tabs/editor/document 快照，dirty/diff 过滤 |
| `adapters/mpe.ts` | 查扩展、激活、核对 viewType、调用及可观察后置检查 |
| `services/sessionState.ts` | 豁免、已处理 URI、失败状态、暂停 |
| `commands.ts` | 用户意图先落状态，再执行 UI 操作 |
| `diagnostics.ts` | 输出通道、状态栏、脱敏摘要 |

不引入独立 webview、文件 watcher、后台服务或 Markdown parser。不在每次 focus 中扫描扩展目录或读取全文。

### 5.2 核心数据

```ts
type Phase = 'idle' | 'scheduled' | 'activating' | 'opening'
  | 'verifying' | 'cleaning' | 'settled' | 'failed' | 'uncertain';

interface Attempt {
  id: number;
  resourceKey: string;
  resourceUri: vscode.Uri;
  sourceTab: vscode.Tab;
  sourceGroup: vscode.TabGroup;
  sourceColumn: vscode.ViewColumn;
  configRevision: number;
  userEpoch: number;
  phase: Phase;
  startedAt: number;
}
```

会话状态另外保存：`paused`、`manualExempt: Set<ResourceKey>`、`attempted: Set<ResourceKey>`、`previewed: Set<ResourceKey>`、`failureByUri`、`pending`、`inFlight`、`generation`。`attempted` 防循环，`previewed` 用于保守识别“预览后又回到源码”，二者不要混用。

URI 身份使用 VS Code `Uri` 对象和标准序列化，不用显示标题或文件 basename。首版 key 为保留 scheme/authority 的 URI，去掉 fragment；带 query 的资源直接排除。不要全路径统一转小写，避免将大小写敏感目录中的不同文件合并。对大小写别名或符号链接无法证明一致时，只能少转换，不能扩大自动关闭范围。

Tab 对象是具体标签身份；group 身份还须在当前 `tabGroups.all` 中验证，不能把 viewColumn 视为永久 ID。标签关闭后不能继续使用其引用操作。

## 6. 资格判定与 URI 策略

顺序固定，返回第一个明确原因；避免副作用先于判定。

1. 检查扩展 enabled、本窗口 paused、workspace trust、宿主范围。
2. 检查 activeTab、activeTextEditor 均存在，活动标签为 `TabInputText`，且二者 URI 对应。custom、webview、notebook、diff、未知 input 一律跳过。
3. 检查 `scheme === 'file'`、无 query。排除 `untitled:`、`git:`、`vscode-remote:`、`vscode-notebook-cell:`、`vscode-userdata:`、`http(s):` 等，不能把这些 URI 的 fsPath 当成本地文件。
4. 文件名扩展属于 `.md` 或 `.markdown`。扩展名比较可以忽略大小写；内容身份不能因此忽略大小写。语言 ID 只作诊断，不能单靠 `markdown` 语言打开任意文件。
5. 执行路径范围匹配。默认只处理工作区根内的 `outputs/**`；用户可以明确配置额外本地根。
6. 检查 document 与 sourceTab 均 clean。已修改即跳过并添加本窗口会话编辑豁免。对 dirty 后保存，不自动恢复抢焦点。
7. 扫描所有存活 diff 标签：如果已知 text diff 的 original/modified URI 命中本文件，保守跳过该 URI。未知活动输入也跳过。不能仅用 `git:` scheme 排除 diff，因为 diff 两侧可能都是 `file:`。
8. 默认跳过可观察的非起点选区或非空选区，以免覆盖带行号链接、搜索和诊断定位。源自 L1C1 的链接可能无法与普通打开区分，保留此限制说明。
9. 检查 `manualExempt`、失败熔断、`attempted`、本 URI 正在执行以及 startup baseline。
10. 通过后生成候选；执行前、MPE 激活后、打开前再次重跑保护检查。

只读但 clean 的普通本地文件可预览；只读不是绕过 dirty 或 diff 保护的理由。访问失败、文件消失、权限拒绝均进入失败保护，不写文件、不重建文件。

范围匹配采用单一已测试 glob 库，例如 picomatch；锁定版本，不自行写不完整 glob。根集合为工作区本地 folder URI 加 `additionalRoots`。选择包含资源的最长根，以根内相对路径使用 `/` 分隔匹配 include/exclude；exclude 优先，空 include 表示不自动处理任何文件。根前缀按路径分段判断，`/docs` 不能误匹配 `/docs2`。范围是产品偏好，不是文件访问安全隔离；首版不跟踪 symlink 真实路径。

## 7. 状态机、事件入口与竞态

### 7.1 状态转换表

| 当前状态 | 事件与条件 | 动作 | 下一状态 |
| --- | --- | --- | --- |
| idle / settled | 合格源码变活动 | 替换 pending，启动 150ms 去抖 | scheduled |
| scheduled | 活动目标改变、暂停、豁免、配置变化 | generation 增加、取消计时器 | idle |
| scheduled | 去抖到期且仍合格 | 占用单执行槽；记录 attempted 与 token | activating |
| activating | MPE 激活完成且快照仍有效 | 使用明确 URI 发出 openWith | opening |
| activating | 用户已换目标或编辑 | 取消后续步骤；不执行 openWith | settled |
| opening | command fulfilled | 检查同组同 URI 的 MPE custom tab | verifying |
| verifying | 已有目标预览，且源码已被宿主替换 | 记录成功，不做额外关闭 | settled |
| verifying | 预览存在，源码仍存在且清理规则全满足 | 关闭 captured sourceTab | cleaning |
| verifying / cleaning | 用户介入或保护条件失效 | 保留源码，记录 partial，不强行恢复焦点 | settled |
| cleaning | close 返回 true | 记录成功 | settled |
| 任意异步状态 | 报错 | 记录失败、保留源码，不自动重试 | failed |
| activating / opening | 超过 5s（初始预算） | 标为 uncertain，停止新自动操作 | uncertain |

超时预算应以 P0 冷启动数据调整并留痕，不做用户公开配置。超时**不能取消已发出的 executeCommand 或 MPE.activate Promise**。必须保留单执行槽直到原 Promise settled；不使用 Promise.race 超时后立即解锁并再次调用。迟到完成也要检查 token，不执行过期清理。原 Promise 长期不结束时，提示手动操作或重载窗口；不能声称恢复命令可以取消它。

### 7.2 事件与激活策略

使用 `onStartupFinished` 提前安装轻量监听；显式命令也可激活扩展。初始化先同步注册，再读取活动快照，避免先 await MPE 再注册导致丢事件。不要在激活时无条件激活 MPE。

主入口为活动 editor 和 tabs/groups 事件，统一进入 `reconcileActive()`。document open 只辅助记录，不直接触发预览；document change 主要取消任务与设置编辑豁免。保存事件不直接触发自动切换。

初始化已有的普通文本标签加入会话 baseline，首版默认不自动转换恢复的标签。这也意味着扩展尚未激活时已打开的首个 Markdown 可能被当作 baseline；此时显式“立即预览”可处理。若要覆盖冷启动首击，必须在 P0 有证据后设计单独策略，不通过修改事件顺序推断来源。[激活事件说明](https://code.visualstudio.com/api/references/activation-events#onStartupFinished)

### 7.3 定向清理协议

`openWith` 的 Promise 完成不等于页面已渲染。最多在固定后置窗口（初始 2s）内通过 tabs 事件观察同组的 `TabInputCustom`，要求 `viewType === 'markdown-preview-enhanced'` 且 URI 相符；此观测仅证明宿主中有对应 custom editor。无匹配、未知 input 或缺少 URI 时，不清理源码，记录 `TARGET_NOT_OBSERVED`。

只有同时满足以下条件才能执行 `tabGroups.close(sourceTab, true)`：

- sourceTab 仍在捕获的存活 group 内，仍为该 URI 的普通文本标签；若已消失，视为宿主已处理，直接结束。
- 已观测到同组同 URI 的 MPE custom tab，且它是当前活动标签。
- 文档与源码 tab 仍 clean；用户没有输入、选择、编辑命令、跨目标切换、暂停或规则变化。
- 尝试 token 未过期；同 URI 没有出现 diff；当前策略仍允许该资源。

在实际 close 前同步再检查一次。close false 或抛错只记录，不再尝试。已有的其他源码分屏、其他 URI、其他窗口不得关闭。`close` 与用户输入之间没有公开原子锁；极小时间窗仍可能触发保存确认，须如实记录，绝不自动选择丢弃或保存。首版验收若无法将该竞态控制在可接受范围，禁用自动源码清理并降级产品承诺。

操作发出后用户换焦点，宿主仍可能迟到激活 MPE；桥接扩展无法原子撤销。此时停止后续操作，不再主动“切回”制造更多焦点抖动。性能和交互验收应测量该窗口。

## 8. 循环防护与手动编辑豁免

### 8.1 防护层次

| 层次 | 机制 |
| --- | --- |
| 输入层 | 非普通文本标签直接跳过；MPE custom editor 不成为新候选 |
| 调度层 | 150ms 去抖、单窗口 inFlight、latest pending、资源 attempted |
| 状态层 | 每 URI 每窗口会话最多一次自动尝试；失败也计入 attempted |
| 意图层 | 编辑命令先写 manualExempt；document change 取消候选并豁免 |
| 后置层 | token / epoch / configRevision 核对；只清理捕获的 clean tab |
| 熔断层 | URI 失败无自动重试；超时挂起全局自动调度，防止堆积 |

每会话至多一次自动尝试是首版有意选择：已处理文件再次从源码打开时保留编辑意图，用户可用“立即预览”或清除豁免恢复。它无法同时实现“所有重复 Codex 点击都强制预览”和“所有手动源码打开都保持编辑”；README 必须解释这个不可区分的取舍。

### 8.2 豁免规则

明确“编辑源码”命令在任何 await 之前设置该 URI 的 `manualExempt`、递增 userEpoch、取消 pending，然后使用 `vscode.openWith(uri, 'default', options)`。可在 custom editor 上通过 `TabInputCustom.uri` 得到目标。无法从普通 MPE webview 证明真实源 URI 时停止并提示选定源文件；不能取最近一次 Markdown 作为替代。

已成功预览的 URI 再出现普通文本活动标签，自动视为回到源码，加入 implicit exemption。这是保守策略，不是识别了 VS Code 的“Reopen With”来源。首次打开之前的原生 Reopen With、MPE 自有“打开源码”或用户尚未输入的意图可能无法识别；需要可靠编辑时使用桥接命令或先暂停。

豁免范围为 URI + 当前窗口会话，跨分屏有效，关闭重开文件仍有效；重载窗口清空。不得在 `onDidCloseTextDocument` 中直接清除，因为切换到 custom editor 仍可能触发文档生命周期变化。重命名可迁移已知豁免；无法可靠对应的外部重命名按新 URI，但不会主动打开它。重命名或配置事件不能独自发起新的转换。

`attempted`、baseline、编辑豁免均不写磁盘。设置规则持久化，运行中保护状态不持久化。大状态集合超过初始 10,000 URI 时暂停自动预览并提示重载，不做会让旧 URI 再次被自动处理的隐式 LRU 淘汰。

## 9. 配置、命令和界面契约

所有配置均以 `mdPreviewBridge.` 开头。v1 使用 window scope，窗口中规则一致；额外根可能含本机路径，建议放用户设置。首次安装默认范围很窄，设置页说明“并非识别 Codex 来源”。

| 配置 | 类型 / 默认值 | 语义 |
| --- | --- | --- |
| `enabled` | boolean / true | 是否允许自动预览；显式命令仍可诊断 |
| `include` | string[] / `["outputs/**/*.md", "outputs/**/*.markdown"]` | 相对候选根路径的匹配规则；空数组禁用自动匹配 |
| `exclude` | string[] / `["**/node_modules/**", "**/.git/**"]` | 排除优先 |
| `additionalRoots` | string[] / `[]` | 绝对本地目录 URI；拒绝非 file、带 query/fragment、无效 URI |
| `skipNonDefaultSelection` | boolean / true | 跳过非起点或非空选区；false 也不保证锚点映射 |
| `logLevel` | enum / `info` | off / info / debug；debug 才输出完整 URI |

v1 固定支持 scheme 和后缀，固定 MPE ID，固定安全保护；不提供 disableDirtyGuard、任意 command、任意 editorId 配置。没有“只处理 Codex 来源”开关。

推荐仅影响工作区 outputs 的示例：

```json
{
  "mdPreviewBridge.enabled": true,
  "mdPreviewBridge.include": ["outputs/**/*.md", "outputs/**/*.markdown"],
  "mdPreviewBridge.exclude": ["**/node_modules/**", "**/.git/**"],
  "mdPreviewBridge.additionalRoots": []
}
```

若将 `C:/Users/Avg/Documents/Codex` 明确加入额外根，本次文档这样的文件相对该根为 `2026-11-28/<chat-folder>/outputs/<file>.md`，应使用 `**/outputs/**/*.md` 规则，而不是只匹配根下 outputs：

```json
{
  "mdPreviewBridge.additionalRoots": ["file:///C:/Users/Avg/Documents/Codex"],
  "mdPreviewBridge.include": ["**/outputs/**/*.md", "**/outputs/**/*.markdown"]
}
```

以上是未来桥接扩展的拟定配置，当前安装 MPE 并不会认识这些键。目录只是匹配范围，所有来源打开其中文件都会受规则影响。无工作区时，只有配置了额外根才有自动处理范围。

| 命令 ID | 用户可见标题 | 行为 |
| --- | --- | --- |
| `mdPreviewBridge.previewNow` | Markdown：立即用 MPE 预览 | 用户主动处理当前明确 URI；可绕过 include、baseline、attempted，但不绕过 dirty/diff/scheme/trust/inFlight；清除该 URI 的编辑豁免须在执行前明确记录 |
| `mdPreviewBridge.editSource` | Markdown：编辑源码并在本会话豁免 | 先豁免再打开 default；不关闭预览 |
| `mdPreviewBridge.pause` | Markdown：暂停本窗口自动预览 | 取消未发出的工作，已发出的命令不能取消 |
| `mdPreviewBridge.resume` | Markdown：恢复本窗口自动预览 | 恢复监听，不清空 URI 状态，不主动切换现有标签 |
| `mdPreviewBridge.clearCurrentExemption` | Markdown：清除当前文件保护记录 | 清除明确目标的豁免、attempted、失败和 baseline；不自动预览；未结束的 inFlight 不允许清除 |
| `mdPreviewBridge.showDiagnostics` | Markdown：显示自动预览诊断 | 显示状态、规则、依赖版本、最近结果 |

状态栏只在相关 Markdown 活动时显示“自动预览 / 已暂停 / 编辑豁免 / MPE 不可用”。不默认绑定全局快捷键，不覆盖 MPE 的 Ctrl+Shift+V。编辑命令可放入 editor/title/context 菜单；命令处理器仍需验证参数，不能只依赖 when clause。

诊断原因建议枚举：`DISABLED`、`PAUSED`、`UNTRUSTED`、`NOT_TEXT_TAB`、`UNSUPPORTED_SCHEME`、`OUT_OF_SCOPE`、`DIRTY`、`DIFF_RESOURCE`、`POSITIONED_SELECTION`、`MANUAL_EXEMPT`、`ALREADY_ATTEMPTED`、`STARTUP_BASELINE`、`STALE_ATTEMPT`、`MPE_MISSING`、`MPE_ACTIVATE_FAILED`、`MPE_VIEWTYPE_MISMATCH`、`TARGET_NOT_OBSERVED`、`OPEN_FAILED`、`TIMEOUT_UNCERTAIN`、`CLEANUP_SKIPPED`。

## 10. 依赖、安全与兼容策略

首版将 MPE 作为可检测的可选运行依赖，不在 `extensionDependencies` 中强制安装，便于缺失时仍运行诊断与源码保护。查找 `extensions.getExtension`，核对其 packageJSON 声明，激活失败则停止。静态 manifest 声明不能证明 provider 已运行，必须结合 openWith 结果与 tab 后置检查。

`engines.vscode` 初始候选 `^1.82.0`，是为了与本机 MPE 声明对齐，**尚未构成兼容结论**。P0 若最低版本失败，可以提高首版最低版本并同步 types、CI、README，不得保留虚假支持范围。运行时只用稳定 API，不依赖 `_` 前缀内部命令或 proposed API。

Workspace Trust 使用 `untrustedWorkspaces.supported: 'limited'`，不受信任时保留诊断、暂停等无内容操作，禁止自动和显式委托 MPE 预览。此限制是本桥接的产品安全选择；MPE 自有安全策略仍由 MPE 控制。[Workspace Trust 文档](https://code.visualstudio.com/api/extension-guides/workspace-trust)

不自动调用执行 code chunk、导出、服务器或 AI 翻译命令，不开启脚本执行。不将完整路径和 Markdown 内容发送到网络。桥接自身不加 telemetry；MPE 渲染引用的远程图片等行为不属于桥接可保证完全离线的范围。错误通知每类每窗口只提示一次，避免 focus 变化产生弹窗风暴。

首版针对本地 UI 宿主配置 `extensionKind: ["ui"]`，不提供 browser entry；远程文件 scheme 直接排除。其他系统、远程 UI/Workspace 宿主拓扑和多显示器不是首版验收前提。设置变更只能影响未来候选，不能重置正在执行的保护。

## 11. 测试策略与验收标准

### 11.1 自动化分层

1. 纯规则测试：路径边界、URI、glob、dirty/diff、配置和豁免优先级。
2. 调度与状态测试：可控时钟、可控 Promise；覆盖自发事件、A→B→A、延迟激活、超时后迟到完成、关闭标签、用户输入。
3. VS Code 集成：真实 tabs API、default 与 custom editor 互开、精确关闭；可用测试 provider 复现稳定错误，但不能替代真实 MPE 验收。
4. 真实 MPE 冒烟：固定 0.8.41 制品与 hash；最低 VS Code 候选及当前稳定版分别验证。
5. Codex 真实入口验收：最终必须实际点击聊天中至少两个不同本地文件链接。记录事件与效果，不把模拟 `showTextDocument` 算作真实入口通过。

VS Code 集成测试可采用 `@vscode/test-electron`，在隔离 user-data/extensions 目录运行；依据[官方测试说明](https://code.visualstudio.com/api/working-with-extensions/testing-extension.md)。依赖版本在实施时查询并锁定，文档不虚构未来包版本。

### 11.2 必测矩阵

| 编号 | 场景 | 期望 |
| --- | --- | --- |
| T01 | 范围内 clean a.md 首次成为活动源码 | 发出至多一次 openWith，最终 MPE 渲染 a |
| T02 | 范围外、非 Markdown、非活动后台文档 | 零自动打开/关闭 |
| T03 | 范围内文件从 Explorer / Quick Open 打开 | 与相同条件下 Codex 一致；不伪装来源过滤 |
| T04 | 同 URI 重复事件 100 次，预览触发事件回流 | 不递归，至多一次自动尝试 |
| T05 | 点击 editSource，切别处后回来、保存、关开 | 源码保持，豁免到会话结束或明确清除 |
| T06 | 预览后原生 Reopen With → Text Editor | 保守保留源码；首次原生 reopen 限制有文档 |
| T07 | 源码已 dirty；去抖中输入；激活中输入 | 保留全部未保存内容，无桥接主动关闭 |
| T08 | Git diff 与 file/file diff；同 URI 另组 diff | 不转换已知 diff 涉及的 URI |
| T09 | untitled/git/remote/http/notebook/带 query | 不调用 MPE；输出原因 |
| T10 | 两分屏同 URI，另组有其他 dirty 文件 | 只允许清理捕获源码；其他标签不变 |
| T11 | A→B→A 快切、关掉 A、移动标签组 | 过期任务不操作 B；可能迟到 UI 效果如实记录 |
| T12 | MPE 缺失、disabled、激活抛错、openWith 抛错 | 源码保留，一次提示，无静默内置 fallback |
| T13 | Promise 5s 未结束然后迟到完成 | 不并发新转换，不做过期清理 |
| T14 | 暂停、改配置发生在异步期间 | 未发出命令取消；已发出命令后续清理停止 |
| T15 | 空 include、排除优先、多根重叠、docs/docs2 | 规则精确，无路径前缀误判 |
| T16 | 含空格、中文、#、%、大小写、长路径 | URI 不手工拼接；无误关其他文件 |
| T17 | 源码临时 tab、固定 tab、已存在 MPE tab | 不创建无界重复；固定意图按已测策略处理 |
| T18 | 扩展激活时已有 Markdown、重载窗口 | baseline 不扰动；会话状态按契约清空 |
| T19 | 带行列位置、非空选区、L1C1 | 默认跳过可观察定位；不可观察的限制明确 |
| T20 | 单文件无工作区、额外根 | 未配置不自动处理；配置后按相对根规则匹配 |
| T21 | 无信任工作区；trust 改变 | 未信任不委托预览；授权后等待新活动事件 |
| T22 | 真实链接 a.md、b.md；重复点击同一 URI | 首次合格文件进入 MPE；重复源码按会话保护保留 |
| T23 | MPE 三种 previewMode 与自有自动预览设置 | 冲突可诊断；不出现两方反复抢焦点 |

### 11.3 发布门槛

- 数据保护：T07/T08/T10/T11/T13/T14 全部通过；零内容改写、零自动保存/丢弃、零错误关闭其他标签。
- 核心体验：至少 20 次独立合格文件打开，全部最终显示正确文件的 MPE 内容，无循环；若只通过 tab 类型检查，不能判定渲染验收通过。
- 性能目标：暖态 20 次从活动源码事件到目标 custom tab 可观察的 p95 ≤ 1s；首次激活单独记录，不把渲染时间混入该指标。该目标尚未实测，P0 可按证据修订。
- 可诊断性：每次 skip/失败有原因，用户能在一分钟内找到“编辑源码”“暂停”“诊断”命令。
- 同组清理：若发布“源码自动切换为预览”，必须验证没有残留多余源码标签；否则按降级方案更名并记录偏差。
- 无环境误报：未跑的测试标 `NOT_RUN`；缺少真实 Codex 验收不能写成全链路完成。

## 12. 打包、安装、回滚

TypeScript strict + 轻量打包；运行时将 `vscode` 标记 external。使用锁文件复现依赖；开发 Node 版本与宿主 extension host 的 Node 不混为一谈，目标语法按最低宿主验证。

建议脚本契约：`npm run check`（类型+lint）、`npm run test:unit`、`npm run build`、`npm run test:integration`、`npm run package`（内部使用固定版本 `@vscode/vsce package`）。这些是未来仓库须实现的脚本，不表示本次已执行。

打包前核查 main 指向存在的产物，contributes 命令/配置一致、README 有范围与豁免说明、LICENSE 明确、.vscodeignore 排除测试缓存/日志/本地路径与凭据。用 `vsce ls` 审核实际包含文件，再生成 `.vsix`，记录 SHA-256。依据：[官方发布与 VSIX 打包文档](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)。

在干净配置的 VS Code 中安装 VSIX，安装测试版 MPE，按 T01/T05/T07/T08/T12 冒烟；另在目标用户环境跑真实 Codex 链接。交付 VSIX、源码/锁文件、版本说明与验收报告，不自动发布 Marketplace。

回滚：先 pause 或禁用桥接扩展，再按需卸载。桥接未修改 editor associations/MPE 设置，无需恢复这些配置。用户主动做过的关联配置由用户按记录恢复，不由卸载脚本猜测删除。关闭预览前先正常处理任何用户未保存内容。

## 13. 设计决策与变更控制

| ADR | 决策 | 原因 |
| --- | --- | --- |
| ADR-01 | 按范围处理，不识别 Codex 来源 | 公开事件证据不足 |
| ADR-02 | MPE custom editor 为主通道 | ID 已静态核实，避免依赖活动 editor 的普通预览命令 |
| ADR-03 | 每 URI 每窗口会话一次自动尝试 | 优先防循环与编辑意图 |
| ADR-04 | dirty/diff/非 file/未知 input 为硬保护 | 不扩大未验证行为 |
| ADR-05 | 定向关闭源码须真实实验过关 | openWith 不应被误当成原位替换保证 |
| ADR-06 | 超时不释放未完成命令的执行槽 | 防止不可取消的迟到请求叠加 |
| ADR-07 | 暂不管理 editor associations | 避免与 MPE 原生设置反复覆盖 |

后续新增需求必须包含：用户收益、是否依赖未公开信息、对不变量的影响、测试成本、是否能用配置满足。优先裁剪远程、锚点精确映射、自动设置迁移等非核心项；任何涉及 dirty 关闭、来源识别、自动保存的新方案都不能作为“顺便优化”合入。

首版完成定义以配套计划中的证据门槛为准。静态核实完成、代码完成、模拟集成通过、真实 MPE 通过、真实 Codex 入口通过是五种不同状态，报告中必须分开。
