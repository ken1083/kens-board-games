# Battle Line 牌耗尽结算与结果分析双人审查

2026-12-04 补做。范围是提交 `e154271`（牌耗尽时结算旗帜）和 `35f2835`（结果弹窗分析）。
两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞（low）。

A 用 Playwright 驱动的 Edge 浏览器检查了 `exhaustion-win`、`exhaustion-draw`、
`endgame-winner`、`endgame-fifth-flag`、`endgame-draw`、`endgame-claim-proof`
和局内规则「牌已耗尽」一章。桌面用 1440×900 检查三语，en 与 zh-TW 另查 360×740 和 568×320。
结果弹窗的标题、页签、旗帜读屏名称、各类裁定说明、证明开关和泥泞说明均已三语显示。
窄屏没有布局问题。弹窗打开时无法打开设置，所以改为先关闭、切换语言后再打开来检查。

## 审查发现

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 1. 同牌型比点数（A+B） | [英文](../../../platform/web/src/i18n/locales/en/battle-line.json#L74) `result.ruling.higherSameRank` | Both formations ranked {{rank}}. {{name}} had the higher card total. | Both formations were the same type ({{rank}}). {{name}} had the higher card total. |
| 2. 平局记录（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/battle-line.json#L206) `records.draw` | 双方手牌和牌库都已耗尽，本局为平局。 | 没有旗帜能再结算，也无人达成胜利条件，本局为平局。 |
| 2 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/battle-line.json#L206) | 雙方的手牌和牌庫都用完了，這局是和局。 | 沒有旗幟能再結算，也沒有人達成獲勝條件，這局是和局。 |
| 2 | [英文](../../../platform/web/src/i18n/locales/en/battle-line.json#L213) | Both hands and both decks ran out of cards. The game ended in a draw. | No more flags could be settled and neither player met a victory condition. The game ended in a draw. |
| 3. 规则用词（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/battle-line.json#L341) `rules.chapters.exhaustion.list[1]` | …系统自动结算未决旗帜：一方阵型已满、另一方未满时，未满的一方再也补不上牌，旗帜归满员的一方。… | …系统会自动结算尚未被夺取的旗帜。如果一方阵型已满而另一方未满，未满的一方再也补不上牌，旗帜归阵型已满的一方。… |
| 3 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/battle-line.json#L341) `list[1]` | …系統會自動結算尚未被奪下的旗幟：一方陣型已滿、另一方未滿時，… | …系統會自動結算尚未被奪下的旗幟。如果一方陣型已滿而另一方未滿，… |
| 3 | [简中](../../../platform/web/src/i18n/locales/zh-CN/battle-line.json#L343) `list[3]` | …双方都未满员的旗帜保持未决。 | …双方阵型都未满的旗帜仍然无人夺取。 |
| 3 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/battle-line.json#L343) `list[3]` | …雙方都未完成陣型的旗幟維持原狀。 | …雙方陣型都未完成的旗幟仍然無人奪下。 |
| 4. 繁中用词（A） | [繁中](../../../platform/web/src/i18n/locales/zh-TW/battle-line.json#L203) `records.exhaustion` | …開始結算尚未被奪取的旗幟。 | …開始結算尚未被奪下的旗幟。 |
| 5. 简中例子（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/battle-line.json#L346) `rules.chapters.exhaustion.examples[0]` | …对手只有两张。… | …对手只有两张牌。… |
| 6. 英文张数（A） | [英文](../../../platform/web/src/i18n/locales/en/battle-line.json#L211) `records.exhaustedPartial` | …{{opponent}} had {{partial}}. … | …{{opponent}} had only {{count}} card(s). …，用 `_one` / `_other` 复数形式 |
| 7. 地图提示（A） | [组件](../../../games/battle-line/frontend/components/EndGameResult.jsx#L182) `result.flagMapHint` | 提示在 `<h3>` 内，读屏名称为「最终旗帜归属 点击旗帜查看分析」 | 移到标题外的段落，并用 `aria-describedby` 关联旗帜组。简中「点击」改为「选择」，以覆盖键盘操作 |

说明：

1. `{{rank}}` 取自 `formations.*`，是「Straight flush」「No combination」这样的牌型名称。
   英文会读成 `Both formations ranked Straight flush.`。中文「双方都是同花顺」读起来自然，不改。
2. `e154271` 删除了 `exhaustedNeitherFull`。平局时聊天从「开始结算」直接跳到「手牌和牌库都已耗尽」，
   重复了上一条，也没说明为什么判平局。`draw` 只在牌耗尽结算后发出，改写不影响其他场景。
3. 简中同一章混用「阵型已满」「满员」「未满员」，「未决旗帜」也和记录里的「尚未被夺取的旗帜」不一致。
   全角冒号后接长句，拆成两句更好读。繁中「維持原狀」没有说出「无人夺取」。
4. 繁中规则和其他记录都写「奪下」。
6. 对手在该旗可能有 0 或 1 张牌，所以英文需要复数形式。中文不变。
7. 仅影响读屏和措辞，视觉不变。

## 不在本批

- 开发场景 `exhaustion-win` 和 `exhaustion-draw` 的种子说明只有简中
  （[devScenarios.js](../../../games/battle-line/frontend/devScenarios.js#L113)），三种语言都显示这一条。
  它只用于开发预览，不是玩家文案。
- A 在一次英文运行中看到「蓝方先手」的开局记录与场景设定的回合不符。这条记录来自场景种子之前的随机开局，与本批无关。

## 用户决定

2026-12-04 用户确认全部采用，修订已接入：

- 第 1–6 项按上表修改三语词典。英文 `exhaustedPartial` 拆为 `_one` / `_other`，
  [记录渲染](../../../platform/web/src/i18n/battleLineCopy.js)把 `partial` 传作 `count`。
  引擎和开发场景里的简中旧格式文字同步为新的平局句。
- 第 7 项把提示移到 `<h3>` 外，旗帜组用 `aria-describedby` 关联它，外观不变。
  读屏现在只读「最终旗帜归属」作标题，旗帜组的说明是「选择旗帜查看分析」。
- 新增英文单复数和简中的渲染测试。`npm test`（3079 项）和零警告 lint 通过。
- 三语前后对照见 `.browser-check/battle-line-exhaustion-review/index.html`，
  包括总览、旗帜 9 分析、获胜和平局记录，以及规则一章。
