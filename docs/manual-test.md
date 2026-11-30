# 手工验收清单

仅在隔离 VS Code 配置中测试。自动脚本可生成目录；不要用真实用户文件做 dirty/失败实验。
本表是待执行步骤，不是通过记录。测试编号严格沿用设计文档 T01—T23。

## macOS 回归

- 使用本地桌面版 VS Code，确认 MPE 已启用、工作区可信；命令面板快捷键为 `Cmd+Shift+P`。
- 等待扩展激活后新打开 Markdown 文件，确认自动进入 MPE；启动时恢复的源码标签仍应保留。
- 对启动时已打开的源码执行“Markdown：立即用 MPE 预览”，确认不再返回 `UNSUPPORTED_HOST`。
- 将额外目录配置为 `file:///Users/用户名/文档目录`，验证目录范围和中文、空格、`#`、`%` 文件名（URI 中特殊字符需编码）。
- 执行下述数据保护和真实渲染检查；远程窗口及网页版仍不支持，不应绕过宿主保护。
- `npm run test:integration` 默认使用 `/Applications/Visual Studio Code.app` 与用户目录下的 MPE 0.8.41；不同安装位置可设置 `VSCODE_EXECUTABLE_PATH`、`MPE_EXTENSION_PATH`。

## 真实 MPE 渲染 / T01、T17、T23

1. MPE 0.8.41；记录 VS Code、有效 previewMode、MPE 自动预览设置和 editorAssociations。
2. 开启桥接，先不要打开 fixtures，确保扩展已激活；复制 `test/fixtures` 到隔离工作区。
3. 打开 `outputs/basic.md`：应见 **A：蓝色海洋**、中文、海洋 42 的表格、JS 代码、蓝色方块和公式。
4. 打开 `outputs/second.md`：应见 **B：橙色山峰**、山峰 99、Python 代码、橙色圆形和不同公式。
5. 对 Single Preview / Multiple Previews / Previews Only 分别重载新会话后测试；记录冲突和设置前后值。
6. 临时/固定标签、已有 MPE tab、MPE 自有返回源码命令、原生 Reopen With 分别测试。首次原生 reopen 无可靠来源证据。
7. 至少 20 个独立文件逐个看内容是否正确，不只看标签标题。暖态 custom-tab p95 与可见渲染耗时分开计时。

## 真实 Codex / T22

记录所用客户端表面（桌面外部打开或 VS Code 内扩展）。

- 在真实聊天中生成两个可点击本地链接，分别指向隔离工作区 `outputs/basic.md`、`outputs/second.md`。
- 前置：扩展已激活、可信、本地、clean、范围匹配、非启动 baseline / 豁免；必要时先重载再开其他文件。
- 点击 A、再点击 B，记录实际进入的应用、源码→custom tab→正确内容；确认其他标签未被关闭。
- 重复 A：如果进入源码，应按会话保护保留源码；显式“立即预览”可再次阅读。
- 运行编辑命令后，切换、保存、关开、分屏仍保留源码。
- 对照 Explorer / Quick Open，确认同范围行为一致。
- 测试非起点行列、非空选区、L1C1；记录不可观察锚点限制。

如果链接未进入 VS Code，记录宿主外路由阻断，不通过调 debounce 伪装修复。

## 数据保护 / T07、T08、T10、T11、T13、T14

- dirty 源码：记下 buffer 内容，尝试自动/显式预览，内容必须保留，不自动保存。
- 去抖/激活/打开期间输入、快速 A→B→A、关闭/移动标签、另组同名不同 URI。
- 同 URI 多组，另一文件 dirty；只能清理捕获的 clean 源码。
- Git diff、file/file diff、另组 diff；不能打开 MPE。
- 暂停、修改范围、编辑命令使旧操作失效。已发出操作仍可能迟到聚焦，但不能继续清理。
- Promise 超时由单元可控 adapter 验证；真实 MPE 冷启动超过 5 秒时另记真实日志，恢复不能取消尚未结束的操作。

## 可用性与回滚

- 一分钟内能找到编辑、暂停、诊断；诊断有准确 skip reason，info 不显示完整 URI。
- 禁用/卸载桥接后正常打开源码，设置未被桥接改写。
- 不可信工作区、依赖缺失、额外根、无工作区、中文空格/#/% 路径。
- 核对 fixture 磁盘 hash 和未保存 buffer；只核对磁盘不够。

记录格式：日期 / 宿主版本 / MPE 版本及 hash / T 编号 / 前置 / 步骤 / 实际结果 / 截图或日志 / PASS、FAIL、NOT_RUN。
