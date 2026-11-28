# 0.1.3：新安装默认值与精简说明

根据用户要求，将当前阅读配置作为新安装默认值，debug 日志除外：

| 设置 | 默认值 |
| --- | --- |
| enabled | true |
| include | `**/*.md`、`**/*.markdown` |
| exclude | `**/node_modules/**`、`**/.git/**` |
| additionalRoots | 空数组 |
| skipNonDefaultSelection | false |
| previewOnReopen | true |
| logLevel | info |

manifest 与运行时默认值已同步；现有用户/工作区的显式设置优先。README 改为面向用户的简明说明，完整配置与开发参考保留于 `technical-reference.md`。

验证：check、build、71项单元测试 PASS；VS Code 1.148.0 / 1.82.0 各18项集成 PASS。重复打开场景直接使用隔离配置的默认值，覆盖 MD → JSON → 同一 MD 再打开两次。可选的定位保护与窄范围通过显式设置单独验证。当前版干净 VSIX 安装冒烟 PASS。

证据：`artifacts/release-0.1.3-*.log`、`artifacts/integration-<version>.json`、`artifacts/installed-1.148.0.json`。0.1.2 对应报告归档到 `artifacts/0.1.2/`。

安装包：`artifacts/markdown-auto-preview-bridge-0.1.3.vsix`，30,217 bytes。

SHA-256：`f449d96851504765b8589cfacfee3b67d67c4459bcc7aee581fa269e46b7eed3`。
