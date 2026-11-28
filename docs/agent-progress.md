# 开发进度

| 任务 | 状态 | 文件 / 验证 | 证据与下一步 |
| --- | --- | --- | --- |
| P0-01 | PASS | 本机 CLI、MPE manifest/入口 SHA-256；两份 fixture | VS Code 1.148.0 x64、MPE 0.8.41；hash 与设计一致，无适用 AGENTS.md |
| P0-02/03/04 | PASS | npm run test:p0；VSCODE_TEST_VERSION=1.82.0 npm run test:p0 | 两版本均 8 个主通道实验通过；真实入口点击、竞态交互仍单列待验收 |
| P0-05 | PASS | docs/scope.md、decisions.md | G0-A；最低 1.82.0 公共接口实验通过 |
| P1 | PASS | check、test:unit、build | 24 纯规则测试通过；此时尚未接自动 openWith |
| P2 | PASS | scheduler.ts、scheduler.test.ts | 100 重复事件、A→B→A、latest pending、两阶段迟到 fulfill/reject、暂停/配置/编辑/选择/dispose 均通过 |
| P3 | PASS | adapters/mpe.ts、vscodeSnapshot.ts、真实集成 | 两版本同组正确 URI、分屏定向清理、dirty/diff、已有目标通过；清理与输入的原子竞态仍是公开 API 限制 |
| P4 | PASS | commands.ts、diagnostics.ts、manifest | 六命令、编辑前豁免、参数拒绝、配置、状态栏、脱敏输出；缺失 MPE 与真实不可信工作区通过 |
| P5-01 | PASS | ci→check→test:unit→build→两版 integration | 最终 57 单元测试、每版 15 集成测试通过；含额外根/盘符回归 |
| P5-02 | PASS | artifacts/render-*.png；visual-review.json | 两版A/B + 当前版三模式六文件 + 另外20个唯一编号文件的正文、表格、代码、图片、公式全部截图核对正确；冷态早期空白保留记录，依赖自身自动功能冲突组合仍单列 |
| P5-03 | BLOCKED | docs/manual-test.md | 缺少用户真实 Codex 入口点击与客户端表面证据；可先交付本地验证包 |
| P5-04 | PASS | 两版 20 文件 custom-tab 采样、buffer/hash 检查 | p95 最低版195ms、当前版202ms；dirty buffer 保留与 fixture hash 不变；人工竞态仍见未验证表 |
| P6-01/02 | PASS | README、LICENSE、THIRD_PARTY_NOTICES、vsce ls/package | 六项扩展 payload；无测试目录、日志或本机配置 |
| P6-03 | PASS | scripts/integration.mjs installed；uninstall-report.json | 最终包两版干净安装、A/B 自动与编辑、dirty/diff、enabled=false 回滚、设置不变通过；隔离 CLI 卸载桥接后 MPE 仍在 |

开发机 Node v22.17.0 / npm 10.9.2。原设计与计划保留为历史基线，不将其中预期改写成结果。

## 已处理实验差异

- 1.82.0 一次 diff 快照中 activeTextEditor 指向另一组内嵌编辑器：安全跳过是正确结果，测试按有序规则核对，未放宽实现。
- test-electron 3.1.0 会无条件添加 `--disable-workspace-trust`，初次 untrusted 环境断言失败。受限模式改用官方 Extension Host CLI 参数直接启动（相同隔离目录），已证实 `workspace.isTrusted=false`，自动/显式均被阻止。
- 两次独立冷态截图：A 在目标出现后 1.8 秒未显示内容；下一次冷启动六秒观察窗口内正确显示。未把六秒当作精确渲染时间，也未调整桥接预算掩盖此现象。
