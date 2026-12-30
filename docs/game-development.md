# 游戏开发指南

[文档导航](README.md) · [UI/UX 规范](ui-ux.md) · [代理工作规则](../AGENTS.md)

适用于新增游戏与维护现有游戏。接口依据 2026-09-14 的代码核对；“必须”是交付要求，不代表平台已经自动检查每一项。

## 架构与职责

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| `platform/web` | 会话启动、路由、房间、共享导航、聊天、规则与开发场景宿主 | 裁决某个游戏的合法动作 |
| `platform/server` | 身份、权限、房间生命周期、Socket 处理、引擎调度、广播和快照 | 在处理器里堆积游戏专属规则 |
| `games/<id>/backend` | 初始化、阶段/回合、合法动作、结算、胜负与玩家视角投影 | 自建 Socket 连接或持有跨房间的可变状态 |
| `games/<id>/frontend` | 棋盘、选择、操作提示、动画和布局 | 决定权威分数、抽牌结果或对手隐藏信息 |
| `shared` / 游戏的 `shared` | 注册、事件、验证、模式定义与可共享的规则/常量 | 浏览器专属对象或服务端秘密 |

典型动作链路：组件 → `CLIENT_EVENTS.GAME_ACTION` → 已认证会话 → `gameHandlers` → `GameDispatcher` → 游戏引擎 → 玩家视角广播 → `useGameState`。

例如选择卡牌只是本地 UI 状态；提交卡牌后，由引擎验证归属、阶段与目标，再更新房间状态。不能让客户端提交一份新 `gameState` 来替换服务器状态。

## 1. 先明确规则与范围

