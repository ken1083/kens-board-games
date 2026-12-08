# 对局公共界面第一批 · 规则阅读器

已接入正式页面。适用于七款游戏的菜单和对局内规则面板。范围是共享阅读器及其 GameHub
入口。章节标题、示例正文、PDF 的游戏专属副标题和来源正文随各游戏规则翻译。
快捷键说明、聊天正文、房间面板和异常反馈另列一批。

| 位置与现有源码 | 简中 | 繁中 | English |
| --- | --- | --- | --- |
| [目录按钮和读屏名称](../../../platform/web/src/components/game/RulesContent.jsx#L78) | 规则目录 | 規則目錄 | Contents |
| [PDF 入口](../../../platform/web/src/components/game/RulesContent.jsx#L69) | 原版规则书（PDF） | 原版規則書（PDF） | Original rulebook (PDF) |
| [PDF 下方说明](../../../platform/web/src/components/game/RulesContent.jsx#L71) | 若规则书与本站说明不同，以本站说明为准。 | 若規則書與本站說明不同，以本站說明為準。 | If the rulebook differs from these rules, follow the rules on this site. |
| [注意框](../../../platform/web/src/components/game/RulesContent.jsx#L24) | 注意 | 注意 | Note |
| [示例框](../../../platform/web/src/components/game/RulesContent.jsx#L30) | 示例 | 範例 | Example |
| [来源区标题](../../../platform/web/src/components/game/RulesContent.jsx#L117) | 游戏来源 | 遊戲來源 | Game credits |
| [无规则的空状态](../../../platform/web/src/components/game/RulesContent.jsx#L39) | 暂无规则说明。 | 目前沒有規則說明。 | No rules available. |
| [规则滚动区的读屏名称](../../../platform/web/src/components/game/RulesPanel.jsx#L12) | 游戏规则正文 | 遊戲規則內文 | Game rules |
| [桌面栏标题](../../../platform/web/src/components/game/GameHub.jsx#L226) | 聊天／游戏规则 | 聊天／遊戲規則 | Chat / Game rules |
| [手机页签](../../../platform/web/src/components/game/GameHub.jsx#L315) | 聊天／规则 | 聊天／規則 | Chat / Rules |
| [侧栏展开与收起](../../../platform/web/src/components/game/GameHub.jsx#L218) | 展开游戏中心／收起游戏中心 | 展開遊戲中心／收合遊戲中心 | Expand game hub / Collapse game hub |
| [侧栏切换标签](../../../platform/web/src/components/game/GameHub.jsx#L233) | 切换到聊天／切换到规则 | 切換至聊天／切換至規則 | Switch to chat / Switch to rules |
| [收起侧栏时的两个按钮](../../../platform/web/src/components/game/GameHub.jsx#L254) | 打开聊天／打开规则 | 開啟聊天／開啟規則 | Open chat / Open rules |
| [手机入口、对话框名称和关闭按钮](../../../platform/web/src/components/game/GameHub.jsx#L295) | 打开聊天和规则／聊天和规则／关闭聊天和规则 | 開啟聊天與規則／聊天與規則／關閉聊天與規則 | Open chat and rules / Chat and rules / Close chat and rules |

表格中的斜线分隔同一行的多个控件，各控件独立显示。目录仍显示章节数。
手机关闭按钮用元素引用定位焦点，顶栏和 Catan 专用入口共用同一个读屏词条。

运行 `node platform/web/i18n-review/rules-shell/browser-check.mjs` 验证七款游戏
的菜单和冻结对局。脚本同时检查桌面收起与展开、切语言时的章节选中状态、手机面板
关闭后焦点回到入口，以及通过浏览器夹具触发的三语空状态。截图与正式词典行号见
`.browser-check/rules-shell-applied/index.html`。表格中保留原草稿对应的源码位置。
