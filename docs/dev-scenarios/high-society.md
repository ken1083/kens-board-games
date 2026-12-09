# High Society dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| High Society | 30 个：正常/逆向出价、长出价组合、失礼自动弃最低及 1/6/7 张结算、五人完整与混合/拥挤牌桌、两种空钱包、三绿及终局现金/最高单张破平手；[完整列表](../../games/high-society/README.md#开发场景)。`opening`、`faux-pas-one/many`、`five-player-tableau`、两种 `mixed` 及 `three-green` 支持 Live。 |

## Board layout and scenarios

High Society 已将草图布局接入正式 Board（2026-10-15）。可操作五人场景：`/dev/high-society/five-player-tableau?mode=live&seat=0`；静态观战使用 `?mode=view&seat=spectator`。DEV-only 设计预览 `/dev-ui/high-society/page` 保留屏幕、视角和九种局面切换，并与正式页共用 `HighSocietyTable` 和 CSS。固定上下结构，本轮钱牌正面公开，历史只记录总额。详见 [设计与接入记录](../../games/high-society/UI_DESIGN.md)。

新增正式场景 `mixed-normal` / `mixed-reverse` 均支持 view/animate/live，默认 seat 0 可出价。
五人同时覆盖：Vivienne 有牌未出价、Augustus 无牌未出价、Cordelia 多牌未出价（含声望和过气）、
Alexandria Rose 有牌已出价、第五位无牌已出价。两套均从合法动作重放；无对手现金/手牌泄漏。

`crowded-tableau`（mockup 局面 `crowded`）由合法动作生成同人 5 张身份牌与 7 枚出价筹码。
新版身份牌/公开出价区使用 `3fr / 2fr`（可用列宽的 60% / 40%）；始终并列、各自换行，不按牌数拆成上下两行，
不互相重叠，不给玩家区增加局部滚动。姓名为独立横向滚动例外：最大宽度、可键盘聚焦、定制细滚动条。
新版 dock 在非本人回合、已退场及其他玩家弃牌时保留禁用按钮，不重复等待文字；观众没有玩家操作。
窄屏拍品区为卡牌预留比例列并在列内居中，避免卡牌紧贴页面左边。

High Society 特殊情况：`empty-wallet`（已花完）与 `committed-empty-wallet`（可退回已出 $3,000）都应保留至少 44px 筹码行。`faux-pas-one` / `faux-pas-many` / `faux-pas-last-green` 覆盖从 1/6/7 张中自动弃最低、保留其他身份牌及结算后立即终局。

High Society 当前全尺寸分配（320–2560px）：`opening` 可检查完整 11 枚筹码；dock 上筹码/下动作，钱包 524px 与动作 320px 均能放下后才并排，通常约 950px 视口。筹码网格固定 44px、gap 4px、图案 35px；动作区最大 520px。拍品按卡牌和实际文字整体居中，文字取内容宽度；牌桌最大 1120px，扣除 Hub 后居中。公开小牌连续从 24px 增长到 38px。
Safari 素材回归：三人 `long-bid-combinations`、五人 `mixed-normal?mode=view&seat=spectator` 和 `/dev-ui/high-society/assets` 在 WebKit 及 Chrome 检查 320px、390px、844px 横屏和桌面。卡牌外框宽高比应为 5:7；公开出价筹码为 22×22px、内圈为 18×18px；钱包图案为 35×35px，内圈也应是圆形。不要仅检查外圈：旧 WebKit 曾把百分比高度内圈撑成椭圆。中央拍品显式宽高应与连续尺寸变量一致，不能缩成细条。WebKit 桌面模拟不等于实体 iPhone Safari 验收，特别是报告设备的中央拍品问题。
使用 `mixed-normal` 在 320/600/950/1440/2560px 检查可见内容中心；1280px 展开 Hub 后检查 dock 回到上下。检查 949/950、1279/1280/1281，允许内容自然换行，避免仅因断点改变卡牌尺寸。旧版 A 仅作开发参考。

High Society 公共区 A/B mockup：`/dev-ui/high-society/page?device=phone&scene=mixed-normal&design=proposal&compare=1`。
切换局面为 `mixed-reverse` 可比较逆向拍卖。宽屏并排、窄屏上下排列；两边使用相同初始局面，操作独立，重置恢复。
2026-10-17：B 版已应用到正式 Board：拍品集中展示、玩家头部与牌/出价分行、全页滚动，dock 筹码图案为 35px，点击范围仍为 44px，gap 为 4px。
mockup 默认显示已应用版本，A 版保留为开发参考；正式场景无需额外参数即可显示新布局。
文案细化：页头「牌库剩余 N 张」、钱包「你还有 $N」、金额统一 `$18,000`；`mixed-normal` 的长出价者姓名换行，无局部横向滚动。检查 320、359px，以及横屏、桌面；玩家行和排名表姓名仍使用细滚动条。
连续尺寸细化：`mixed-normal` / `mixed-reverse` 在 320–479px 的普通玩家行约 72–76px，`crowded-tableau` 内容多时自然增高；`ended-five-player` 的 320px 姓名列约 80px。正式页无 360px 姓名切换、480px dock 固定切换；姓名/状态和钱包/动作按内容自然换行。检查 359/360、479/480 及高度 699/700/701px；筹码 35px、操作点击范围至少 44px。已逐像素检查 320–500px 的 181 个宽度。
480–767px 轮次：实际拍品/文字间距 10–18px，最高出价标签/金额可自然同行，矮横屏玩家行约 72–74px。使用 480×844、600×844、667×375、767×390 检查上述场景及 `faux-pas-lowest`、`three-green`；此前逐像素检查 320–800px 的 481 个宽度，无人为尺寸跳变，内容不足仍允许自然换行。

