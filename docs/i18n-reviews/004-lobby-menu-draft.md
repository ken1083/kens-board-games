# P04 — Lobby 与 GameMenu 完整流程草稿

2026-11-04。状态：**仅草稿，未接入产品；范围已确认，译文尚未确认**。

阅读顺序：先看整合后的实际页面三语截图，再按状态核对本表。当前截图仍含中文，是未迁移的证据，不代表下列草稿已应用。后续逐项视觉 review 必须给隔离预览的真实组件截图，并明确标记草稿；不以替换 DOM 的方式伪造已实现效果。

基线：worktree 合入 main `72ad1f2`；已保留 Settings Panel 和 P01。P03 F01–F06 的提议沿用，不因为换表编号自动生效。

## 已确认词条

P01 中大厅标题/副标题、昵称、房间号、创建/进入、返回、格式正确提示等继续复用。P02 的 Settings 入口/主题/语言/快捷键不重新翻译。用户此前的副标题与字形选择照当前确认版本保留。

## Lobby / GameMenu 新词条

来源：`platform/web/src/pages/Lobby.jsx`、`GameMenu.jsx`。key 是拟定名称。

| ID / key | 使用状态或当前文字 | zh-CN 草稿 | zh-TW 草稿 | en 草稿 |
| --- | --- | --- | --- | --- |
| L01 lobby.comingSoon | 未 enabled：待开放 | 待开放 | 尚未開放 | Coming soon |
| L02 lobby.connecting | 正在连接 | 正在连接 | 連線中 | Connecting |
| L03 lobby.unavailable | 暂不可用 | 暂不可用 | 暫時無法使用 | Unavailable |
| M01 nickname.placeholder | 不填则随机生成 | 不填则随机生成 | 留空將自動產生暱稱 | Leave blank for a random nickname |
| M02 roomCode.placeholder | 留空 = 创建新房间 | 留空以创建新房间 | 留空即可建立房間 | Leave blank to create a room |
| M03 roomCode.incomplete | ⚠ 共需要4个字母/数字 | 请输入4位房间号（字母或数字） | 請輸入 4 碼房間代碼（英文字母或數字） | Enter a 4-character room code (letters or numbers) |
| M04 roomCode.invalid | 绕过按钮禁用后的格式错误 | 房间号必须是4个字符，仅能包含字母和数字（A–Z、0–9） | 房間代碼必須為 4 碼，只能使用英文字母或數字（A–Z、0–9） | Room codes must contain exactly 4 characters: A–Z or 0–9. |
| M05 availability.checking | 正在获取游戏可用状态… | 正在检查游戏是否可用… | 正在確認遊戲是否可用… | Checking game availability… |
| M06 availability.unavailable | 当前游戏不可用整句 | 该游戏暂不可用，请返回大厅选择其他游戏 | 這個遊戲暫時無法使用，請返回大廳選擇其他遊戲 | This game is unavailable. Return to the lobby and choose another game. |
| M07 request.timeout | 连接服务器超时，请检查网络后重试 | 连接服务器超时，请检查网络后重试 | 連線逾時，請檢查網路後再試一次 | Connection timed out. Check your network and try again. |
| M08 roomCode.willCreate | 若房间不存在，会按此房号新建。 | 若房间不存在，会按此房号新建。 | 若房間不存在，會使用這組代碼建立新房間。 | If no room exists with this code, a new room will be created. |
| M09 request.creating | 正在创建… | 正在创建… | 正在建立… | Creating room… |
| M10 request.entering | 正在进入… | 正在进入… | 正在進入… | Entering room… |
| M11 room.createdMissing | 指定房间不存在，自动新建通知 | 房间 {roomCode} 不存在，已为你创建一个新房间 | 找不到房間 {roomCode}，已為你建立新房間 | Room {roomCode} did not exist. A new room has been created for you. |
| M12 savedRooms.count | 你在本游戏有 {count} 个已加入的房间 | 你在本游戏有 {count} 个已加入的房间 | 你已加入這個遊戲的 {count} 個房間 | You have joined {count} room(s) for this game |
| M13 savedRooms.code | Room {roomCode} | 房间 {roomCode} | 房間 {roomCode} | Room {roomCode} |
| M14 savedRooms.playing | 进行中 | 进行中 | 遊戲進行中 | In progress |
| M15 savedRooms.waiting | 等待中 | 等待中 | 等待中 | Waiting |
| M16 savedRooms.return | 整行入口 aria：回到房间 {roomCode} | 回到房间 {roomCode} | 返回房間 {roomCode} | Return to room {roomCode} |
| M17 menu.joinTab | 加入 / 创建 | 加入 / 创建 | 加入／建立 | Join / create |
| M18 menu.rulesTab | 游戏规则 | 游戏规则 | 遊戲規則 | Game rules |
| M19 menu.rulesHeading | 游戏介绍 / 规则 | 游戏介绍 / 规则 | 遊戲介紹／規則 | About / rules |

M12 的 `room(s)` 仅用于草稿表示复数意图，不能原样显示。英文实际分别采用 `You have joined 1 room for this game` 和 `You have joined {count} rooms for this game`；中文/繁体同一模板。零房间时整个列表不显示，不能误改为空状态提示。列表展开/收起的 aria-expanded 已有，若新增额外 aria 文案需列入 review。

警告/成功图标与译文分离；M03/M04 同样允许全字母或全数字。用户名、房间号保持原文。后端拒绝的原始 `res.error` 不属于一个万能译文：其所有平台房间错误需在公共反馈批次逐种对应描述符，未映射项必须列为未完成，不能用通用失败覆盖隐藏真实原因。

## 七款游戏入口名称与卡片简介

