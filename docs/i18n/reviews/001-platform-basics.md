# P01 — 平台基础文案 review

日期：2026-11-03。版本：v2。状态：**用户已批准应用；已接入对应控件，等待逐项视觉复核**。

2026-11-06：用户明确要求修复基础审查第2项，字幕繁体“游戲”修正为“遊戲”，下表同步该已批准修订；原发现见[独立审查](008-foundation-review.md)。

v2 补齐导航按钮的短标签、hover（title）、读屏名称（aria-label）及动态反馈；保留用户对 02 副标题和 05 格式提示的当前编辑，不将文件编辑自动记录为整批确认。

工作目录：`D:/OnlineGames/.worktrees/bilingual-i18n`。

本批只审查下列平台名称、入口、身份和通用动作，不代表全站文案已经清点完毕。确认本表不等于确认 T1 技术实现、其余译文、布局或发布。后续按实施计划继续 T0 清单，再提交 T1 的具体接口与行为供 review。

## 文案对照

key 是拟定翻译键，不是现有产品代码。来源路径相对于 worktree 根目录；相同行为在多个位置出现时，实施阶段还需核对完整调用范围。

| ID / 拟定 key | 当前文字 | 简体中文 zh-CN 草稿 | 繁體中文（台灣）zh-TW 草稿 | English 草稿 | 场景 / 来源 |
| --- | --- | --- | --- | --- | --- |
| 01 platform:lobby.title | 游戏大厅 | 游戏大厅 | 遊戲大廳 | Game lobby | `platform/web/src/pages/Lobby.jsx` 标题 |
| 02 platform:lobby.subtitle | Ken's Board Games · 选择一款你想玩的游戏 | Ken's Board Games · 和朋友一起玩游戏吧 | Ken's Board Games · 和朋友一起玩遊戲吧 | Ken's Board Games · Play with your friends | 同文件副标题；品牌原样保留 |
| 03 platform:room.nickname | 您的名称 (Nickname) | 昵称 | 暱稱 | Nickname | `pages/GameMenu.jsx` 玩家名称字段 |
| 04 platform:room.code | 房间号码 (Room Code) | 房间号 | 房間代碼 | Room code | `pages/GameMenu.jsx` 房间字段 |
| 05 platform:room.codeFormatValid | ✓ 房间号有效 | ✓ 房间号格式正确 | ✓ 房間代碼格式正確 | ✓ Room code format is valid | 同文件格式提示；只表示格式，不表示房间存在；图标由界面独立呈现 |
| 06 platform:room.enter | 进入房间 | 进入房间 | 進入房間 | Enter room | 同文件提交按钮；输入的房间不存在时当前服务器可能创建房间，保留 Enter 而不暗示已确认房间存在 |
| 07 platform:room.create | 创建房间 | 创建房间 | 建立房間 | Create room | 同文件空房间号时的提交按钮 |
| 08 common:back | 返回 | 返回 | 返回 | Back | `pages/GameMenu.jsx`、`pages/Room.jsx` 可见短标签；完整目的地见 23、09 |
| 09 platform:navigation.backToLobby | 回到大厅 | 返回大厅 | 返回大廳 | Back to lobby | `components/game/GameTopNav.jsx`、`pages/Room.jsx` |
| 10 platform:room.leave | 离开房间 | 离开房间 | 離開房間 | Leave room | `pages/Room.jsx` 离开入口；与仅导航返回区别，实施前按原行为验证 |
| 11 platform:room.settings | 房间设置 | 房间设置 | 房間設定 | Room settings | `pages/Room.jsx`、`components/game/GameTopNav.jsx` |
| 12 platform:room.members | 成员 | 成员 | 房間成員 | Members | `components/game/RoomPanel.jsx` 成员页；带人数的形式以后续插值批次 review 为准 |
| 13 platform:room.player | 玩家 | 玩家 | 玩家 | Player | `components/game/RoomPanel.jsx` 成员角色 |
| 14 platform:room.spectator | 观众 | 观众 | 觀戰者 | Spectator | 同文件非参赛成员角色；状态“观战中”另列 |
| 15 common:you | YOU / 你 | 你 | 你 | You | `pages/Room.jsx` 自己的身份标记、`components/game/RoomPanel.jsx` |
| 16 platform:room.spectating | 观战中 | 观战中 | 觀戰中 | Spectating | `pages/Room.jsx` 观战状态；带人数或额外提示的整句尚待 review |
| 17 platform:help.keyboard | 快捷键 | 快捷键 | 快速鍵 | Keyboard shortcuts | `components/game/GameTopNav.jsx`、RoomPanel.jsx |
| 18 common:confirm | Confirm | 确定 | 確定 | Confirm | `components/Dialog.jsx` 通用确认按钮；终止/删除等具体行为可采用专属动作词，须在对应弹窗批次 review |
| 19 common:cancel | Cancel / 取消 | 取消 | 取消 | Cancel | 同文件及 `pages/Room.jsx` 改名取消 |
| 20 platform:room.copyCode | 复制房间号 | 复制房间号 | 複製房間代碼 | Copy room code | `components/game/GameTopNav.jsx`、`pages/Room.jsx`；含实际房间号的 aria 整句后续单列 |
| 21 common:copied | 已复制 | 已复制 | 已複製 | Copied | `components/game/RoomPanel.jsx`、GameTopNav.jsx 状态反馈 |
| 22 common:copyFailed | 复制失败，请手动复制 | 复制失败，请手动复制 | 複製失敗，請手動複製 | Copy failed. Please copy it manually | `components/game/GameTopNav.jsx`、`pages/Room.jsx` 通用错误；2026-11-04 用户指定英文，不加末尾句号；带房间号版本另行 review |
| 23 platform:navigation.backToGameMenu | 返回游戏菜单 | 返回游戏菜单 | 返回遊戲選單 | Back to game menu | `pages/Room.jsx` 返回按钮的 title 和 aria-label；目的地 `/:gameId` |
| 24 platform:navigation.lobbyShort | 大厅 | 大厅 | 大廳 | Lobby | `pages/Room.jsx` 大厅按钮可见短标签；title/aria 使用 09，不用短标签代替 |
| 25 platform:room.leaveShort | 离开 | 离开 | 離開 | Leave | `pages/Room.jsx` 离开按钮可见短标签；title/aria 使用 10 |
| 26 platform:room.copyCodeNamed | 复制房间号 {roomCode} | 复制房间号 {roomCode} | 複製房間代碼 {roomCode} | Copy room code {roomCode} | `pages/Room.jsx`、GameTopNav.jsx、RoomPanel.jsx 复制按钮 aria；参数原样保留 |
| 27 platform:room.codeCopied | 房间号已复制 | 房间号已复制 | 已複製房間代碼 | Room code copied | GameTopNav.jsx 复制成功后 aria；sr-only 简短状态复用 21 |
| 28 platform:room.copyFailedNamed | 复制失败，请手动复制 {roomCode} | 复制失败，请手动复制：{roomCode} | 複製失敗，請手動複製：{roomCode} | Could not copy. Please copy this room code manually: {roomCode} | RoomPanel.jsx 带具体房间号的错误反馈 |
| 29 platform:theme.toLight | 切换到亮色模式 / Toggle theme | 切换到浅色模式 | 切換為淺色模式 | Switch to light mode | `components/ThemeToggle.jsx` 当前深色时 title/aria 草稿；aria 改用明确目标，不再只说 Toggle theme |
| 30 platform:theme.toDark | 切换到暗色模式 / Toggle theme | 切换到深色模式 | 切換為深色模式 | Switch to dark mode | 同文件当前浅色时 title/aria 草稿 |
| 31 platform:navigation.more | 更多操作 | 更多操作 | 更多操作 | More actions | GameTopNav.jsx 图标按钮和 popover 的 aria |
| 32 platform:room.openPanelShortcut | 打开房间面板（O） | 打开房间面板（O） | 開啟房間面板（O） | Open room panel (O) | GameTopNav.jsx 成员入口 hover；按键 O 保留 |