手动弃牌变体、阶段、动作及 C 版预览已于 2026-10-17 移除；设计与截图保存在 [历史归档](../../games/high-society/DISCARD_CHOICE_ARCHIVE.md)。现有 mockup 仅保留 A/B，旧 `scene=choose-*` 与 `design=discard` 参数回落到普通默认预览。

2026-10-17 文案与滚动：金额说明和新日志显示 `$3,000`（内部值仍为 3），筹码正面保留短面值；身份分改称身价，牌面移除效果描述。出价按钮未选时为「请选择筹码」，已选为「出价 · $3,000」；退场显示「退场 · 拿回 $0」或本轮退款。玩家列表完整展开，长牌组/出价换行，仅整页滚动。使用 `five-player-tableau`、`long-bid-combinations`、`reverse-passe` 和各终局场景检查手机、横屏及桌面。

## Keyboard checks

High Society 快捷键：`committed-bid`、`reverse-faux-pas`、`committed-empty-wallet`
也支持 Live，被动机器人只退场。运行
`node games/high-society/frontend/keyboard.browser-check.mjs`，可用
`HIGH_SOCIETY_DEV_URL` 指定现有服务。320×568 与 1440×900 检查实际出价／退场、
Space 选择、Enter 不误退场、Esc 不收回既有出价、输入／弹窗／提交／离线保护，
以及等待玩家、观众和终局排名入口。

## Endgame rankings

High Society 终局排名：`/dev/high-society/ended-five-player?mode=view&seat=0`；改为 `seat=spectator` 检查观众共用排名。

终局 `/dev/high-society/ended-tie-cash?mode=view&seat=0`（同身价，现金 $81,000 胜过 $58,000）和 `/dev/high-society/ended-tie-highest-luxury?mode=view&seat=0`（身价 6、现金 $74,000 均相同，最高单张 3 胜过 2）。检查名次和胜者一致，逐出者不参与比较；后者相关姓名下显示「最高单张 · N」，前者和完全并列场景不增加说明。检查 320px、矮横屏、桌面、观众、暗色和长姓名细滚动条。

## Three-language review scripts

High Society 三语反馈使用 [文案预览服务](../../platform/web/i18n-review/typography/start.mjs)。
例：`/dev/high-society/normal-win?mode=view&seat=0&locale=en&highSocietyFeedback=normal-auction`，
或将场景改为 `opening`、反馈改为 `stale-action` 查看共享错误 toast。
普通结算检查赢家的付款与得牌合在一条。`reverse-passe?mode=view&seat=0&locale=en&highSocietyFeedback=passe`
显示退场者拿到过气牌并取回 $4,000，同时记录另外两位各自的 $6,000 和 $8,000 付款。
`node platform/web/i18n-review/high-society/browser-check.mjs` 生成三语截图、场景链接和文案行号。
其中超时场景使用 Live 模式，拦截一次操作以触发真实的客户端确认超时。
`opening?mode=live&seat=0&highSocietyFeedback=reconnecting` 模拟自动重连期间的单条提示。
将反馈参数改为 `offline` 可查看手动重连按钮，点击后检查共享横幅消失和操作恢复。
另有 `ended-winner`、`ended-poorest-tie`、`ended-tied-winners`、`ended-all-cast-out`，覆盖高分逐出、并列最穷、并列获胜和无人获胜。
棋盘三语可用 `committed-bid?mode=view&seat=0&locale=en` 选择一枚筹码后切换语言，核对筹码选择和出价金额。
用 `mixed-normal?mode=view&seat=spectator&locale=zh-TW` 检查观战者只看到公开牌桌。
用三种逆向竞拍场景查看卡面与效果，用 `ended-tie-highest-luxury` 检查英文和繁中的排名列及同分说明。
用 `/dev/high-society/ended-tie-no-luxury?mode=view&seat=0&locale=en` 检查身价与现金都相同、只有一方有奢侈品时的排名。无奢侈品一方显示 `No Luxury cards`。

High Society 三语规则用 `/high-society?locale=zh-TW` 打开菜单规则，或用 `/dev/high-society/opening?mode=view&seat=0&locale=en` 打开局内规则。两个入口共用七章和同一 Osprey PDF。用 `node platform/web/i18n-review/for-sale-rules/browser-check.mjs --high-society` 与同目录的 `gallery.mjs --high-society` 核对章节、切换语言和三语截图。
菜单选中规则章节后，按 `S` 打开设置并切换语言。第一次 `Esc` 应关闭设置并保留章节。回到规则后再按 `Esc`，应清除章节选中状态。
进入终局自动打开，关闭按钮／Escape／遮罩关闭后可从「查看本局排名」重开，焦点返回入口；短横屏检查正文滚动。
`/dev/high-society/three-green?mode=live&seat=0` 选择筹码 4 并出价，机器人退场后翻出第四张绿牌，可验证 Live 自动弹出。

## Asset gallery

High Society 完整素材目录：`/dev-ui/high-society/assets`（DEV-only，桌面全宽），
也支持共享 `/dev-gallery/high-society` 的 390px 框。检查全部 16 张身份牌（含三张声望）、
11 个筹码面额、身份牌牌背、筹码背面、全部缩小版、三种操作状态与明暗主题。
比较区与旧钱牌展示已移除，操作状态是静态外观示例。
已选素材也用于正式游戏页：优化版身份牌、9 号原版人物加优化版外框、圆形筹码。
详情见 [素材说明](../../games/high-society/ASSETS.md)。
