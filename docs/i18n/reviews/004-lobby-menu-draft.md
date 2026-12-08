# P04 — Lobby 与 GameMenu 完整流程草稿

2026-11-05。状态：**v3 已应用；两位 reviewer 的图标漏项已按用户要求修复，文案修订与字体诊断已完成，待用户检查**。见 [首次审查](005-p04-review.md)、[修订与诊断](006-p04-followup.md)；当前入口和编辑来源见文末“应用记录”。

当前实现已迁入三语JSON，旧批次适配器和草稿工具已清理。以下路径、数字和命令保留各阶段的历史证据；当前编辑来源及运行命令以 [基础统一记录](007-i18next-foundation.md)、[i18n文档](../README.md) 和最新截图索引为准。本文批准表仍用于核对文案。

2026-11-06：用户明确采纳基础审查第4项，Catan繁体brief末句改为“地圖與可選規則以房間設定為準。”，本文表格与正式JSON同步；其他句子不改。

## 隔离预览与截图（v3，应用前历史记录）

- 实际组件预览：`http://127.0.0.1:5183/for-sale?p01locale=en`；大厅：`http://127.0.0.1:5183/?p01locale=zh-TW`。使用 Settings 可切换三语及主题。
- 三语截图集：`http://127.0.0.1:5183/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/p04-draft/index.html#empty`。26 组/78 张截图，包括正常/等待/错误状态、房间列表、七款游戏顶部简介、桌面与深色。
- 真实 Lobby/GameMenu 源码由独立 Vite 服务在编译时套用本表草稿；不替换 DOM 文字，不复制页面布局。原 `src/pages/Lobby.jsx`、`GameMenu.jsx`、正式词典及原 Vite 配置保持不变。仅 5183 加入预览插件，5180 与生产构建不启用它。
- 启动：在 worktree 根用 Node 22.22.0 运行 `node platform/web/dev-copy-preview/start-p04.mjs`，需要本地后台 3180。插件按精确源码匹配，来源变动立即报错，不静默漏替换。保存本文草稿后可操作预览自动刷新；静态截图需重新运行截图脚本生成。
- 截图/模拟脚本：`node platform/web/dev-copy-preview/p04.browser-check.mjs`。结果在 `.browser-check/p04-draft/results.json`；在独立测试浏览器使用 ack/availability/成员列表 fixtures，正常创建通知使用本地真实请求并通过离开房间清理。三个创建截图的测试房号不同，其余数据一致；不伪造服务器拒绝已翻译。
- 26 组包括 Lobby 正常/连接中/不可用/未开放；菜单空/部分/非法/完整房号、创建/进入等待、超时、可用性、一个/多个/折叠房间列表、新建通知、七款简介、桌面/深色。另检查 300px 和矮横屏无整页横向溢出、英文单复数和行入口 aria、Settings 切换与正常服务不受影响。
- 完整规则正文、后台原始错误、Room 内容未被这份预览翻译。按用户要求，英文下隐藏重复的游戏名副标题（大厅卡片与菜单手机/桌面），简体/繁体保留英文副标题。已收到的通知/错误在现有组件仍为字符串，切换后重绘既有通知属于正式消息迁移的验收要求，不由此预览宣称已完成。
- 验证：Node 22.22.0 下 2,846 测试/177 文件通过，web lint 零警告，production build 通过，入口仍469.37kB；78张截图的浏览器无 pageerror。独立 Astra 审查尚未启动，按用户要求等其 review 后再询问。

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
| M01 nickname.placeholder | 不填则随机生成 | 不填则随机生成 | 不填則隨機生成 | Random nickname if blank |
| M02 roomCode.placeholder | 留空 = 创建新房间 | 不填则创建新房间 | 不填則建立新房間 | Create a new room if blank |
| M03 roomCode.incomplete | ⚠ 共需要4个字母/数字 | 请输入4位房间号（字母或数字，例如 A0B8） | 請輸入 4 位房間代碼（字母或數字，例如 A0B8） | Enter a 4-character room code (letters or numbers, e.g. A0B8) |
| M04 roomCode.invalid | 绕过按钮禁用后的格式错误 | 房间号必须为4位，仅可包含字母或数字（A–Z、0–9，例如 A0B8） | 房間代碼必須為 4 位，只能使用字母或數字（A–Z、0–9，例如 A0B8） | Room codes must contain exactly 4 characters: A–Z or 0–9 (e.g. A0B8). |
| M05 availability.checking | 正在获取游戏可用状态… | 正在检查游戏是否可用… | 正在確認遊戲是否可用… | Checking game availability… |
| M06 availability.unavailable | 当前游戏不可用整句 | 该游戏暂不可用，请返回大厅选择其他游戏 | 這個遊戲暫時無法使用，請返回大廳選擇其他遊戲 | This game is unavailable. Return to the lobby and choose another game. |
| M07 request.timeout | 连接服务器超时，请检查网络后重试 | 连接服务器超时，请检查网络后重试 | 連線逾時，請檢查網路後再試一次 | Connection timed out. Check your network and try again. |
| M08 roomCode.willCreate | 若房间不存在，会按此房号新建。 | 若房间不存在，会按此房号新建房间。 | 若房間不存在，會使用這組代碼建立新房間。 | A new room with this code will be created if it does not exist. |
| M09 request.creating | 正在创建… | 正在创建… | 正在建立… | Creating room… |
| M10 request.entering | 正在进入… | 正在进入… | 正在進入… | Entering room… |
| M11 room.createdMissing | 指定房间不存在，自动新建通知 | 房间 {roomCode} 不存在，已为你创建一个新房间 | 找不到房間 {roomCode}，已為你建立新房間 | Room {roomCode} did not exist. A new room has been created for you. |
| M12 savedRooms.count | 你在本游戏有 {count} 个已加入的房间 | 你已加入本游戏的 {count} 个房间 | 你已加入這個遊戲的 {count} 個房間 | You have joined {count} room(s) for this game |
| M13 savedRooms.code | Room {roomCode} | 房间 {roomCode} | 房間 {roomCode} | Room {roomCode} |
| M14 savedRooms.playing | 进行中 | 进行中 | 遊戲進行中 | In progress |
| M15 savedRooms.waiting | 等待中 | 等待中 | 等待中 | Waiting |
| M16 savedRooms.return | 整行入口 aria：回到房间 {roomCode} | 回到房间 {roomCode} | 返回房間 {roomCode} | Return to room {roomCode} |
| M17 menu.joinTab | 加入 / 创建 | 进入 / 创建 | 進入 / 建立 | Enter / Create |
| M18 menu.rulesTab | 游戏规则 | 游戏规则 | 遊戲規則 | Game rules |
| M19 menu.rulesHeading | 游戏介绍 / 规则 | 游戏介绍 / 规则 | 遊戲介紹 / 規則 | About / Rules |