## 同一按钮的完整文案配套

以下明确每个显示位置的归属；相同文案可以复用 key，但每个位置都要在清单中验收。单纯 hover 隐藏的文案也必须 review。

| 页面 / 控件 | 可见文字 | hover（title） | 读屏名称（aria-label） | 行为 |
| --- | --- | --- | --- | --- |
| Room 返回 | 08：返回 / 返回 / Back | 23：返回游戏菜单 / 返回遊戲選單 / Back to game menu | 同 23 | 回到当前游戏的菜单 `/:gameId` |
| Room 大厅 | 24：大厅 / 大廳 / Lobby | 09：返回大厅 / 返回大廳 / Back to lobby | 同 09 | 回到全站游戏大厅 `/` |
| Room 离开 | 25：离开 / 離開 / Leave | 10：离开房间 / 離開房間 / Leave room | 同 10 | 调用离开房间流程，与仅返回不同 |
| Room 房间号 | 实际房间号，不翻译 | 20：复制房间号 / 複製房間代碼 / Copy room code | 26：含实际房间号的完整名称 | 复制房间号，反馈见 21、22 |
| GameMenu 返回 | 08 | 当前没有 title；建议补用 09，需本批确认 | 当前由正文命名；建议补用 09，需本批确认 | 回到 `/`；虽然同样叫“返回”，目的地不同 |
| 对局 More 的大厅入口 | 09 完整文案 | 当前无 title，无需为重复文字新增 | 当前由正文命名，使用译后正文 | 回到 `/`，既有确认提示另批审查 |
| 主题图标 | 图标，无可见文字 | 深色时 29，浅色时 30 | 与 title 相同 | 切换主题，目标随当前状态改变 |

