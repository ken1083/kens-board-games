# P03 — 表单补充、main 差异与稀有状态清单

2026-11-04。状态：**草稿，未应用新译文，待用户 review**。

核对版本：worktree `0befcb6`（基于 f232ef4，含 P01/P02），main `72ad1f2`。本轮只改用户明确指定的 P01-22 英文；没有合并 main 或把本表译文直接接入产品。

## 当前系统事实

SettingsPanel 已实现全站入口、语言/主题本地偏好、语言自动匹配、跨标签同步、document.lang、S 快捷键、弹窗焦点/输入法保护与固定游戏主题说明。LocaleProvider 拥有语言，P01Provider 跟随；不能再说“只在开发 URL 预览语言”或新建第二套偏好状态。i18next、全量规则和后台消息仍未迁移。

语言选项按用户既有决定显示“简体中文 / 繁體中文 / English”，其中繁体仍为 zh-TW。本轮不恢复“（台灣）”后缀。

## 表单漏项：拟定译文，尚未应用

以下都在 `platform/web/src/pages/GameMenu.jsx`，既存平台表单范围中尚未接入 P01。之前 32 条并未覆盖完整表单，但未逐项登记后续清单属于遗漏，现归本批。不能将 P01 的“格式正确”视为其他输入状态也完成翻译。

| ID / 拟定 key | 当前文字/用途 | zh-CN 草稿 | zh-TW 草稿 | en 草稿 |
| --- | --- | --- | --- | --- |
| F01 platform:menu.nicknamePlaceholder | 不填则随机生成 | 不填则随机生成 | 留空將自動產生暱稱 | Leave blank for a random nickname |
| F02 platform:menu.codePlaceholder | 留空 = 创建新房间 | 留空以创建新房间 | 留空即可建立房間 | Leave blank to create a room |
| F03 platform:menu.codeIncomplete | ⚠ 共需要4个字母/数字 | 请输入4位房间号（字母或数字） | 請輸入 4 碼房間代碼（英文字母或數字） | Enter a 4-character room code (letters or numbers) |
| F04 platform:menu.checkingAvailability | 正在获取游戏可用状态… | 正在检查游戏是否可用… | 正在確認遊戲是否可用… | Checking game availability… |
| F05 platform:menu.unavailable | 该游戏暂不可用，请返回大厅选择其他游戏 | 该游戏暂不可用，请返回大厅选择其他游戏 | 這個遊戲暫時無法使用，請返回大廳選擇其他遊戲 | This game is unavailable. Return to the lobby and choose another game. |
| F06 platform:menu.requestTimeout | 连接服务器超时，请检查网络后重试 | 连接服务器超时，请检查网络后重试 | 連線逾時，請檢查網路後再試一次 | Connection timed out. Check your network and try again. |

F03 是恰好四个 A–Z/0–9 字符，可以全数字或全字母，不要求两者都出现。警告图标应与译文分开，只出现一次。实际校验错误（绕过禁用按钮时）“房间号必须是4个字符，仅能包含字母和数字 (A-Z, 0-9)”还需整句翻译，不与短提示混算。

## main 增量：需在合入行为后定位，不照旧 worktree 翻译

| 提交 / 对象 | 需要补入文案清单的内容 | 特别检查 |
| --- | --- | --- |
| 72ad1f2 / GameMenu | 正在创建…、正在进入…；若房间不存在，会按此房号新建。 | 同时检查 isLoading/aria-busy、禁用输入、超时恢复；与成功创建通知区别 |
| 72ad1f2 / GameMenu | 已加入房间标题/计数、Room {code}、进行中/等待中、回到房间 {code} | 整行入口 aria 与正文、长房号/人数、空与多房间状态 |
| cb1713f / Room | HOST→房主、离线、观众列表的房主/本人标记；就座计数和在线人数 | 玩家/观众/房主状态不是一个维度，三语都按同样角色验证 |
| cb1713f / Room | 缩减人数标题“改为 {count} 人？”、受影响姓名/座位说明、“确认修改/取消” | 参数用 count、姓名数组，不先把姓名用中文顿号拼成可翻译参数 |
| cb1713f / Room | “仍有玩家离线”、继续开始的影响说明、“继续等待/仍然开始” | 权限、断线恢复、确认期间人数变化后的 stale guard |
| cb1713f / Room | 房主/受影响成员的缩减人数结果提示；离线座位保留提示 | 切换语言时保留事实与提示时效；不能只保存最终中文 message |
| 46ac86a / Room | 输入法组字中 Enter/Escape 保留编辑 | 没有新增正文，但切换语言/改名的模拟验收需保留此行为 |
| 6bbc165 / Lobby | DevPanel 改为 DEV-only lazy import，生产包移除场景依赖 | 不是新增产品译文；保留该构建边界，开发工具文字不冒充产品漏翻 |

尚未自动合并这些 main 提交；未来合并按当前 SettingsButton/P01 的接入重新解冲突，不回退为旧 ThemeToggle/未翻译按钮。

## 隐藏状态核对与复现矩阵

