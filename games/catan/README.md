# Catan

[文档导航](../../docs/README.md) · [游戏开发指南](../../docs/game-development.md) · [UI/UX 规范](../../docs/ui-ux.md)

现有实现的维护入口，核对日期：2026-10-03。响应式实现已通过 PR #50 合并到 main；布局、尺寸、验收取舍及交付记录只在 [RESPONSIVE_UI.md](RESPONSIVE_UI.md) 维护，通用设计原则只在上方 UI/UX 规范维护。

## 主要文件

| 文件 | 职责 |
| --- | --- |
| [Board.jsx](frontend/Board.jsx) | 根组件：状态订阅、动作发送、共享导航/Hub、弹层与动画编排 |
| [InteractiveBoard.jsx](frontend/components/InteractiveBoard.jsx) | 地图交互与棋盘呈现 |
| [theme.js](frontend/components/theme.js) | 六边形几何、地形与玩家视觉配置 |
| [TerrainTile.jsx](frontend/components/TerrainTile.jsx)、[SeaTile.jsx](frontend/components/SeaTile.jsx) | 地形和海洋 SVG |
| [Pieces.jsx](frontend/components/Pieces.jsx)、[Tokens.jsx](frontend/components/Tokens.jsx) | 道路/建筑/强盗、数字与港口标记 |
| [BottomDock.jsx](frontend/components/hud/BottomDock.jsx) | 操作与建造入口 |
| [IntelRail.jsx](frontend/components/hud/IntelRail.jsx) | 玩家及银行信息 |
| [ResourceCard.jsx](frontend/components/ResourceCard.jsx)、[DevCard.jsx](frontend/components/DevCard.jsx)、[Dice.jsx](frontend/components/Dice.jsx) | 资源牌、发展牌、骰子（已存在，不是待实现项） |
| [FlyingCards.jsx](frontend/components/FlyingCards.jsx) | 资源生产飞行动画 |
| [devScenarios.js](frontend/devScenarios.js) | 可复现开发局面 |

`frontend/components/hud/` 还包含交易、弃牌、资源选择、偷牌选择和终局视图。不要把这些与地图交互割裂审查。