来源：各 `gameSpec.json`。名称仅为当前项目名称的三语显示提议，不声称为官方地域译名。ID 不改；英文游戏名作为 proper name 保留。对中英文副标题是否同时显示，沿现有结构先不改布局。

| 游戏 ID | zh-CN 名称 / 卡片简介 | zh-TW 名稱／卡片簡介 | en name / card description |
| --- | --- | --- | --- |
| treasure-hunt | 寻宝之战 / 2–3人回合制棋盘策略游戏 | 尋寶之戰／2–3 人回合制棋盤策略遊戲 | Treasure Hunt / A turn-based strategy board game for 2–3 players |
| marrakech | 地毯商人 / 2–4人回合制棋盘策略游戏 | 地毯商人／2–4 人回合制棋盤策略遊戲 | Marrakech / A turn-based strategy board game for 2–4 players |
| battle-line | 战线 / 2人回合制卡牌策略游戏 | 戰線／雙人回合制策略卡牌遊戲 | Battle Line / A turn-based strategy card game for two players |
| catan | 卡坦岛 / 2–4人回合制资源管理与建设策略游戏 | 卡坦島／2–4 人回合制資源管理與建設策略遊戲 | Catan / A turn-based resource management and building game for 2–4 players |
| no-thanks | 不了，谢谢！ / 3–7人轻量卡牌策略游戏 | 不了，謝謝！／3–7 人輕量策略卡牌遊戲 | No Thanks! / A light strategy card game for 3–7 players |
| high-society | 上流社会 / 3–5人竞拍身份与挥霍金钱的卡牌游戏 | 上流社會／3–5 人競標身分地位、揮霍金錢的卡牌遊戲 | High Society / A card game of status auctions and lavish spending for 3–5 players |
| for-sale | 地产达人 / 3–6人拍卖策略游戏 | 地產達人／3–6 人拍賣策略遊戲 | For Sale / An auction strategy game for 3–6 players |

## 菜单顶部短介绍（rules.brief）

这些段落在完整规则正文之外，属于本次入口范围；保留现有玩法事实，不以翻译改变规则。简体沿当前源文，完整原文在各 shared/rules.js；以下列出对应繁体/英文草稿。

| 游戏 | zh-TW 草稿 | en 草稿 |
| --- | --- | --- |
| Treasure Hunt | 2–3 人在 9×9 棋盤上尋寶。你的起點與藏寶位置由上一位玩家秘密指定：你知道要從哪裡出發，卻不知道寶藏在哪裡。玩家輪流放置障礙、移動棋子，最先找到自己寶藏的人獲勝。 | For 2–3 players on a 9×9 board. The previous player secretly assigns your starting point and treasure location: you know where to start, but not where your treasure is. Take turns placing obstacles and moving your piece. The first player to find their own treasure wins. |
| Marrakech | 2–4 人在馬拉喀什的市集鋪設地毯。每回合先調整阿薩姆（Assam）的方向，再擲骰移動、支付可能產生的費用，最後鋪上一張地毯。遊戲結束時，錢幣與可見地毯格數合計最高的人獲勝。 | For 2–4 players in the markets of Marrakech. Each turn, choose Assam's direction, roll to move, pay any fees due, and lay a rug. At the end, the player with the highest combined total of coins and visible rug squares wins. |
| Battle Line | 兩名玩家在 9 面旗幟前部署卡牌、組成陣型，爭奪任意 5 面旗幟或連續的 3 面旗幟。 | Two players deploy cards and form formations at nine flags, competing to claim any five flags or three adjacent flags. |
| Catan | 2–4 人運用木材 {{wood}}、磚塊 {{brick}}、羊毛 {{sheep}}、小麥 {{wheat}} 與礦石 {{ore}} 建設卡坦島。透過生產、交易和建造累積勝利點數，達到目標分數即可獲勝。地圖與可選規則依房間設定為準。 | For 2–4 players. Build Catan with wood {{wood}}, brick {{brick}}, wool {{sheep}}, grain {{wheat}} and ore {{ore}}. Gain victory points through production, trading and building; reaching the target score wins the game. The map and optional rules follow the room settings. |
| No Thanks! | 3–7 人的輕量卡牌遊戲。玩家輪流決定是否拿走中央的數字牌。數字牌會增加分數，不拿牌就得支付籌碼，最後總分最低的人獲勝。 | A light card game for 3–7 players. Take turns deciding whether to take the number card in the centre. Cards add points, and passing costs a chip. The player with the lowest total score wins. |
| High Society | 3–5 人的競標遊戲。用有限的金錢爭取身分地位，但遊戲結束時，最窮的人會被逐出，失去獲勝資格。 | An auction game for 3–5 players. Bid your limited money for status, but the poorest player at the end is eliminated and cannot win. |
| For Sale | 3–6 人的兩階段競標遊戲：先競標房產，再秘密出售換取支票。最後財富最多的人獲勝。 | A two-phase auction game for 3–6 players: first bid for properties, then secretly sell them for cheques. The player with the most wealth at the end wins. |

## 进入产品前的验收矩阵

每个页面以三语在 390×844、1440×900、最小宽度和矮横屏检查；深色按已有主题再核对。三语选择经 Settings 切换，而不是改字模拟。空/部分/完整房号、1/多房间、进行中/等待中、无服务/可用清单等待、创建中/进入中/成功/拒绝/超时分别有来源与真实触发步骤。主入口网络请求和服务器校验照旧。

本表仍待文案确认；正式组件尚未接入这些新 key。用户 review 应配合明确标记的隔离页面三语预览；用户 review 后再询问是否启动 Astra low/medium 审查。