| 状态 | 实际来源 | 建议模拟方式 | 要检查的文案 |
| --- | --- | --- | --- |
| 启动失败 | main.jsx /api/session | 拦截 session 返回 503 | Unable to start the game. Please refresh.；React/语言 provider 尚未挂载，需独立 locale-aware 启动路径 |
| 大厅正在连接/不可用 | Lobby/RoomContext | 延迟 GAMES_AVAILABLE / 发送空清单 | 正在连接、暂不可用、待开放 |
| 菜单空/部分/完整房间号 | GameMenu | 正常输入空、AB、AB12 | 两个 placeholder、未满四位提示、格式正确、main 的新建说明 |
| 菜单等待/失败/超时 | GameMenu ack | 拦截 JOIN_OR_CREATE_ROOM ack；返回 error 或等待超过8秒 | worktree 当前等待按钮未变文字；main 有正在创建/进入；错误、恢复可重试 |
| 房间重连中/失败 | Room REJOIN_ROOM | 独立浏览器会话，拦截 ack 和相关重连请求 | 正在进入房间、超时/恢复失败、重试、返回菜单 |
| 房间断线/恢复 | Room socket subscription | disconnect/connect 本地测试 socket | 持续断线提醒、恢复清除、房间和座位保留 |
| 复制失败 | Room/More/RoomPanel | clipboard.writeText 拒绝且 execCommand 返回 false | P01-22 新英文；带房号版本 P01-28 尚未获得同样修改授权 |
| 游戏模块加载 | GameMount Suspense | 拦截/延迟单款 board JS 模块 | 游戏加载中…；必须实际命中加载分支 |
| 游戏不可加载 | Game 路由 / GameMount | 未注册游戏 play 路由、组件缺失场景 | 游戏加载失败、原因、返回大厅；动态 import 拒绝若没有错误边界可能直接崩溃，应区别记录 |
| 容量/会话被替代 | RoomContext/InactiveTabOverlay | connect_error capacity / SESSION_TAKEOVER 事件 | 服务器人数已满、标签页停用、刷新/关闭说明 |

每种状态用相同数据、身份、viewport、theme 生成三语真实截图，保留未翻译文本，不能按期望译文改 DOM。main-only 行为在合并前标成“未合入”，不能在 worktree 上伪造运行截图。截图通过不等于稀有状态已翻译；本批截图是现状审查证据。

## 本轮执行与截图证据

- 复现脚本：`platform/web/src/i18n/platform-copy.browser-check.mjs`。Node 22.22.0，在 worktree 根运行 `node platform/web/src/i18n/platform-copy.browser-check.mjs`；本地前端默认 5180，可用 COPY_DEV_URL 覆盖。创建自己的临时房间并在成功路径离开；模拟只作用于测试浏览器，不修改服务器规则/状态或页面文字。
- Source 候选记录：[AST 提取结果](003-platform-source-candidates.json)，包含 worktree 的11个相关来源与 main 的 Lobby/GameMenu/Room，明确分开 ref。210 条是候选文字/模板段（main 109），不是去重翻译数量，需人工排除内部选择器并与已接入资源交叉核对；不能当全站已完整清点的证明。
- 真实截图与机器记录：`.browser-check/copy-2026-11-04/` 的 `index.html`、`results.json` 和 63 张三语截图；21 个场景，统一 390×844 浅色视口、同一真实房间与昵称。模块失败和启动失败用独立会话隔离。
- 截图浏览：`http://127.0.0.1:5180/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/copy-2026-11-04/index.html`；每组按 zh-CN/zh-TW/en 排列，点图可看原图。截图是当前真实状态，中文残留表示尚未迁移。
- 已实际模拟并断言：部分房号禁用、格式正确、菜单等待/超时/拒绝、availability等待/不可用、复制两种API都失败、房间断线恢复/恢复等待与超时、游戏模块加载与恢复、游戏不可用页、容量提示、会话替代、session启动失败、模块请求拒绝。菜单等待和超时通过真实处理器的受控 ack 注入，不冒充实际等待了8秒。
- **已确认的功能缺口：动态游戏模块请求拒绝后 React 根节点变空白，未显示加载失败界面。** 脚本捕获预期运行错误并截图此结果；正常测试通过不代表该问题已修复。现有 Game/GameMount 中声明的错误页不能替代动态 import 的错误边界。
- 不把本次模拟当所有异常均已穷尽；main-only 离线/缩容确认等分支还未在此 worktree 合入，不作运行验收声明。长姓名、多人数、深色、真实触屏、Safari、实际读屏为其他既有/后续验收维度，不从本轮截图推断。
- Node 22.22.0：2,831 测试/175 文件通过，web lint 零警告，build 通过（保留基线大 chunk 提示）。本轮没有启动新 subagent reviewer；按用户要求等其 review 后再询问。

## 下一次独立审查

先给用户实际三语页面截图 → 用户反馈 → 询问是否开始 Astra low/medium 漏项审查 → 用户许可后才派发。首要找遗漏，次要查已译正确性；同时看 source 和独立模拟浏览，报告本批缺漏/已排期/main-only/未验证四类。当前尚未启动本轮 reviewer。
