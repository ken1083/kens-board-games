# High Society / 上流社会

[文档导航](../../docs/README.md) · [规则数据](shared/rules.js) · [前端重设计提案](UI_DESIGN.md)

## 已实现规则与设置

3–5 人，`CLASSIC` 模式。每人 11 张钱牌，面值 1、2、3、4、6、8、10、12、15、20、25，总额 106；16 张身份牌包括奢侈品 1–10、3 张声望 ×2、失礼、过气 −5、丑闻 ×½。绿牌为声望和丑闻，第四张翻出即结束，不进行竞拍。

正常竞拍中，退场者拿回已出的钱，最后留下的人支付已出钱并获得身份牌。逆向竞拍中，第一个退场者获得耻辱牌并拿回自己的钱，其他玩家支付已出钱。例如 A 出 4、B 出 6、C 出 8 后 A 在失礼轮退场：A 仍有 106，B 剩 100，C 剩 98。

房主在 Room 设置中选择 `settings['high-society'].fauxPasDiscard`，只能在大厅修改，启动后 engine 保存为 `gameState.settings.fauxPasDiscard`。

| 值 | 行为 |
| --- | --- |
| `LOWEST`（默认） | 自动弃掉最低面值的奢侈品，立即进入下一轮。例如持有 2、8 时弃 2。 |
| `CHOOSE` | 玩家选择自己的一张奢侈品；例如可弃 8，保留 2。对应 [Osprey 规则](https://www.ospreypublishing.com/media/1fohbutt/hisoc_rulebook_for_web.pdf)。 |

两种方式在无奢侈品时均标记 `pendingFauxPas`，作废下一张获得的奢侈品，声望不会被作废。失礼使用后连同被弃的奢侈品进入身份弃牌区。

终局首先逐出所有并列最穷的人，再比较身份分；分数为 `(奢侈品总和 − 5×过气数量) × 2^声望数量 × 丑闻倍率`。同分比较剩余现金，再比较最高单张奢侈品，仍相同则并列获胜。所有人现金相同时全员逐出，没有胜者。

## 状态、动作与隐私合同

- `AUCTION` 接受 `BID { cards, actionSeq }` 和 `PASS { actionSeq }`。
- `CHOOSE` 获得失礼且有奢侈品时进入 `DISCARD_LUXURY`，保留当前失礼牌。逆向付款先结算一次，暂停翻牌，仅允许当事人 `DISCARD_LUXURY { cardId, actionSeq }`。选择后翻牌；即使下一张是第四张绿牌，也须先完成弃牌。
- `actionSeq` 从 0 开始，每个成功动作递增；每个请求必须携带当前值，拒绝过期、缺失或错误值。失败不得改变状态或序号。例如失礼轮的 `PASS { actionSeq: 0 }` 成功后，新轮序号为 1；重复发送序号 0 不会再退场。
- 旧快照没有设置时按 `LOWEST` 处理，没有序号时公开投影提供 0；JSON 恢复后的手动弃牌阶段可以继续。
- 所有出站状态经过 `getStateForPlayer`。进行中只公开自己的钱、所有人的当前出价和身份牌、对手钱牌数量；隐藏牌堆内容和已花费钱的面值/归属。公开 `discard` 仅含 `{ status: cardId }`。例如支付 12 后，观战者不会收到 `{ owner: 0, v: 12 }`。
- 终局公开剩余钱用于解释逐出。`currentPlayerIndex` 是公开 `active` 的兼容字段，供共享 Live 场景机器人判断回合。

## Assets 与当前前端

没有游戏专属图片资源目录；身份牌、牌背、钱牌和装饰由 React/CSS 绘制。当前 CSS 指定的展示字体没有随本模块打包，实际可能回退系统字体。本次只加入变体标签、手动弃牌操作、带序号的动作、原生钱牌按钮和焦点反馈；整体响应式重设计尚未实施，见提案。

## 开发场景

使用 `/dev/high-society/<id>?mode=view&seat=0`。`seat=1` 可检查对手等待/隐私视角；有动作的场景支持 Animate。以下 19 个场景均从真实 engine 重放生成。

| 场景 | 覆盖 |
| --- | --- |
| `opening` | 初始正常竞拍；支持 Live |
| `normal-win` | 付款、获得身份牌、翻下一张 |
| `committed-bid` | 已提交钱牌与追加出价 |
| `passed-waiting` | 退场退款后等待 |
| `reverse-faux-pas` / `reverse-passe` / `reverse-scandale` | 三种耻辱牌、逆向出价、绿牌 |
| `faux-pas-pending` / `faux-pas-voided` | 延迟失礼及下一张奢侈品作废 |
| `faux-pas-lowest` | 默认自动弃最低 |
| `faux-pas-choose` / `faux-pas-chosen` | 手动弃牌及选择结果；前者支持 Live |
| `five-player-bidding` | 五人、全员出价、长名字 |
| `empty-wallet` | 无钱仍可退场 |
| `three-green` | 结束风险提示 |
| `ended-winner` / `ended-poorest-tie` | 胜者、最穷并列逐出 |
| `ended-tied-winners` / `ended-all-cast-out` | 并列获胜、无人获胜 |

Live 的被动机器人只退场，遇到手动失礼选择最低奢侈品，便于人工检查操作；不是游戏 AI。Live 启动会把重放设置同步到真实房间，以保持重开后的变体一致。

验证命令：仓库根目录 `npm test`、`npm run lint --workspace platform/web`、`npm run build`。测试涵盖输入拒绝、重复动作、两种失礼结算、房间设置校验、可恢复选择阶段、场景结果和两种变体下 120 个种子/人数组合的完整资金守恒。
