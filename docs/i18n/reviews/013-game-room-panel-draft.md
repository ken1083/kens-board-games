# 对局公共界面第二批 · 更多与房间面板

已接入三语正式词典。七款游戏共用顶栏、更多菜单、房间面板和快捷键的共用提示。
Catan 与不了，谢谢！另有游戏设置。战线有经典和战术模式说明。
英文菜单和页签使用 `Shortcuts`。「更多」菜单的操作文字左对齐，房间设置页签
保留滑杆图标。

## 新文案

| 草稿 ID | 当前源码 | 简中 | 繁中 | English |
| --- | --- | --- | --- | --- |
| room | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L38) | 房间 | 房間 | Room |
| inGame | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L123) | 游戏进行中 | 遊戲進行中 | Game in progress |
| intel | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L136) | 玩家信息 | 玩家資訊 | Player info |
| memberCount | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L193) | 成员 · {{count}} | 房間成員 · {{count}} | Members · {{count}} |
| restart | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L197) | 重开一局 | 重新開局 | Restart game |
| end | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L198) | 终止游戏 | 結束遊戲 | End game |
| confirmRestart | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L104) | 确定重开一局吗？当前对局进度将丢失。 | 確定要重新開局嗎？目前的對局進度會遺失。 | Restart the game? Current progress will be lost. |
| confirmEnd | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L98) | 确定终止游戏吗？ | 確定要結束遊戲嗎？ | End the game? |
| confirmLobby | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L110) | 确定返回大厅吗？对局会继续。 | 確定要返回大廳嗎？對局會繼續進行。 | Return to the lobby? The game will continue. |
| onlineCount | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L58) | {{online}}/{{total}} 在线 | {{online}}/{{total}} 在線上 | {{online}}/{{total}} online |
| drag | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L75) | 拖动以移动面板 | 拖曳以移動面板 | Drag to move panel |
| close | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L79) | 关闭房间面板 | 關閉房間面板 | Close room panel |
| tabs | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L83) | 房间面板页签 | 房間面板分頁 | Room panel tabs |
| loading | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L101) | 正在加载房间成员… | 正在載入房間成員… | Loading room members… |
| players | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L102) | 玩家 | 玩家 | Players |
| spectators | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L102) | 观战者 | 觀戰者 | Spectators |
| noPlayers | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L116) | 暂无玩家 | 目前沒有玩家 | No players yet |
| noSpectators | [RoomPanel.jsx](../../../platform/web/src/components/game/RoomPanel.jsx#L116) | 暂无观战者 | 目前沒有觀戰者 | No spectators yet |
| fixedPlayers | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L72) | 固定 {{count}} 位玩家。观战者不计入玩家人数。 | 固定 {{count}} 位玩家。觀戰者不計入玩家人數。 | Exactly {{count}} players. Spectators are not counted. |
| playerRange | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L72) | 支持 {{min}}–{{max}} 位玩家。观战者不计入玩家人数。 | 支援 {{min}}–{{max}} 位玩家。觀戰者不計入玩家人數。 | Supports {{min}}–{{max}} players. Spectators are not counted. |
| modeFallback | [GameTopNav.jsx](../../../platform/web/src/components/game/GameTopNav.jsx#L73) | 当前对局使用的规则模式。 | 目前對局採用的規則模式。 | The rule set for the current game. |
| classic | [gameSpec.json](../../../games/battle-line/gameSpec.json#L19) | 经典模式只使用 60 张部队牌。 | 經典模式只使用 60 張部隊牌。 | Classic uses only the 60 troop cards. |
| tactics | [gameSpec.json](../../../games/battle-line/gameSpec.json#L20) | 战术模式使用 60 张部队牌和 10 张战术牌。补牌时，两个牌库都有牌才可选择从哪个牌库抽牌。只剩一个牌库有牌时，自动从该牌库抽牌。详情见游戏规则。 | 戰術模式使用 60 張部隊牌和 10 張戰術牌。補牌時，兩個牌庫都有牌才可選擇從哪個牌庫抽牌。只剩一個牌庫有牌時，會自動從該牌庫抽牌。詳情見遊戲規則。 | Tactics uses 60 troop cards and 10 tactics cards. When drawing, choose a deck if both have cards left. If only one deck has cards left, draw from it automatically. See the game rules for details. |
| on | [Catan variants.js](../../../games/catan/shared/variants.js#L231) · [No Thanks Board.jsx](../../../games/no-thanks/frontend/Board.jsx#L145) | 开 | 開 | On |
| off | [Catan variants.js](../../../games/catan/shared/variants.js#L231) · [No Thanks Board.jsx](../../../games/no-thanks/frontend/Board.jsx#L145) | 关 | 關 | Off |
| shortcutPause | [KeyBindingsList.jsx](../../../platform/web/src/components/game/KeyBindingsList.jsx#L29) | 快捷键何时暂停 | 快速鍵何時暫停 | When shortcuts pause |
| shortcutOverlays | [KeyBindingsList.jsx](../../../platform/web/src/components/game/KeyBindingsList.jsx#L32) | 输入文字、使用输入法组字，或打开菜单或弹窗时，棋盘快捷键会暂停。面板内的导航和按键操作仍可使用。 | 輸入文字、使用輸入法組字，或開啟選單或彈出視窗時，遊戲區的快速鍵會暫停。面板內仍可用鍵盤導覽及操作按鈕。 | Game shortcuts pause while you type, use an input method, or have a menu or dialog open. You can still use the keyboard to navigate and operate controls in the panel. |
| shortcutModifiers | [KeyBindingsList.jsx](../../../platform/web/src/components/game/KeyBindingsList.jsx#L33) | Ctrl、Alt 或 Meta 组合键不会触发游戏快捷操作。按住按键也不会重复触发。 | 搭配 Ctrl、Alt 或 Meta 的按鍵組合不會觸發遊戲快速鍵。長按按鍵也不會重複觸發。 | Game shortcuts ignore Ctrl, Alt and Meta combinations. Holding a key does not repeat the action. |

## 复用正式词条

| 显示位置 | 现有词条 | 来源起点 |
| --- | --- | --- |
| 顶栏与房间面板的游戏名 | `games:<game>.name`，每种语言显示一个名称 | [简中 games.json](../../../platform/web/src/i18n/locales/zh-CN/games.json#L1) |
| 房间设置入口和页签 | `room:settings` | [英文 room.json](../../../platform/web/src/i18n/locales/en/room.json#L118) |
| 成员入口、当前身份和徽章 | `room:members`、`room:player`、`room:spectator`、`common:you`、`room:identity.host`、`room:connection.offline` | [英文 room.json](../../../platform/web/src/i18n/locales/en/room.json#L8) |
| 人数、模式和快捷键入口 | `room:configuration.playerCount`、`room:configuration.playerCountOption`、`room:configuration.mode`、`common:help.keyboard`、`room:openPanelShortcut` | [英文 room.json](../../../platform/web/src/i18n/locales/en/room.json#L43) |
| 复制房号及成功／失败 | `room:copyCodeNamed`、`room:codeCopied`、`room:copyFailedNamed`、`common:copied`、`common:copyFailed` | [英文 room.json](../../../platform/web/src/i18n/locales/en/room.json#L123) |
| Catan 地图及其他设置、不了，谢谢！的两项设置 | `games:<game>.roomSettings`，含标签、说明和选项 | [英文 games.json](../../../platform/web/src/i18n/locales/en/games.json#L75) |
| 战线经典与战术的显示名称 | `games:battle-line.roomModes`，设置值保留 `CLASSIC` / `TACTICS` | [英文 games.json](../../../platform/web/src/i18n/locales/en/games.json#L13) |

## 预览和验收

运行 `node platform/web/i18n-review/game-room-panel/browser-check.mjs`，预览和正式
词条行号写入 `.browser-check/game-room-panel-applied/index.html`。上方表格保留
原草稿对应的源码位置。

- 用地产达人带离线观战者的场景核对成员身份、房主徽章、在线数量和长昵称。
- 模拟成员尚未返回、无玩家／无观战者、复制失败，验证对应提示。
- 用 Catan 池塘场景核对地图设置和值，展开地图帮助并与房间页文案逐条对照。
- 用不了，谢谢！核对两项设置，用战线的两个模式核对固定人数和模式帮助。
- 共享快捷键页签和暂停说明在本批。七款游戏各自的操作名、触发条件和关闭顺序较多，
  需要单独给一组草稿和实页截图。之后再处理聊天和平台异常反馈。
