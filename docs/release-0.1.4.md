# 0.1.4：中英介绍与界面本地化

## 交付内容

- README 为中英双语，顶部通过页面内锚点跳转，不依赖私有 GitHub 文档。
- manifest 使用 `package.nls.json` 提供默认英文，`package.nls.zh-cn.json` / `package.nls.zh-tw.json` 提供简体/繁体中文。
- 运行时使用 VS Code 自带 `vscode.l10n.t`，覆盖状态栏、提示、跳过原因说明和配置错误。其他显示语言回退英文。
- 命令 ID、设置键和机器可读诊断原因代码保持稳定。语言随 VS Code 显示语言生效。
- 打包白名单包含三份 manifest 语言文件和两份运行时翻译文件；逐项检查文件存在，避免遗漏翻译。

## 验证

- check / build / package PASS；73项单元测试 PASS（包含翻译覆盖与占位符检查）。
- VS Code 1.148.0 / 1.82.0 各18项行为集成测试 PASS。
- 当前版从最终 VSIX 隔离安装，分别在 en、zh-cn、zh-tw、fr 实际宿主中验证命令标题、运行提示和配置错误：全部 PASS。fr 宿主正确回退英文。
- 最低版 1.82.0 的 zh-cn 宿主同样从最终 VSIX 验证通过。
- 当前版 VSIX 安装行为冒烟 PASS：自动预览及清理、编辑豁免、dirty/diff、禁用回滚、依赖设置不变。

语言测试通过 CLI 在隔离环境安装官方语言包；实测仅安装后第一次启动仍为英文，因为桌面启动才生成 `languagepacks.json`。测试 runner 因此先启动一个初始化宿主，再启动指定语言的验证宿主。每次断言实际 `vscode.env.language`，不把英文环境当作中文通过。初始化失败记录仅用于测试环境排查。

证据：`artifacts/release-0.1.4-*.log`、`artifacts/locale-<version>-<locale>.json`、`artifacts/integration-<version>.json`、`artifacts/installed-1.148.0.json`。0.1.3 相关报告保存在 `artifacts/0.1.3/`。

复现：先 `npm run package`，再设置 `BRIDGE_TEST_LOCALE=en|zh-cn|zh-tw|fr` 并运行 `node scripts/integration.mjs locale`。中文/法语首次安装测试语言包需要访问 Marketplace；不更改日常用户显示语言或安装其语言包。

## 安装包

`artifacts/markdown-auto-preview-bridge-0.1.4.vsix`，38,854 bytes。

SHA-256：`2ef2250b1f243606879e1365a9c26b4ecfe5ee08e14289732d0c6d4a160307c2`。