- 写清支持人数、模式、初始资源、阶段、合法动作、平局与终局；区分实体规则、项目变体与未实现想法。
- 列出每个阶段的公开/私有信息、当前操作者、观战者可见内容，以及断线/重连后的行为。
- 新游戏先考虑手机竖屏、矮横屏、平板和桌面；旧游戏优化先审查现有组件与已验收布局，不改变主题或规则。
- 同步规划参赛者与观战者页面，按 [观战页面规范](ui-ux.md#61-观战页面) 明确提示位置、公开信息、只读操作区及终局入口；现有游戏 redesign 也必须包含该角色。
- 对照一个最相近的现有游戏，不整份复制其专属状态、断点或过时的 UI 分支。

## 2. 模块与注册

```text
games/my-game/
  gameSpec.json
  README.md
  shared/rules.js
  shared/constants.js       # 有共享动作/常量时添加
  backend/engine.js
  backend/engine.test.js
  frontend/index.js
  frontend/Board.jsx
  frontend/devScenarios.js
```

按实际复杂度拆分组件与引擎，不预建空目录或抽象。所有注册 ID 使用小写 kebab-case，且与目录名一致，例如 `treasure-hunt`、`battle-line`。历史名称 `treasure_hunt`、`battle_line` 仅在共享 `normalizeGameId` 中保留读取兼容：旧网页地址跳转到新地址，房间请求和本地快照转为规范 ID；新注册、房间状态和当前示例使用规范 ID。不要增加命名豁免。

`gameSpec.json` 至少准确描述 ID、中英文名、图标、简介及 `gamePlay` 的人数、`gameModes`、`defaultMode`；模式名称必须与引擎及房间设置一致。可参考 [For Sale 元数据](../games/for-sale/gameSpec.json)。只有实际支持主题切换时才声明 `supportsTheme`。

多模式游戏可在 `gamePlay.modeDescriptions` 中按模式 ID 提供说明，例如 Battle Line 的 `CLASSIC`／`TACTICS`。共享房间面板使用平台会话的当前模式选择文案；无专属说明时使用通用短说明。设置行统一可展开，说明长短不改变交互。这只是展示元数据，不改变服务端模式校验或游戏规则。

在 [shared/game-registry.js](../shared/game-registry.js) 添加元数据与规则导入，并在数组中注册：

```js
import myGameSpec from '../games/my-game/gameSpec.json' with { type: 'json' };
import { rules as myGameRules } from '../games/my-game/shared/rules.js';

// GAME_REGISTRY 中的一项；路径相对于 shared/。
{
    ...myGameSpec,
    enabled: true,
    backend: { enginePath: '../games/my-game/backend/engine.js' },
    frontend: { componentPath: () => import('../games/my-game/frontend/index.js') },
    rules: myGameRules,
}
```

前端通过 `React.lazy` 按需加载；后端 `GameDispatcher.initialize()` 在启动时逐个加载启用引擎。导入失败或缺少 `getStateForPlayer` 的引擎会记录 `game_engine.rejected` 并跳过，其他游戏继续运行；全部拒绝才使启动失败。注册入口同样要求投影方法。房间选项优先使用既有声明式 `variants` 契约，参考 [No Thanks variants](../games/no-thanks/shared/variants.js)，不要为普通选项新增平台分支。

成功加载的引擎决定服务器的可用游戏清单、房间准入和快照恢复。每次 Socket 连接通过 `SERVER_EVENTS.GAMES_AVAILABLE` 发送游戏 ID 数组；大厅保留不可用游戏的卡片并禁用入口，GameMenu 禁止提交，刷新／重连后重新接收清单。静态 `enabled` 元数据不保证服务器当前可用。新建房间没有游戏状态（`gameState: null`）；大厅视图清除残留游戏状态，进行中的房间必须经过投影。运行时缺少投影、投影抛错或返回无效结构时拒绝发送状态，广播仅给受影响客户端通用错误，不回退到完整状态。方法存在不证明隐私规则正确，各引擎仍须验证本人、对手和观战视角。

`Game` 对局路由也检查服务器可用清单：已有路由初始状态不能绕过引擎拒绝；
服务恢复后清单排除当前游戏时，卸载棋盘并持续显示返回大厅的错误提示。
开发静态预览保留离线查看能力。该路由订阅房间上下文，传给游戏的导航回调需保持稳定，
避免状态推送触发 `useGameState` 重复订阅／重连。

### 房间成员与当前会话

玩家可以保留同一款游戏的多个房间成员身份。成功创建、加入或重连一个房间后，
其他房间中的本人标记为离线并解除当前传输绑定，保留名字、座位和房主身份；
准入／成员验证失败不切换原会话；投影异常可能发生在会话切换后，其恢复体验仍待改进。
服务器仍为每个 `playerId` 只保存一个当前操作会话，
动作通过 `onWithSession` 定位到当前房间；同时操作多个房间不在支持范围内。

例如 Alice 从 Battle Line AB01 切到 AC02，Bob 在 AB01 看到 Alice 离线；
Alice 可以从菜单返回 AB01，不会因为切换而失去原座位。菜单列出保留的等待房间和对局，
按最近进入时间排序。显式“离开房间”仍沿用原有规则：大厅移除成员，进行中的参赛者
保留身份并标记离线。全服每款游戏上限仍为 50 个房间，每间保留成员上限仍为 20；
保留成员身份不保证永久保留房间，所有成员离线超时后仍由现有清理机制回收。

### 规则阅读数据

逐项写法及实际展示见[规则面板格式与示例](rules-format-guide.md)。

七款游戏都已迁移完整三语规则：`shared/rules.js` 只保留章节 ID、顺序、图标和 PDF 链接，
`localizeGameRules` 从三语 `<game>.json` 的 `rules` 组合显示对象。菜单和局内共用该适配器，
不修改注册对象、原文 PDF 或游戏机制。新游戏照此做：在三语 `<game>.json` 提供 `rules`（含 `brief`、`source` 与各章节），适配器按目录是否存在自动使用，无需登记名单。

GameMenu 与局内 RulesPanel 共用 `RulesContent`，数据仍来自注册的 `shared/rules.js`。`sections` 保留 `emoji`、`label`、`title`、`body`、`list`；列表项可以是字符串或 `{ text, list, ordered }`。列表默认无序，只有流程、排名等有先后关系的章节／嵌套项设置 `ordered: true`。可选 `note` 接受注意事项字符串或 `{ body, list, ordered }`，对象的正文与列表均可省略其中一项；列表复用相同的嵌套格式，`ordered` 只控制该注意事项的列表，不继承章节设置。`examples` 仍是示例字符串数组。

同一章节需要交错多组注意／示例时，使用 `callouts: [{ note: '说明一' }, { examples: ['例子一'] }, { note: '说明二' }, { examples: ['例子二'] }]`，按数组顺序渲染在正文／列表之后。每项沿用相同的 `note`／`examples` 格式；一项同时含两者时先注意后示例。有 `callouts` 时替代章节顶层 `note`／`examples`，不要混用；没有它的旧数据无需迁移。不能在同一对象中重复同名字段，JavaScript 会只保留最后一个值。

规则正文支持 `**重点**` 和已有 `{{glyph}}`，两者可以组合，例如 `**1 {{wood}} + 1 {{brick}}**`。这是规则专用标记，不是 Markdown／HTML 渲染器；聊天的解析方式不变。只强调成本、胜负条件和容易误解的限制，避免整段加粗。`rulebook: { href, label }` 保留原文 PDF 入口，`source` 保留来源。说明必须符合当前引擎；待决定的玩法另外记录，不能借文案升级改变规则。

## 3. 引擎契约

默认导出引擎对象或实例。它由多间房共享，因此可变游戏数据必须留在传入的 `gameState`，不能保存在单例实例字段中。

| 方法 | 输入与结果 | 要求 |
| --- | --- | --- |
| `initializeGame(players, roomData)` | 入座玩家与房间设置 → 完整初始状态 | 使用稳定 `playerId`；验证/遵守实际模式和人数 |
| `processAction(gameState, playerId, action)` | `{ type, payload }` → `{ success: true }` 或 `{ error: '原因' }` | 当前契约直接修改传入状态；必须先验证再修改 |
| `getStateForPlayer(gameState, viewerPlayerId)` | 完整状态 → 可发送的玩家视图 | 新游戏必须实现；未知身份/观战者不能看到私有信息 |
| `refreshTurnDeadline(gameState)` / `processTimeout(gameState, opts)` | 可选回合时限钩子 | 仅在规则需要超时时实现，复用平台计时器 |

共享服务端在普通动作和超时动作完成后比较终局状态，只在未结束转为已结束时记录一次 `game.completed`。当前兼容 `winner`、`winnerId`、非空 `winnerIds` 及 `GAME_OVER`／`END_GAME`／`ENDED`／`FINISHED` 阶段；有赢家时原因为 `winner_declared`，仅终局阶段时为 `game_finished`。例如 No Thanks 共同获胜和 Battle Line 无赢家和局都能记录，不把赢家对象、牌库或完整状态写入日志。重开后可以再次记录；新引擎若使用其他终局契约，须同步共享识别与测试，不只修改某个 Socket 处理器。

使用 timer 时遵循[通用 Timer 设计与接入](game-timer.md)，公开 `gameState.turnTimer`，游戏自行定义预算和超时操作。每款接入游戏必须提供并链接自己的 `TIMER.md` 或等价规则文档，写明阶段时限、中断/恢复、多人等待、超时、加时权限和验证入口；参考 [Catan Timer](../games/catan/TIMER.md)。

实际签名见 [GameDispatcher](../platform/server/src/core/GameDispatcher.js)。可复现场景需要随机性时，沿用引擎的可选 `{ rng = Math.random }` 参数与 [shared/rng.js](../shared/rng.js)，不要把随机源散落到其他路径。

验证至少包括：payload 类型/边界、玩家是否参与、是否轮到此人、当前阶段、资源/卡牌所有权、重复提交、目标是否合法、游戏是否结束。失败不应留下部分状态修改。

### 参赛者与观战者

用 [getGameViewer](../shared/game-viewer.js) 根据当前引擎的 `gameState.players` 和稳定 `playerId` 判断身份：状态或身份尚未就绪为 `pending`；匹配到玩家为 `participant`；已加载但没有匹配为 `spectator`。支持玩家数组与 Battle Line 的玩家 ID 映射，玩家对象均使用 `id`。不要用房间成员、房主身份或私有手牌是否存在来代替参与者判断。

例如房主 H 未入座，A / B / C 开始 For Sale：H 的投影仍包含 A / B / C，但没有 H。前端显示公开牌桌、玩家状态和结果，隐藏 H 的私人手牌与 Bid / Pass / Play Card；不能把缺少 H 当成 loading，也不能用 A 代替 H。`isHost` 独立判断，H 仍可重开或结束游戏并使用聊天。

共享 `GAME_ACTION` 处理器在调用引擎前拒绝所有非参与者；payload 中伪造 `playerId: A` 不改变会话身份。引擎仍负责自己的回合、阶段和动作验证。当前房间规则禁止新身份在对局进行中加入；开局前已加入的观战者可以刷新与重连，中途加入的产品规则尚未调整。

回归覆盖全部启用游戏的真实过滤场景渲染，以及真实 Socket 的普通观战者 / 未入座房主、开局、刷新重连、动作拒绝、聊天与房主管理。浏览器观战预览见 [docs/dev-scenarios.md](dev-scenarios.md)；预览与 Socket 自动化不能替代多人浏览器实测。

例如索引型动作应拒绝 `{ handIndex: -1 }`、小数、越界值和不属于当前玩家的操作；合法的 `{ handIndex: 0 }` 也只有在当前阶段允许时才能执行。前端禁用按钮不能替代这些检查。

### 隐藏信息与安全

- 所有房间/游戏出站状态经过 `getStateForPlayer` 或 `viewRoomForPlayer`，包括开始、重启、重连、观战与开发场景。
- 返回投影不能修改权威状态。手牌数量可公开，不等于牌面可公开；牌库顺序、秘密出价、目标等按规则过滤。
- 缺少投影方法的引擎拒绝加载；运行时缺少、失败或返回无效投影时拒绝发送，绝不回退原始状态。房间列表忽略无法安全投影的房间，不阻止健康房间的创建与加入。
- Socket 应用事件使用 [shared/events.js](../shared/events.js) 的常量。游戏动作类型放在游戏自己的共享常量中；不要把两者混为一谈。
- 平台处理器通过 `safeOn` / `onWithSession` 注册。身份从已认证会话取，不从动作 payload 的 `playerId` 取。
- `socketId` 只是当前连接。新增会话删除路径必须检查 `session.socketId === socket.id`，防止旧连接清掉新会话。
- 复用当前来源校验、限流、会话与日志机制；日志不写完整私有状态、令牌或秘密。

### 动作记录（聊天日志）

聊天兼作行动日志：每个改变公开局面的成功动作（含超时自动动作）都产生公开记录，平台把它们作为系统消息写入房间聊天历史。失败动作不追加记录。七款游戏都使用结构化记录 `{ code, params }`，前端按当前语言渲染，文字 `text` / `message` 只是回退。记录码和参数校验放在 `games/<id>/shared/feedback.js`，并在 [system-chat-message.js](../shared/system-chat-message.js) 注册。现有两条接入路径：

- **动作结果**（For Sale、No Thanks、High Society、Battle Line、Catan）：`processAction` 返回本次新增的 `chatMessages: [{ text, message: { code, params } }]`，读取器注册在 [gameChatMessages.js](../platform/server/src/utils/gameChatMessages.js)。适合一次动作产生多条有序记录。例如 No Thanks 拿牌后返回 `[taken, revealed]` 两条；拒绝拿牌返回 `record(R.passed, { name, card, count }, '…')`，而不是只返回一句写死语言的字符串。
- **状态记录**（Marrakech、Treasure Hunt）：引擎写入 `gameState.message` 与 `gameState.messageDescriptor = { code, params }`，平台的 `recordStateMessage`（[ChatHistory.js](../platform/server/src/core/ChatHistory.js)）在描述变化时追加一条，读取器在那里注册。每次动作最多一条记录。No Thanks、Battle Line 与 Catan 也用这条路径发布开局记录。
- 新游戏优先使用动作结果路径；无论哪条路径，都要在对应文件注册读取器，否则结构化记录不会显示。
- 只能让部分玩家知道的内容用 `privateMessages`（见 [Timer](game-timer.md)）；公开记录不能泄露手牌、秘密出价或牌库信息。Battle Line 的私密记录不会进入公开聊天。
- 旧测试或新游戏若仍返回纯文本，须补结构化记录并注册读取器，文案规则按 [i18n](i18n/README.md) 执行。

### 持久化

[RoomPersistence](../platform/server/src/core/RoomPersistence.js) 已支持 JSON 快照。`emitPerPlayer` 触发保存；未经过广播的状态变更须通过 `notifyRoomsMutated()` 通知。引擎不要自行写磁盘。

未设置 `ROOM_SNAPSHOT_PATH` 时，非测试环境默认写 `platform/server/data/rooms.snapshot.json`；显式空值关闭快照，当前 Render 部署如此。兼容性变更需检查快照版本与恢复语义，不承诺原子快照等于持久存储或不会丢失最近的防抖更新。

## 4. 前端接入

`frontend/index.js` 默认导出根组件，例如 `export { default } from './Board.jsx';`。

[GameMount](../platform/web/src/components/GameMount.jsx) / [Game 页面](../platform/web/src/pages/Game.jsx) 提供 `gameDef`、`initialRoomData`、`initialGameState`、`onBackToLobby`、`onBackToRoom`，并可传递预览属性。不会自动提供持续更新的 `gameState`、`sendAction` 或当前玩家身份。

组件使用 `useParams`（来自 `react-router`）、`useIdentity`、`useGameState` 和共享 socket：

```jsx
import { useParams } from 'react-router';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';

// 在游戏根组件中：
const { roomId } = useParams();
const currentPlayerId = useIdentity();
const { gameState, errorMsg } = useGameState({
    roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
});
const sendAction = (type, payload = {}) => {
    socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
};
```

这是接线片段，不是完整可运行的游戏。读取 [useGameState](../platform/web/src/hooks/useGameState.js) 的实际返回值来接入聊天、错误与房间操作；不要另造一套重复订阅。自建监听必须用同一个命名回调卸载，不调用不带回调的 `socket.off(event)`。

优先组合 `GameLayout`、`GameTopNav`、`GameHub`、共享 dialog 与主题样式。自定义 shell 仍遵守同样的导航、滚动和权限契约。不要把历史三栏或 player ring 当成每款游戏必需的结构。

适用于所有游戏的功能（离线玩家提示、断线横幅、导航、More 菜单等）只在平台层实现一次：挂在 `GameMount` 或共享组件上，通过共享 hook 读取状态，把判断逻辑放进 `platform/web/src/lib/` 中可用 Node 测试的纯函数。例如 `OfflinePlayersBanner` 由 `GameMount` 统一挂载，经 `useRoomPresence` 监听 `ROOM_UPDATED`，选择逻辑在 `lib/presence.js`，各游戏无需修改。确实只能按游戏区分的视觉处理可以延后，不要为此在每个 Board 里复制同一功能。

房间号与模式的显示由共享导航统一管理：手机与桌面都有 More，房间号可在 More 和 RoomPanel 复制；模式仅在 RoomPanel 设置页显示，且仅用于多模式游戏。游戏不传 `gameModeLabel`。`GameMount` 通过 `GameNavigationContext` 提供房间号（房间 `id` → 初始状态 `roomId`）与会话模式（初始状态 `mode` → 房间 `settings.mode` → 注册 `defaultMode`）。模式在进行中的房间内固定，变更须先回房间；开发 state factory 应在初始状态中写明非默认模式。

UI 具体要求见 [UI/UX 规范](ui-ux.md)。完整跨游戏快捷键仍待设计；不要复制全局 Enter 监听当作通用功能。

## 5. 场景与测试

至少提供 opening、主要阶段、终局和本次功能的边界场景。多个边界可以共用一个局面，例如 Battle Line 的 `dense-battlefield` 同时覆盖 Mud、Fog、满阵型、已占旗和弃牌堆溢出。

优先使用真实动作 replay；不自然可达的展示局面才用 state factory，并标明用途。`devScenarios.drift.test.mjs` 会自动发现每个 `games/*/frontend/devScenarios.js` 并用该游戏的引擎重放；每个场景还须满足三语 label 与 stage/topics 目录规则。完整格式、模式、URL 与浏览器步骤只在 [Dev Scenarios](dev-scenarios.md) 维护。

测试必须覆盖合法/非法动作、阶段推进、胜负/平局、随机确定性及玩家/对手/观战投影；平台路径有改动时补权限、重连、旧连接与持久化回归。场景可渲染不等于整局规则正确，也不替代实时联机检查。

测试输入必须是规则实际能产生的局面。写用例前先确认引擎自身的限制能否到达该输入；为通用性保留但不可达的分支不单独写用例。例如 Battle Line 每名玩家整局只能打出一张领袖（`player.usedLeader`），所以不写两张领袖同在一个阵型的用例；可达组合是单张领袖、领袖 + Companion Cavalry、领袖 + Shield Bearers、两张非领袖百搭牌。

端到端测试（`npm run test:e2e`，[e2e/](../e2e/)）只覆盖必须用真浏览器、真服务器才能确认的关键流程，CI 每次运行。它启动与 Render 相同配置的生产构建，用多个浏览器上下文模拟不同玩家，并检查每个浏览器实际收到的 Socket.IO 数据。现有用例：Battle Line 双人对局中每人只收到自己的手牌且牌库被遮蔽、刷新后恢复同一座位与手牌、320px 下大厅到对局页无横向滚动、页面回退路由与 CSP；[locales.spec.js](../e2e/locales.spec.js) 让每款启用游戏以最少人数走完大厅 → 游戏菜单 → 房间 → 对局，并在三种语言下检查 `<html lang>`、未翻译的裸 key（如 `seats.empty`）和控制台错误。新增游戏会自动纳入该检查。规则与投影的细节仍写成 vitest 单元测试；视觉与文案判断继续用 dev scenario。新增用例优先用 `getByRole` 按角色和名字找元素；文案取自语言 JSON，不写死。生产环境每个地址每分钟最多 30 个 Socket.IO 连接，因此语言切换走应用内设置，不重新加载页面。

## 交付清单

- [ ] 元数据、注册路径、规则与模式一致；必要的平台变更有明确理由。
- [ ] 引擎验证、玩家投影与测试完成；日志/广播没有泄漏隐藏信息。
- [ ] 前端选择、payload、按钮限制与后端规则一致。
- [ ] 完成 [UI/UX 验收](ui-ux.md#8-设计与验收流程)，记录实际视口、尺寸和已知限制。
- [ ] 顶栏、右边栏和 ☰ 在本游戏的每个主题里都清楚，按 [UI/UX 规范第 4 节](ui-ux.md#4-共享能力与布局选择) 的位置和状态逐项检查。
- [ ] 完成[观战页面设计与验收](ui-ux.md#61-观战页面)：主要阶段、响应式 dock、普通观众／未入座房主、无私人库存或游戏操作、终局结果关闭／重开；使用真实过滤场景并验证出站状态与私密消息。
- [ ] Dev scenario 覆盖新状态且加入 drift 测试；缺失的浏览器/实机验证明确记录。
- [ ] `npm test` 通过；前端改动另需零警告 lint、构建和实际浏览器验证。
- [ ] 对联网流程，检查建房、入座、开始、操作、重连与回房间；勿用静态场景代替。
- [ ] 更新游戏 README；布局较复杂时维护游戏自己的 `RESPONSIVE_UI.md`。
- [ ] 引用的第三方图标、图片或字体已确认许可，并在 [image-credits.txt](../platform/web/public/licenses/image-credits.txt) 写明作者、来源、许可和修改。npm 库的声明由构建自动写入 `/licenses/open-source.txt`。
- [ ] 清理本次临时 mockup 和截图，保留生产素材、规则原件和用户未授权删除的文件。
- [ ] 更新共享契约的唯一所属文档；待做项注明状态，不在多个文档复制完整说明。

CI 当前还运行 `npm audit --omit=dev`；这仅覆盖生产依赖。提交/推送前检查差异和验证结果，不以历史绿色结果代替本次验证。
