# 七款游戏的快捷键说明

三语文案已获确认并接入游戏页面。涵盖每款游戏的操作名称、按键、触发条件、面板关闭说明，以及
Catan 的地图键盘和鼠标 / 触控操作。共用的「快捷键何时暂停」继续使用已有三语词条。

编辑 `platform/web/src/i18n/locales/<locale>/shortcuts.json` 中的对应词条。
各游戏的 `KeyBindingsContent.jsx` 定义键位、顺序和分组。相同行为使用同一个
`shared` 词条，例如七款游戏的 `O`。Battle Line 的两行 `Space` 分别说明普通
选择和打出 Scout 后的抽牌阶段。Catan 资源图标的悬浮提示和读屏名称来自
`games:glyphs`。

启动本地预览后，运行 `node platform/web/i18n-review/game-shortcuts/browser-check.mjs`。
脚本通过 More 进入实际快捷键面板，检查词条、键位、排版和图标名称。42 张三语截图和
逐项编辑行号写入 `.browser-check/game-shortcuts-applied/index.html`。表格同时标出
组件入口及每种语言的 JSON 文件和行号。

七款游戏都按[界面文案规范](../../copy-style.md#快捷键)写动作、焦点位置和例外。
面板使用靠上的按键和靠左的正文。覆盖范围和文案质量复审后，七款游戏新增共用的
个人设置 `S` 说明。Battle Line 补充 Scout 的选牌上限和牌库间分配规则。
说明里的控件引用按实际标签或动作撰写。
参考 [GitHub 快捷键文档](https://docs.github.com/en/get-started/accessibility/keyboard-shortcuts)
与 [GOV.UK 内容结构指南](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/)。
