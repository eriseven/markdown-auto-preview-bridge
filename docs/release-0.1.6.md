# 0.1.6：macOS 支持修复

## 发布信息

- 扩展 ID：`eriseven.markdown-auto-preview-bridge`。
- 版本：0.1.6；日期：2026-11-30。
- 市场地址：https://marketplace.visualstudio.com/items?itemName=eriseven.markdown-auto-preview-bridge
- 用户明确要求发布，通过已登录的 `eriseven` 发布者管理页面执行 Update 并上传 VSIX。
- 上传后页面显示 `Public`、`Verifying 0.1.6` 以及 `It's live!` 提示；此时仅确认提交成功，尚不能把提示视为平台验证已完成。

## 变更

- 解除仅允许 Windows 的宿主限制，支持 macOS 本地桌面版 VS Code。
- 额外预览目录支持 macOS 的 POSIX 文件 URI；继续保留本地、可信、无未保存修改等保护。
- 更新说明及简繁中文诊断，补充平台和路径回归测试，修复 macOS 测试启动脚本兼容问题。

## 验证

- 0.1.6：79 项单元测试 PASS；静态检查、构建、VSIX 打包及 payload 清单检查 PASS。
- macOS 集成测试未完成，只确认首项通过（含本地宿主支持断言）；不声称真实 MPE 渲染和完整集成验收通过。详情见 `docs/fix-macos.md`。

## 发布制品

- 文件：`artifacts/markdown-auto-preview-bridge-0.1.6.vsix`。
- 大小：53,497 bytes。
- SHA-256：`a2e637d2cdebc35c1710af394bb9900e3172604627559a27356ba37ed5ac8428`。