响应式检查：Room 返回文字在小屏可能隐藏，title/aria 仍使用 23；离开和大厅短标签在窄屏隐藏时，仍保留完整的 10/09。触屏不能依靠 hover 作为唯一可访问名称。

## 后续批次的清点要求

每个控件按“正文／短标签／title／aria-label、aria-description／alt、SVG title／sr-only、成功与失败反馈”逐项记录；不存在的位置明确写无，不能默认翻译按钮正文就覆盖其他位置。长短文本复用只有在语义、目的地和上下文一致时才成立。

## Review 重点

- 台湾繁体按当地表达起草，例如“建立房間”“房間代碼”“暱稱”“快速鍵”；句式按语境调整，语义自然相同的短词不强行改写。
- “Game lobby”是游戏选择大厅；某款游戏的等待房间不复用这个名称。
- 成员（所有人）、玩家（参赛者）、观众/觀戰者（非参赛者）区分清楚，人数统计含义不因翻译改变。
- 05 修正了当前提示的语义：只验证格式，未验证房间存在。此修改也必须经过本批 review。
- 本批没有字体或布局变更。三语实机排版在实施阶段另给预览，尤其检查“房間代碼”“Keyboard shortcuts”的长度。

## 确认记录

- 用户确认：2026-11-03 用户明确要求“ok, apply them, show me the result, i will check it one by one”，授权应用当前 v2。02 和 05 保留当前确认文字。
- 已应用：32 条均进入三语 catalog；对应平台独立文案接入组件。16“观战中”暂仅在 catalog/预览，现有较长观战整句及带人数形式尚未审核，不以片段替换扩大范围。
- 查看：`http://127.0.0.1:5180/dev-ui/shared/p01-copy?item=23&p01locale=en`。Previous/Next 或编号菜单逐项检查；导航示例提供三语切换，打印 hover/ARIA 并可实际悬停。
- 当前只使用 P01 的作用域 provider；正式界面默认简体中文，开发 URL 参数 p01locale 用于检查。浏览器偏好、正式切换入口、跨导航语言保留、后端消息及全站 i18next 属于后续 T1/T2/T3，不视为完成。
- 上条记录的是 P01 首轮状态；后续 P02 设置功能已接入浏览器语言偏好和跨导航保存，P01Provider 跟随全局语言。后端消息、全站 i18next 和未审核文案仍未迁移，见 002-settings.md。
- 验证：Node 22.22.0 下 2,805 测试/169 文件通过；web lint 零警告，build 通过但保留基线大 chunk 提示。真实浏览器检查 96 条译文、5 视口×3 语言的预览、三语实际 Lobby/GameMenu/Room，无 pageerror。独立代码审查无可操作问题。未做真机/实际读屏验收。
- 反馈可按 ID 指定，例如“04 繁体改为……”。确认后冻结该版本；有实质修改时生成新版本重新送审。