M12 的 `room(s)` 仅用于草稿表示复数意图，不能原样显示。实际英文单复数由以下可编辑行读取，中文/繁体沿用 M12；零房间时整个列表不显示，不能误改为空状态提示。

| ID / key | 用途 | zh-CN | zh-TW | en |
| --- | --- | --- | --- | --- |
| M12.one savedRooms.one | 英文单数 | 沿用 M12 | 沿用 M12 | You have joined 1 room for this game |
| M12.other savedRooms.other | 英文复数 | 沿用 M12 | 沿用 M12 | You have joined {count} rooms for this game |

v2 用户反馈：M01/M02 按指定短句调整；英文 M02 补 a。M03/M04 台湾繁体使用“位”、不写“英文”，三语均增加 A0B8 示例；M04 错误框在隔离预览中左对齐。M17 与进入按钮统一。正式组件未应用这些修改。以后每条文案均附可编辑来源文件和行号，另列组件使用位置；行号按生成时源码计算，不手写猜测。可操作预览顶部可展开完整索引；截图 HTML 每个场景下列出相关文案，末尾附总索引。P04 的可编辑原文在本表（含 M12 单复数行），P01/P02 仍从各自 catalog/settingsCopy 读取。

警告/成功图标与译文分离；M03/M04 同样允许全字母或全数字。用户名、房间号保持原文。后端拒绝的原始 `res.error` 不属于一个万能译文：其所有平台房间错误需在公共反馈批次逐种对应描述符，未映射项必须列为未完成，不能用通用失败覆盖隐藏真实原因。

## 七款游戏入口名称与卡片简介

来源：各 `gameSpec.json`。名称仅为当前项目名称的三语显示提议，不声称为官方地域译名。ID 不改；英文游戏名作为 proper name 保留。英文下只显示一次游戏名，简体/繁体保留英文副标题。

| 游戏 ID | zh-CN 名称 / 卡片简介 | zh-TW 名稱 / 卡片簡介 | en name / card description |
| --- | --- | --- | --- |
| treasure-hunt | 寻宝之战 / 2–3人回合制棋盘策略游戏 | 尋寶之戰 / 2–3 人回合制棋盤策略遊戲 | Treasure Hunt / A turn-based strategy board game for 2–3 players |
| marrakech | 地毯商人 / 2–4人回合制棋盘策略游戏 | 地毯商人 / 2–4 人回合制棋盤策略遊戲 | Marrakech / A turn-based strategy board game for 2–4 players |
| battle-line | 战线 / 2人回合制卡牌策略游戏 | 戰線 / 雙人回合制策略卡牌遊戲 | Battle Line / A turn-based strategy card game for 2 players |
| catan | 卡坦岛 / 2–4人回合制资源管理策略游戏 | 卡坦島 / 2–4 人回合制資源管理策略遊戲 | Catan / A turn-based resource management strategy game for 2–4 players |
| no-thanks | 不了，谢谢！ / 3–7人轻量卡牌策略游戏 | 不了，謝謝！ / 3–7 人輕量策略卡牌遊戲 | No Thanks! / A light strategy card game for 3–7 players |
| high-society | 上流社会 / 3–5人竞拍卡牌的策略游戏 | 上流社會 / 3–5 人競標卡牌的策略遊戲 | High Society / An auction strategy game for 3–5 players |
| for-sale | 地产达人 / 3–6人拍卖策略游戏 | 地產達人 / 3–6 人拍賣策略遊戲 | For Sale / An auction strategy game for 3–6 players |