交易、弃牌、资源选择和偷牌面板使用 `CatanModal.jsx` 原生 dialog；终局战绩使用共享 `RankingDialog`。两者均保留标题初始焦点、Tab 循环、背景 inert、Escape 与返回焦点。`Board.jsx` 的 `panelSubmission`／`resourceSubmission` 按权威状态确认解除 busy；`panelSubmission.js` 覆盖交易、银行批量兑换、弃牌和偷牌的确认条件。More 的成员、设置与快捷键改用共享 `RoomPanel` tab：设置内容由 `RoomSettingsContent` 提供，帮助由 `KeyBindingsContent.jsx` 提供，外壳尺寸沿用共享面板规范，标题、tab 和关闭按钮常驻，只有正文滚动。设置解析继续沿用 `describeVariants` 的默认值和玩家人数，原玩家栏设置摘要保留。说明行与键帽复用 `KeyBindingsList`／`KeyCaps`，例如 `Shift` + `Tab` 是组合，`Enter` / `Space` 是备选；面板打开时既有游戏快捷键暂停。共享规范见 [UI/UX](../../docs/ui-ux.md#7-键盘与输入)，历史逐项测试见 [键盘报告](KEYBOARD_TEST_REPORT.md)。

普通游戏区域按 `O` 打开共用房间面板，默认成员页，玩家与观众均可使用；输入、输入法组字、修饰键及可见菜单／弹窗打开时不触发。快捷键帮助采用普通分节和单条分隔线：「关闭规则」保留 Catan 专属说明，共享 `KeyBindingsNotes` 提供「快捷键何时暂停」的通用圆点列表，再补充建造、库存和金矿限制；地图手势单独放在「地图操作」。保留原字号、两端对齐和末行靠左，不再使用独立说明底色框。

游戏页玩家栏仅用 `YOU` 标记本人，房主身份集中显示在 RoomPanel 成员页；房主管理权限仍由房间身份决定。

「关闭规则」的弃牌／偷牌／金矿、丰收／垄断、交易和终局四行复用两列 `KeyBindingsList`，每行右侧显示自己的 `Esc`，标题不放键帽。「地图操作」按摆放／建造、强盗预选和地图手势分条，保留两端对齐和末行靠左。

2026-10-17 快捷键更新：Tab 按顺序导航、弹窗内循环；部分灰色操作按钮仍可聚焦查看不可用原因。使用发展卡先 Tab 聚焦可用卡，再 Enter／Space 激活。地图支持方向键焦点、Space 预选、Enter 确认和 Esc 清除预选；普通建造再次按对应数字键退出。地图控制与确认栏细节见下文「当前布局」。

对局快捷键：`R` 掷骰、`E` 结束回合；`1` 道路、`2` 村庄、`3` 城市（再次按同一键退出模式，预选地图位置后确认才建造）；`D` 购买发展卡；`T` 打开交易。新键与操作栏按钮共用资源、库存和阶段限制，例如没有羊／麦／矿时 `D` 不提交购买；收到交易方案的玩家也可在别人回合按 `T` 重开回应。开局及免费修路也使用地图预选／确认。输入、IME、面板／菜单、Ctrl／Alt／Meta 和按键重复会暂停对局快捷键。

`node games/catan/frontend/action-shortcuts.browser-check.mjs` 复用已有 `mid-game` live 房间并注入 `asset-gallery` 棋盘、受控资源及两张发展牌，在桌面／手机尺寸验证新键的实际购买、建造费用、选择／取消、交易打开、长按和空牌堆限制。可用 `CATAN_DEV_URL` 指向现有开发服务器；完整面板及输入保护回归继续运行 `keyboard.browser-check.mjs`。

暂时关闭的弃牌、偷牌、金矿和终局统计通过回合区原 End turn 按钮重开；交易仍用交易卡，红点表示相关 ongoing deal。金矿事件暂停所有其他游戏动作，全部玩家领取完成后恢复原阶段；丰收／垄断的取消只撤回本地选择。

## 接口与规则

2026-10-29 本站判胜规则：每个成功动作完成扣牌、出牌记录、建筑与阶段结算后，由 `finalizeAction` 检查所有玩家（包含隐藏 VP）。任意玩家达标立即获胜，无须等自己的回合；同一动作多人达标则共同获胜。`winnerIds` 记录全部赢家；仅单人获胜时 `winnerId` 也记录该玩家，共同获胜时为 `null`，不标记为平局。终局面板兼容只有 `winnerId` 的旧快照，并高亮所有赢家。失败动作及开局摆放阶段不触发判胜。超时路径共用此入口，每条自动免费道路完成后也会检查，获胜即停止后续自动动作。这样获胜骑士已计入终局发展卡统计，终局消息只发一次。

2026-10-29 红点生成兜底：四种地图保留最多 200 次随机尝试；开启“红点不相邻”且重试耗尽时，以回溯搜索重排号码，保证所有可见／迷雾下的 6 和 8 互不相邻。地形、数字数量、港口、强盗起点及金矿原来的 6／8 保留。无解时生成失败，不返回非法地图；关闭变体时不执行约束兜底。引擎初始化和开发地图预览共用该入口，回归见 `backend/mapGenerator.fallback.test.js`。

2026-10-29 回合结算修复：修路卡在没有合法道路位置时仍会消耗，但立即结束免费修路；每条免费道路放好后也会检查剩余落点，无法继续时返回主阶段并提示原因，计时与不限时共用此判断。交易确认时任何一方资源不足，返回错误并保留原交易及回应，发起人仍可取消。例：C 建村从 9 到 10 分，同时令 B 取得最长道路从 8 到 10 分，动作结算后 B、C 共同获胜，计时停止。

2026-10-29 输入校验：所有资源动作只接受资源常量自身的字符串键，资源数量对象拒绝数组和非法数量；非法请求在扣牌、消耗发展卡或推进阶段前返回错误。共享 `placementRules.js` 要求完整 `map`，先验证安全整数坐标、0–5 的顶点／边索引及地图归属，再检查原有占用、连接与迷雾规则。海岸边的等价坐标仍有效；完全位于地图外的村庄／道路无效。前端合法落点、后端建造和超时自动摆放共用这些判断。回归见 `backend/engine.inputValidation.test.js`、`backend/engine.placementValidation.test.js` 和服务端真实 Socket 集成测试。

2026-10-17 变体说明整理：`shared/variants.js` 仍是房间页与局内设置共用的数据源。地图、友好强盗、银行与阶段时限使用现有 `body`／`list`／`after` 格式；短说明保留字符串，并只加粗关键条件。隐藏银行选项显示为「公开／半公开／隐藏」，内部值仍为 `off`／`half-hidden`／`fully-hidden`。友好强盗明确按公开 VP 判断；弃牌／金矿是两个独立的 30 秒阶段，修路仍共用主阶段剩余时间。银行说明仅承诺隐藏当前显示，不承诺公开操作无法被推算。用户自行把道路揭雾改为嵌套列表，并补充普通资源奖励，原样保留；本轮未改玩法、默认值或共享渲染器。

2026-10-09：规则阅读文案保留 14 张卡片，按胜利目标、回合流程、建造／产出、交易、发展卡／成就、开局／地图／房间设置排列。三个回合步骤是掷骰、结算、主阶段；掷骰前骑士放在注意说明。成本与关键限制局部加粗，交易、弃牌、开局与计时附具体示例，房间地图／隐藏银行／计时使用嵌套短条目。文案按当前引擎与 HUD 核对：银行只在自己的主阶段使用，对手可回应玩家交易，但须由发起人确认成交，骰出 7 的禁止交易仅持续到强盗结算完成。玩法代码未随文案调整。2026-12-04 起 [rules.js](shared/rules.js) 只留章节顺序和图标，三语正文在 `platform/web/src/i18n/locales/<locale>/catan.json` 的 `rules`。

计时玩法与阶段预算见 [Timer 规则与设计](TIMER.md)；共享时间计算、加时及引擎接入见 [通用 Timer](../../docs/game-timer.md)。倒数使用共享 hook，Catan 只定义阶段策略和显示归属。

2026-10-09 金矿库存调整：服务器先结算普通产出，再决定金矿待领数量；单人最多领完剩余库存，多人总量不足则全部取消。选择框继续读取 `pendingGoldChoices`，不新增客户端配额或座次队列，同种资源先到先得。普通资源单人短缺改为领取该种资源的全部剩余库存，动画与生产统计使用实际发放量。玩法说明见 `catan:rules` 的资源产出章节，超时处理见 [TIMER.md](TIMER.md)。

2026-10-10 用户文案跟进：普通资源库存注意事项使用 `note.body`／`note.list` 分条；金矿产出使用嵌套列表，并增加普通资源先结算、单人剩余库存缩减、多人不足全部取消三个例子。例如普通产出后银行剩 3 张，C 应领 4 张时只领 3 张；若 C、D 各应领 2 张，则两人都不领。保留用户文本，未再次修改玩法代码；列表格式见[格式指南](../../docs/rules-format-guide.md#10-注意事项note)。

共享导航的 `actionsBeforeHub`／`desktopActions` 是两种可见入口，不是两份弹层；设置等共享弹层只挂载一次，避免重复 ID。`GameHub.desktopMediaQuery` 与常驻 Hub 的 CSS 条件一致，Catan 为 Desktop landscape；不要让宽度断点误关仍需保留的抽屉。More 的通用要求归 UI/UX 规范，不在此重复菜单权限和布局规则。

根组件遵循共享挂载契约，通过 `useIdentity`、`useGameState` 与共享 socket 接线，不直接替换权威状态。准确的状态字段与动作限制以 [引擎](backend/engine.js)、[共享常量](shared/constants.js)、[规则](shared/rules.js)、[变体](shared/variants.js) 及相关测试为准；不在这里复制一份容易过时的状态 schema。

错误在 socket 事件到达时通过 `useGameState.onGameError` 保存到当前提交面板，不依赖可能被同批状态更新清除的全局 toast。银行批量兑换部分失败时，释放等待态并要求按实际手牌重选，不自动重发已成功兑换。共享导航的具体接口见[前端工作区](../../platform/web/README.md#shared-game-navigation)。

## 当前布局

页面保持 64px mobile / 80px desktop 导航；tablet/phone 内容超高时由页面滚动，desktop 则固定为 `100dvh` 并让明确的局部区域滚动，使 stage 与右侧 Chat/Rules Hub 始终等高。触屏地图内单指直接拖动地图、双指平移／缩放，地图外滚页面，强盗手柄单指独立拖动；鼠标拖动平移、滚轮缩放、双击复位。笔记本 touchpad 双指滑动产生的 wheel 在地图上仍缩放，不同于触屏双指手势。大屏 HUD 从 W/H≥900px 开始渐增，密度、rail 高度预算与两排 dock 结构断点分开；当前尺寸及验收状态见 `../RESPONSIVE_UI.md` 第 4 轮。

地图落点由 `MapPlacementLayer.jsx` 统一管理：Tab 进入合法位置集合，方向键只移动焦点，Space 预选／取消，Enter 点击可见的确认按钮，Esc 清除预选。点击落点也先预选；开局摆放、普通建造／升级、免费修路与强盗共用确认流程。普通建造仍用对应数字键退出，取消不能跳过强制阶段。新权威状态／模式变化使旧预选失效，提交等待期间阻止重复动作，拒绝后可重选；资源与合法性仍由服务端最终验证。

确认／取消按钮在可见地图内自动翻转和限位，避开浮动回合控件，保持屏幕尺寸；焦点位置在缩放后越界时自动平移回可见范围。强盗保留拖动预选与具体非法落点提示，取消或非法 drop 不提交。`map-keyboard.browser-check.mjs` 验证三种视口的预选／确认／取消、阶段边界和真实 live 建造，`map-interaction.browser-check.mjs` 验证既有触屏／鼠标手势与边缘确认栏。

`useReducedMotion.js` 在根组件读取并监听系统减少动态效果偏好：CSS／SVG SMIL 改为静态，骰子直接显示权威点数，资源飞牌跳过并取消排队／活动动画。保留迷雾遮罩、建造虚影、当前玩家及强盗静态提示；掷骰等待态和地图手势不变。关闭偏好不重播旧生产，测试入口为 `motion.browser-check.mjs`；没有新增游戏设置。

横屏 W≥400px 的 D/TL/P-L/S-L 共用 side rail＋固定 Bank、右侧地图、三栏 dock 和 dock 外竖排骰子／End Turn；回合状态位于 intel 下方，设置在 topnav，intel 按实际卡片容量七项同行或上四下三。TL/P-L/S-L 导航可滚出，Desktop landscape 仍固定整体高度并保留右侧 Hub。<400px 极端 S-L 保留全宽地图滚动兜底。Portrait 的 D-P/T-P 共用顶部玩家排、全宽地图、三栏 dock、横排回合和 Hub 抽屉；P-P/S-P 共用双排 dock、Bank 开关及横排回合。普通 P-P 游戏区 100dvh，S-P 允许内容自然撑高、页面滚动，不隐藏核心 intel。已有 Dev 通常按空间显式／折叠，展开不撑高 dock；P-P/S-P 保持最多五类常显。详细尺寸、验收状态和例外只在 [响应式进度表](RESPONSIVE_UI.md) 维护。

通过 `/dev/catan/asset-gallery?mode=view` 检查卡牌、成就与岛上棋子，或通过 `/dev/catan/road-building-low-stock?mode=view&seat=0` 检查修路卡只剩 1 条道路的阶段状态；其他局面与动画验证见 [Dev Scenarios](../../docs/dev-scenarios.md)。

修路卡成功打出时由服务器消耗卡牌，并进入免费道路阶段。前端清除之前选择的普通建造模式，免费放路发送 `BUILD_ROAD` 的 `{ q, r, edge, free: true }`。`free` 仅声明免费放置意图，是否免费仍由服务器阶段决定；例如第二条免费道路完成后迟到的第三次免费点击返回 `WRONG_PHASE`，不扣木、砖，也不放路。普通建路仍发送 `{ q, r, edge }` 并支付 1 木 + 1 砖。

启动现有开发服务器后运行 `node games/catan/frontend/road-building.browser-check.mjs`（可用 `CATAN_DEV_URL` 指定地址）。检查复用 `mid-game` 的 live 房间，通过开发种子注入可用修路卡及仅剩 1 条道路的库存，在 1440×900 和 320×568 验证出卡消耗、免费放路、旧建造模式清除、过期请求拒绝与正常建路费用；手机尺寸是浏览器模拟，未替代实机触摸验收。
