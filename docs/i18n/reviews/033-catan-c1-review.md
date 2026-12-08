# Catan C1 棋盘与 HUD 双人审查

2026-12-04 补做。范围是提交 `be0db01`（底栏、玩家与银行栏、地图摆放提示、强盗放置提示、卡面、计时器）。
两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞（low）。

A 用 Playwright 驱动的 Edge 检查了全部 `hud-*` 场景，以及 `simultaneous-victory-result`、`mid-game`、
`waiting-discard`、`discard`、`city-upgrade`、`road-building-last-space` 和 `timer-long-name`。
座位 0 和 1 在三语 1440×900 下检查，en 与 zh-TW 另查 360×740 和 568×320。
各种禁用原因、地图目标名称、四种强盗非法放置提示均已三语显示，窄屏没有溢出。
计时器的「同步中」「约」两种状态没有场景能触发，观战者底栏没有检查。读屏结论来自 Playwright 无障碍树，未用 NVDA 实测。

## 程序问题

| 项目 | 来源 | 现状 | 建议 |
| --- | --- | --- | --- |
| 1. 手机强盗提醒（A） | [chromeTheme.css](../../../platform/web/src/components/game/chromeTheme.css#L2825) | 宽度小于 768px 时，CSS 用 `content: '拖动强盗'` 盖住 `status.dragRobber`，en 和 zh-TW 都显示简中 | 新增 `status.dragRobberShort`：拖动强盗 / 拖動強盜 / Move robber，用元素或 `attr()` 显示 |
| 2. 英文胜利点单复数（A） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L90) `intel.playerAria`、`playerAriaCurrent` | `玩家2, 1 victory points` | 拆 `_one` / `_other`，传 `count`：`{{name}}, {{count}} victory point` / `… victory points`。中文不变 |
| 3. 计时器单位（A） | [IntelRail.jsx](../../../games/catan/frontend/components/hud/IntelRail.jsx#L218) `fmtCountdown` | 中文显示「暫停 25s」 | 新增 `timer.seconds`：{{s}} 秒 / {{s}} 秒 / {{s}}s。分:秒格式不变 |

## 读屏

| 项目 | 来源 | 现状 | 建议 |
| --- | --- | --- | --- |
| 4. 栏位标签读不到（A） | [IntelRail.jsx](../../../games/catan/frontend/components/hud/IntelRail.jsx#L201)、`IntelStat`、建筑计数、[ResChip.jsx](../../../games/catan/frontend/components/hud/ResChip.jsx#L18)、[BottomDock.jsx](../../../games/catan/frontend/components/hud/BottomDock.jsx#L250) `dock.bankStock` | `aria-label` 放在没有 role 的 `div` 上，读屏只读出「VP 4 (+1) 11 2 2 0 3 1 1」 | 加 `role="img"`，让已有的 `intel.stat`、`intel.built*` 生效。手牌资源新增 `dock.resourceCount`：{{resource}}：{{count}} 张 / {{resource}}：{{count}} 張 / {{resource}}: {{count}} |
| 5. 隐藏胜利点（A） | [IntelRail.jsx](../../../games/catan/frontend/components/hud/IntelRail.jsx#L351) | 「(+1)」没有说明 | 新增 `intel.hiddenVp`（复数）：另有 {{count}} 张胜利点卡，只有你看得到 / 另有 {{count}} 張勝利點卡，只有你看得到 / Plus {{count}} Victory Point card(s) only you can see，用作悬停与读屏 |
| 6. 骰子按钮名称（A） | [BottomDock.jsx](../../../games/catan/frontend/components/hud/BottomDock.jsx#L466) | 没有 `aria-label`，读屏把禁用原因当作名称（`You can’t roll now`），掷出的点数也不读 | `aria-label` 用已有的 `dock.dice`，原因继续放在 `aria-describedby` |
| 7. 建造卡剩余数（A） | `ActionCardShell`（[BottomDock.jsx](../../../games/catan/frontend/components/hud/BottomDock.jsx#L516)） | 读屏只读「Road」，悬停是「Road — 13/15」 | 新增 `dock.piecesLeft`：剩余 {{count}}/{{max}} / 剩下 {{count}}/{{max}} / {{count}} of {{max}} left，悬停和读屏共用 |

## 文案

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 8. 发展卡提示重复（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L60) `reason.vpCard` | 胜利点卡 — 自动计入胜利点，无需打出 | 自动计入胜利点，无需打出 |
| 8 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L60) | 勝利點卡 — 自動計入勝利點，不用打出 | 自動計入勝利點，不用打出 |
| 8 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L62) | Victory Point card — counts automatically, no need to play it | Counts automatically, no need to play it |
| 8 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L64) `reason.devBoughtThisTurn` | Bought this turn — you can play it next turn | Bought this turn, playable next turn |
| 9. 简中标点（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L99) `intel.stat`、`statBonusAria` | {{label}}: {{value}} / {{stat}}, {{bonus}} +2 VP | {{label}}：{{value}} / {{stat}}，{{bonus}} +2 VP |
| 10. 打出（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L63) `reason.devWrongPhase`、`playDev` | 此阶段不能出 / 出 {{card}} | 此阶段不能打出 / 打出{{card}} |
| 10 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L64) `playDev` | 打出 {{card}} | 打出{{card}} |
| 11. 资源卡（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L93) `intel.resourceCards` | 资源牌 | 资源卡 |
| 12. 偷牌（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L114) `status.chooseSteal` | 选择偷取对象 | 选择偷牌对象 |
| 13. 英文弃牌数（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L111) `status.mustDiscard` | Discard {{count}} | Discard {{count}} card / Discard {{count}} cards（`_one` / `_other`） |
| 14. 简中空格（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L39) `dock.devCardAria` | {{card}}，{{count}}张，{{reason}} | {{card}}，{{count}} 张，{{reason}} |
| 15. 括号（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L116) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L116) `status.freeRoads` | 免费道路 ({{done}}/{{total}}) | 免费道路（{{done}}/{{total}}）/ 免費道路（{{done}}/{{total}}） |
| 16. 句号（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L120) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L120) `timer.syncingTitle` | 正在同步服务器时间，显示可能有误差 | 句末加「。」，与英文两句的句号一致 |
| 17. 中文的 VP（A+B） | [IntelRail.jsx](../../../games/catan/frontend/components/hud/IntelRail.jsx#L346) 徽章、`intel.statBonusTitle` / `statBonusAria` | 中文界面显示「VP」，读屏会念英文字母 | 读屏文字改用「+2 胜利点 / +2 勝利點」。徽章空间小，可保留 VP 但改为词条 `intel.vpShort`，或中文改为「分」 |

说明：

- 第 10–12 项改的是 C1 之前就有的简中措辞。全文其他地方都用「打出」「资源卡」「偷牌」。
- 第 13 项：「Discard 4」可能被理解成弃掉 4 号牌。中文已写「需弃 4 张」。
- 第 8 项：提示在 `dock.actionTitle` 里会接在卡名后面，现在读成「胜利点 — 胜利点卡 — …」。

## 不在本批

- 每个 `hud-*` 场景的系统记录「主阶段 — 建造 / 交易 / 买卡 / 结束回合」在 en 和 zh-TW 都显示简中。留给错误与记录批（036）核对。
- 弃牌面板的读屏名称是「選擇要棄的牌已選資源」，两个标签直接相连。留给 C2（034）核对。
- 部分开发场景的记录和玩家名是简中，例如「你」「银行总共只剩 1 木 …」。它们只是场景数据。

## 用户决定

2026-12-04 用户确认全部采用。第 17 项选择：读屏文字改为「胜利点 / 勝利點 / victory points」，
徽章和悬停仍显示 VP。修订已接入：

- 第 1 项：`data-catan-robber-reminder` 带上 `status.dragRobberShort`，CSS 用 `attr()` 显示。
- 第 2、5、13 项：英文改用 `_one` / `_other`。玩家组名称、胜利点徽章和隐藏胜利点都传 `count`。
- 第 3 项：`fmtCountdown` 读 `timer.seconds`，中文显示「28 秒」。
- 第 4、5、17 项：玩家栏统计、建筑计数、银行牌面、胜利点徽章和「(+1)」加 `role="img"`，
  手牌资源用 `dock.resourceCount`，观战者的银行容器加 `role="group"`。
- 第 6 项：骰子按钮名称是「骰子：4 和 5」，未掷骰时是 `dock.diceIdle`。
- 第 7 项：建造卡的悬停和读屏共用 `dock.piecesLeft`，例如「道路：剩余 13/15」。
- 第 10 项另把简中「本回合已出过」「下回合才能出」统一为「打出」。
- 英文 `statBonusAria` 同样改为 `+2 victory points`。
- 同步更新 `ui.test.js` 与 `BottomDock.test.js` 的旧文案断言。`npm test`（3079 项）和零警告 lint 通过。
- 三语前后对照见 `.browser-check/catan-c1-review/index.html`，包括截图和读屏文字。