## 菜单顶部短介绍（rules.brief）

这些段落在完整规则正文之外，属于本次入口范围；保留现有玩法事实，不以翻译改变规则。简体沿当前源文，完整原文在各 shared/rules.js；以下列出对应繁体/英文草稿。

| 游戏 | zh-TW 草稿 | en 草稿 |
| --- | --- | --- |
| Treasure Hunt | 2–3 人在 9×9 棋盤上尋寶。你的出發點與藏寶點由上一位玩家秘密指定：你知道從哪裡出發，卻不知道寶藏在哪裡。玩家輪流放置障礙、移動棋子，最先找到自己寶藏的人獲勝。 | For 2–3 players on a 9×9 board. The previous player secretly assigns your starting point and treasure location: you know where to start, but not where your treasure is. Take turns placing obstacles and moving your piece. The first player to find their own treasure wins. |
| Marrakech | 2–4 人在馬拉喀什的市集鋪設地毯。每回合先調整阿薩姆（Assam）的方向，再擲骰移動、支付可能產生的費用，最後鋪上一張地毯。遊戲結束時，錢幣與可見地毯格數合計最高的人獲勝。 | For 2–4 players in the market of Marrakesh. Each turn, choose Assam's direction, roll to move, pay any fees due, and lay a rug. At the end, the player with the highest combined total of coins and visible rug squares wins. |
| Battle Line | 兩名玩家在 9 面旗幟前部署卡牌、組成陣型，爭奪任意 5 面旗幟或連續的 3 面旗幟。 | Two players deploy cards and build formations at nine flags, competing to claim any five flags or three adjacent flags. |
| Catan | 2–4 人運用木材 {{wood}}、磚塊 {{brick}}、羊毛 {{sheep}}、小麥 {{wheat}} 與礦石 {{ore}} 建設卡坦島。透過生產、交易和建造累積勝利點數，達到目標分數即可獲勝。地圖與可選規則以房間設定為準。 | For 2–4 players. Build Catan with wood {{wood}}, brick {{brick}}, wool {{sheep}}, grain {{wheat}} and ore {{ore}}. Gain victory points through production, trading and building. Reaching the target score wins the game. The map and optional rules follow the room settings. |
| No Thanks! | 3–7 人的輕量卡牌遊戲。玩家輪流決定是否拿走中央的數字牌。數字牌會增加分數，不拿牌就得支付籌碼，最後總分最低的人獲勝。 | A light card game for 3–7 players. Take turns deciding whether to take the number card in the centre. Cards add points, and passing costs a chip. The player with the lowest total score wins. |
| High Society | 3–5 人的競標遊戲。用有限的金錢爭取身分地位，但遊戲結束時，最窮的人會被逐出，失去獲勝資格。 | An auction game for 3–5 players. Bid your money for status, but the poorest player at the end is eliminated and disqualified from winning. |
| For Sale | 3–6 人的兩階段競標遊戲：先競標房產，再秘密出售房產換取支票。最後財富最多的人獲勝。 | A two-phase auction game for 3–6 players: first bid for properties, then secretly sell them for cheques. The player with the most wealth at the end wins. |

## 进入产品前的验收矩阵

每个页面以三语在 390×844、1440×900、最小宽度和矮横屏检查；深色按已有主题再核对。三语选择经 Settings 切换，而不是改字模拟。空/部分/完整房号、1/多房间、进行中/等待中、无服务/可用清单等待、创建中/进入中/成功/拒绝/超时分别有来源与真实触发步骤。主入口网络请求和服务器校验照旧。

本表 v3 已获用户确认并接入正式组件。用户进行应用后三语视觉验收后，再询问是否启动两位 Astra low/medium reviewer；未获得本次许可前不启动。

v2 手工编辑入口：预览顶部与截图 HTML 都提供74项文案/布局来源记录，可复制绝对路径及行号。只改表格对应语言列，保留列分隔符和参数占位符；保存后可操作预览自动刷新，静态截图通过 `node platform/web/dev-copy-preview/p04.browser-check.mjs` 重新生成。已模拟检查 M04 实际错误框为左对齐，三语房间号提示含 A0B8，普通5180页面仍使用原有文案。

