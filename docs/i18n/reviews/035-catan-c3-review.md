# Catan C3 终局统计双人审查

2026-12-04 补做。范围是提交 `67df7ba`：终局统计面板 `EndGameStats`（胜者标题、各页签的统计表、
骰子分布图）。两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞（low）。

A 用 Playwright 驱动的 Edge 检查了 `end-game`、`knight-victory-stat`、`simultaneous-victory-result`
等终局场景，三语各页签都切换过。面板没有残留的未翻译文字，英文复数正确。
读屏结论来自 Chromium 无障碍树。

## 读屏与程序问题

| 项目 | 来源 | 现状 | 建议 |
| --- | --- | --- | --- |
| 1. 图标表头没有名称（A） | [EndGameStats.jsx](../../../games/catan/frontend/components/hud/EndGameStats.jsx#L442) `DevGlyph`、`DevBackGlyph`（#L453）、`ResHeaderCell`（#L631） | 只有 `title`，读屏读不到列名 | 外层加 `role="img"`，`aria-label` 与 `title` 相同，内部图形加 `aria-hidden` |
| 2. 符号被读出（A） | `FlowArrow`（#L464）、`BlockedGlyph`（#L489） | 读成「▲」「▼」「✕」 | 符号加 `aria-hidden` |
| 3. 页签没有选中状态（A） | 页签按钮（#L133–139） | 只有视觉上的选中 | 加 `aria-pressed`，与 C2 交易页签一致 |
| 4. 骰子分布读成一串数字（A） | `DiceHistogram`（#L555） | 读成「2 3 4 … 1 0 3 …」，分不清点数和次数 | 每根柱加名称。新增 `stats.diceBarAria`：{{value}} 点：{{count}} 次 / {{value}} 點：{{count}} 次 / 英文 `_one` “{{value}}: {{count}} roll”、`_other` “{{value}}: {{count}} rolls” |
| 5. 不能滚动也说「可横向滚动」（A） | 滚动区（#L95）`stats.scrollRegion` | 表格没有溢出时也读「可横向滚动」，并多一个 Tab 停留点 | 只在内容确实溢出时加这个名称和 `tabIndex` |
| 6. 标题头像和奖杯被读出（A） | 胜者标题（#L169–175） | 头像首字和奖杯符号混进标题 | 加 `aria-hidden` |
| 7. 最大军团只靠下划线（A） | 骑士列（#L344） | 只有视觉下划线，读屏和悬停都不知道是谁 | 加 `title` 和 `aria-label`，用已有的 `intel.largestArmy` |

## 文案

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 8. 半角括号（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L274) / 繁中 `stats.diceRolls` | (共 {{count}} 次) | （共 {{count}} 次） |
| 9. 骑士列名（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L300) / 繁中 `stats.col.knights` | 出骑士 / 出騎士 | 打出的骑士卡 / 打出的騎士卡（与同组 `played` 一致） |
| 10. 中文混用 VP（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L285) / 繁中 `stats.col.devCardVp` | 发展卡 VP | 胜利点卡 / 勝利點卡（与英文 Victory Point cards 一致） |
| 11. 英文多名胜者（A） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L275) `stats.nameSeparator` | You, 玩家2 win | 用 `Intl.ListFormat`（conjunction）连接：You and 玩家2 win。中文保留「、」 |
| 12. 斜线（B，可选） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L298) / 繁中 `stats.col.tradeBank` | 与银行/港口交易次数 | 与银行或港口交易次数（与英文 Bank or port 一致） |

说明：第 9 项 A 建议「打出骑士」，B 建议「打出的骑士卡」。合并时采用 B，因为同组列名都用「打出的…卡」。
第 10 项 A 认为可保留 VP。C1 中用户只在徽章上保留 VP，所以这里按 B 去掉。

## 不在本批

- `knight-victory-stat` 场景的种子记录只有简中，并写作「最大军团」，留给错误与记录批（036）。
- 终局聊天「游戏结束！」（[devScenarios.js](../../../games/catan/frontend/devScenarios.js#L1094)）三种语言都显示简中，属于场景数据，同样留给 036。
- 英文开局记录 “The game is about to start. Setup round 1 comes first” 没有句号。规则书审查 037 已决定 Catan 记录不加句号，不再改。

## 用户决定

2026-12-04 用户确认全部采用，修订已接入：

- 第 1 项：`DevGlyph`、`DevBackGlyph`、`ResHeaderCell` 加 `role="img"` 和与悬停相同的 `aria-label`，例如表头读作「胜利点卡」「木材」。
- 第 2、6 项：▲ ▼ ✕ 和标题头像（含 🏆）加 `aria-hidden`。
- 第 3 项：页签加 `aria-pressed`。
- 第 4 项：新增 `stats.diceBarAria`，每根柱读作「8 点：7 次」/ “8: 7 rolls”。
- 第 5 项：`TableScroller` 用已有的溢出检测记下能否滚动。只有能滚动时才加 `role="region"`、「可横向滚动」名称和 `tabIndex`。
  1440 宽时不再出现，360 宽时仍有。
- 第 7 项：最大军团的骑士格加悬停 `intel.largestArmy`，读屏读作「3（最大军队）」。
- 第 11 项：没有用 `Intl.ListFormat`，因为中文要保留「、」，而它会输出「和」。改为新增 `stats.nameLastSeparator`：
  英文 “ and ”，中文「、」。两人读作 “You and 玩家2 win”，三人读作 “A, B and C”。
- 其余文案按上表修改。`EndGameStats.test.js` 的期望同步为 “Winners: Alice and Bob”，并检查骰子柱名称和页签选中状态。
- `npm test`（3080 项）和零警告 lint 通过。三语前后对照见 `.browser-check/catan-c3-review/index.html`。

同日追加：玩家名称原来总读作「玩家名称：{{name}}，可横向滚动」，名字不长时也这样读。用户确认修改：

- `trade.playerNameAria`、`trade.proposerAria` 去掉「可横向滚动」，只保留「玩家名称：{{name}}」「提议者：{{name}}」。
- 新增 `useHorizontalOverflow`，终局统计和交易面板的玩家名称共用。名字确实溢出时才加 `tabIndex` 和 `stats.scrollRegion` 后缀。
  例如终局统计里「玩家3」读作「玩家名称：玩家3」，被截断的「WWWWWWWWWWWWWWW」读作「玩家名称：WWWWWWWWWWWWWWW，可横向滚动」。
- `EndGamePlayerName` 加 `role="group"`，名称不溢出时标签仍然有效。
