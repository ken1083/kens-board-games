# 七款游戏的快捷键说明

三语草稿，待确认。涵盖每款游戏的操作名称、按键、触发条件、面板关闭说明，以及
Catan 的地图键盘和鼠标／触控操作。共用的「快捷键何时暂停」继续使用已有三语词条。

[逐项草稿](../../platform/web/i18n-review/game-shortcuts/copy-draft.mjs)以现有
`KeyBindingsContent.jsx` 行号索引。预览同时显示原按键和三种语言。简中以现有
说明为基础，修正寻宝之战的 Shift + Tab 方向，并整理混用的中英标题和动作名称。
英文沿用房间面板已确认的 `Shortcuts`，Catan 使用已确认的「村庄／村莊／Settlement」。

启动本地预览后，运行 `node platform/web/i18n-review/game-shortcuts/browser-draft.mjs`。
浏览器用现有组件渲染草稿，检查每组按键和说明。截图和源码行号写入
`.browser-check/game-shortcuts-draft/index.html`。