v2 验证记录：78 张三语截图无 pageerror；所有来源行号均从当前文件计算，已验证保存草稿会触发可操作预览自动重载。首轮4-worker全量测试与截图同时执行，两个既有 spectatorBoards 场景超过5秒；未改超时或断言，改为2-worker单独重跑后2,847测试/177文件通过，lint零警告、build通过，生产入口仍469.37kB。用户保留的 P01 fallback 练习未代写；未启动 Astra reviewer。

v3 用户手工修订：保留 M08、M17、M19、游戏卡片简介、菜单 brief 的最新 Markdown 编辑；仅修正 High Society 英文简介的 `A auction` 为 `An auction`。已读取 For Sale、Marrakech、No Thanks、Treasure Hunt 的 rules.js 修改，简体 brief 按当前文件显示并列出直接编辑来源；Marrakech 正文格式调整保留。rules.js 正文的具体校对与三语迁移留到各游戏支持批次，本轮不扩大规则改动。英文重复副标题仅在隔离预览隐藏。今后每批采用两个独立、只读的 Astra low/medium reviewer：一个查遗漏与实际流程，一个逐条检查三语现有文案的语法、自然度、冗余、地区用语和一致性；仍在用户 review 后先询问并获许可才启动。

v3 验证：修复预览解析器只接受繁体全角分隔符的限制，兼容 `/` 与 `／` 并保留表内原文。全量2,848测试/177文件通过，web lint零警告，build通过（入口469.41kB，包含用户当前简体brief）。78张三语截图更新，无pageerror；实际断言覆盖七款英文卡片/手机菜单、桌面菜单的副标题显隐、Settings切换和当前简体brief。来源索引82项（新增简体brief与副标题显隐位置）。四个用户修改的rules.js与恢复副本逐文件hash一致；草稿表解析结果除已说明的A→An外一致。尚未将草稿接入正式页面，尚未启动两位reviewer。

## 应用记录（2026-11-04）

- 用户在收到“P04 确认后应用”的明确下一步说明后回复“ok, i think its fine for now”，据此确认 v3 并应用本批，不作为 Room 新译文或 reviewer 的授权。
- 运行来源：`platform/web/src/i18n/p04.js` 的 L01–L03、M01–M19（含英文单复数）、七款名称/卡片简介和繁体/英文 brief。简体 brief 仍读各游戏 `shared/rules.js`；用户对这些文件的修改保留，本批未修改规则正文。
- `Lobby.jsx` / `GameMenu.jsx` 使用现有 LocaleContext 即时取词；英文隐藏重复游戏名副标题。本地校验与超时错误保存 key，切语言保留输入并重新取词。M11 新建通知使用本地 `{ namespace: 'p04', key, params }` 描述符，在 Dialog 渲染时取词，保持通知 ID/到期时间；同一描述符按 key/参数去重。当前只产生 M11/roomCode 参数，不属于服务器消息协议迁移。
- 已移除隔离预览的源码转换插件。5180 是普通应用，5183 便利服务也直接运行相同正式代码；Markdown 不再是运行时文案源，保留为批准版本记录。实际编辑请以截图 HTML 中 `p04.js` / `p01.js` / `settingsCopy.js` / 简体 `rules.js` 的实时行号为准。
- 应用后截图：`http://127.0.0.1:5180/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/p04-applied/index.html`；脚本仍是 `node platform/web/dev-copy-preview/p04.browser-check.mjs`。27组/81张，新增明确标记的服务端拒绝状态；旧 `p04-draft` 截图为应用前历史证据。
- 已登记缺口：后台原始 `res.error` 及空错误时的既有 fallback、公共通知外壳 ARIA、完整规则正文/目录内文、Room 其余内容尚未迁移。服务端拒绝截图原样保留错误并标记后续公共反馈批次，不以本批词条应用宣称整个平台流程完成。
- 用户保留的 P01 fallback 练习仍未代写；本批未启动任何审查代理。
- 应用后验证：Node22.22.0 全量2,857测试/179文件通过；web lint零警告；production build通过，入口477.48kB。27场景/81张实际三语截图无pageerror，来源索引83项，普通5180和便利5183均运行正式组件且无草稿banner。已检查输入保留、本地校验/超时及M11通知在切语言后更新，通知DOM节点保留，受控后端拒绝显示原始原因并恢复提交。四个用户编辑的rules.js与应用前恢复副本hash完全一致。实现子任务由Luna/high完成静态词典及5项测试，协调者完成页面/通知整合、源码核对与全量验证；此实现委派不替代待用户许可的两份独立review。
