# 0.1.5：首次 Marketplace 发布

## 发布信息

- 发布者：`eriseven`。
- 扩展 ID：`eriseven.markdown-auto-preview-bridge`。
- 版本：0.1.5。
- 市场地址：https://marketplace.visualstudio.com/items?itemName=eriseven.markdown-auto-preview-bridge
- 原创 PNG 图标通过 `scripts/build-icon.ps1` 生成；补充源码、反馈、主页、关键字和市场横幅信息。
- README 更新为市场安装流程，并说明从 `local-md-preview-bridge` 本地测试版迁移时需禁用或卸载旧版。

## 验证

- 73项单元测试 PASS；check / build / package PASS。
- VS Code 1.148.0 和 1.82.0 各18项行为集成测试 PASS。
- 新扩展 ID 的当前版干净 VSIX 安装冒烟 PASS。
- 新扩展 ID 的当前版简体中文宿主：命令、运行提示及配置错误翻译 PASS。
- 证据：`artifacts/release-0.1.5-*.log`、对应集成/安装/语言 JSON 报告。旧0.1.4报告归档于 `artifacts/0.1.4/`。

## 制品

- `artifacts/markdown-auto-preview-bridge-0.1.5.vsix`，53,408 bytes。
- SHA-256：`3628ddfa10da6426b58fb5aaf4bf2bd4401ee5a7cbd670b0aeb58492d55b45ad`。
- 发布包包含12项扩展 payload，含图标及全部翻译文件。

## 提交状态

用户已明确确认公开发布。已通过发布者管理页面上传最终 VSIX，页面出现 `Markdown Auto Preview Bridge / 0.1.5 / Public / Verifying`。此处记录提交成功，平台验证结果另行补充。
