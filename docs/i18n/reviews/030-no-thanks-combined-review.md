# No Thanks 三语合审

2026-11-22。两位 GPT-6.2 Astra 分别检查了遗漏（medium）和三语措辞（low）。
范围含棋盘、排名、局内反馈、公开记录和七章规则。改后的署名在菜单与局内均显示
设计者 Thorsten Gimmler，以及 AMIGO 2024 年版的插画者 Oliver Freudenreich。
署名来源见 [AMIGO 官方资料](https://blog.amigo-spiele.de/wp-content/uploads/2024/09/Pressemappe_Essen_2024.pdf)。

## 浏览器复现

| 项目 | 观察与建议 |
| --- | --- |
| 1. 手牌读屏 | 繁中 `big-pot` 的 Chromium 无障碍树将每张手牌的三个装饰数字都读入名称，例如「7 7 7」。建议每张牌只提供一个数字名称，SVG 作为装饰。[手牌渲染](../../../games/no-thanks/frontend/assets.jsx#L149) · [中央牌的单一标签](../../../games/no-thanks/frontend/Board.jsx#L73) |
| 2. 等待回合覆盖 | `layout-7-long` 的等待场景选了座位 1，实际显示 `Your turn`，两个按钮都可用。改用座位 0 后显示长昵称的回合提示，两个按钮均禁用。建议在正确座位验证三语与语言切换。[场景选择](https://github.com/ken1083/BoardGames/blob/e07f2cb/platform/web/i18n-review/no-thanks/browser-check.mjs#L15) · [切换断言](https://github.com/ken1083/BoardGames/blob/e07f2cb/platform/web/i18n-review/no-thanks/browser-check.mjs#L160) |
| 3. 截图场景混语 | 1440×900 英文终局图的 GameHub 显示 `System log` 和「游戏结束，获胜者：玩家 3。」部分中局样本亦把简中场景说明渲染成聊天记录。建议终局样本用与正式引擎一致的 `ended` 描述，场景说明放在场景介绍。正式对局已有描述。[终局样本](../../../games/no-thanks/frontend/devScenarios.js#L295) · [预览记录入口](../../../platform/web/src/hooks/useGameState.js#L22) |
| 4. 旧记录预览 | 模拟旧记录缺少条目上的 `gameId` 时，昵称 `Lee、Jr {{wood}}` 会多出木材图标。新记录保留完整昵称。实际服务端也为旧格式记录附上 `gameId`。建议补一个与真实记录结构一致的兼容断言。[预览注入](https://github.com/ken1083/BoardGames/blob/e07f2cb/platform/web/i18n-review/no-thanks/open-feedback.js#L53) · [实际历史条目](../../../platform/server/src/core/ChatHistory.js#L21) |

审查者验证了菜单与局内三语规则、署名和英文 PDF。浏览器还覆盖繁中负分平局、新版
带特殊符号的英文公开记录、繁中失效操作提示、旧版错误原文及翻牌图标，以及
568×320 七人排名的滚动。遗漏审查使用本地 Chromium 的 View 场景。
手牌结果取自浏览器无障碍树。

复审修订已接入第 1–4 项。手牌现在每张只提供一个可访问名称，等待场景改用座位 0，
合成终局由引擎生成结算记录。旧记录预览使用正式历史条目已有的 `gameId`，
并检查昵称里的图标标记以原文显示。

## 建议修正文案

用户确认保留第 5 项超时文案，采用第 6、7 项的三语候选。表中保留改前文案以供对照。

5. **超时。** 服务端可能已经处理操作。例如玩家拿走 12 后仍轮到自己，下一次点击会拿走 14。
   请先检查桌面，仅在第一次操作未生效时重试。
6. **失效操作。** 动作版本不一致时，中央牌可能还在原处。文案应说明这次操作未生效。
7. **断线。** 按 [操作反馈规范](../../copy-style.md#操作反馈与公开记录)，补救动作单独用「请」「請」或 `Please` 开头。

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 5 | [简中](../../../platform/web/src/i18n/locales/zh-CN/no-thanks.json#L69) | 未能确认操作。请查看当前牌桌后重试。 | 未能确认操作是否成功。请先查看牌桌，只有操作未生效时才重试。 |
| 5 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/no-thanks.json#L69) | 無法確認操作是否成功。請先查看目前的牌桌，再試一次。 | 無法確認操作是否成功。請先查看牌桌，只有操作未生效時才再試一次。 |
| 5 | [英文](../../../platform/web/src/i18n/locales/en/no-thanks.json#L76) | Couldn’t confirm your action. Check the table before trying again. | We couldn’t confirm your action. Please check the table and try again only if your action didn’t take effect. |
| 6 | [简中](../../../platform/web/src/i18n/locales/zh-CN/no-thanks.json#L54) | 牌桌已更新。请查看当前的牌后重新选择。 | 这次操作未生效。请查看桌中央的牌，再选一次。 |
| 6 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/no-thanks.json#L54) | 牌桌上的牌有變動。請確認目前的牌，再做一次選擇。 | 這次操作未生效。請確認桌中央的牌，再選一次。 |
| 6 | [英文](../../../platform/web/src/i18n/locales/en/no-thanks.json#L59) | The table has changed. Please check the current card and choose again. | Your action didn’t take effect. Please check the current card and choose again. |
| 7 | [简中](../../../platform/web/src/i18n/locales/zh-CN/no-thanks.json#L68) | 连接已断开。操作未发送，请在重连后重试。 | 连接已断开，操作未发送。请在重新连接后重试。 |
| 7 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/no-thanks.json#L68) | 連線已中斷，操作未送出。重新連線後請再試一次。 | 連線已中斷，操作未送出。請在重新連線後再試一次。 |
| 7 | [英文](../../../platform/web/src/i18n/locales/en/no-thanks.json#L75) | You’re disconnected. Your action was not sent. Try again after reconnecting. | You’re disconnected. Your action was not sent. Please try again after reconnecting. |

## 可选润色

用户确认采用第 9 项。第 8 项分数标签和第 10 项英文记录沿用原文。

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 8. 简中分数标签 | [简中](../../../platform/web/src/i18n/locales/zh-CN/no-thanks.json#L15) | 牌 / 分 | 牌分 / 总分 |
| 8. 繁中分数标签 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/no-thanks.json#L15) | 牌 / 分 | 牌分 / 總分 |
| 9. 繁中拿牌记录 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/no-thanks.json#L61) | 🫳 {{name}} 拿走 {{card}} 號牌，連同上面的 {{count}} 枚籌碼。 | 🫳 {{name}} 拿走了 {{card}} 號牌和牌上的 {{count}} 枚籌碼。 |
| 10. 英文第一枚筹码记录 | [英文](../../../platform/web/src/i18n/locales/en/no-thanks.json#L64) | 🙅 {{name}} passed on card {{card}} and added 1 token. The card now has {{count}} token. | 🙅 {{name}} passed on card {{card}}, placing the first token on it. |

在 300px 的七人场景中，把标签临时换成较长的候选字样，页面宽度仍为 300px，
三列状态各增宽约 12px。是否采用取决于窄屏信息密度和标签清晰度的取舍。
