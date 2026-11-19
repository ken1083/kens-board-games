# Dev Scenarios

For applied full For Sale rules, use the port5194 review server below. Run
`node platform/web/i18n-review/for-sale-rules/browser-check.mjs`,
`node platform/web/i18n-review/for-sale-rules/browser-state.mjs`, then
`node platform/web/i18n-review/for-sale-rules/gallery.mjs` from the worktree root.
The gallery is `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-rules-applied/index.html`.
It uses four columns: one before screenshot, then zh-CN / zh-TW / en, splitting
long sections into overlapping screenshots. For the 2026-11-20 follow-up,
set `FOR_SALE_RULES_BEFORE_DIR=.browser-check/for-sale-rules-review-20261120/previous-applied`
when generating the gallery to use this round's saved current baseline.
The default remains the initial shared Chinese baseline.
Each link adds `rulesChapter=<intro|cards|setup|buying|selling|scoring|visibility|source>`
to `/for-sale?locale=en` or `/dev/for-sale/full-hand?mode=view&seat=0&locale=en`.
The review-only helper opens the existing reader and selects that chapter. It
does not replace text or CSS. Resize those links to inspect the real layout.
Checks cover six chapters, PDF response, directory/selection retention, scroll
not resetting to the top, hand selection, and 300px / 1440px widths. Before
screenshots live in `.browser-check/for-sale-rules-before`. `--before` is only
for capturing the original checkout before implementation, not reconstructing it.
Scope and limits: `docs/i18n-reviews/024-for-sale-rules-applied.md`.

For applied For Sale errors and public records, use the existing isolated
port5194 review server and run
`node platform/web/i18n-review/for-sale-feedback/browser-applied.mjs`, then
`node platform/web/i18n-review/for-sale-feedback/browser-live.mjs`.
The current gallery is `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-feedback-applied/index.html`.
Links add `feedbackScene=<id>` to existing frozen view scenarios. Errors come
from the real engine and records use validated descriptors, with production
copy and components. These inbound fixtures do not claim actual background
actions. The Live check separately verifies real rejection/bid/history delivery
and uses an explicit dev seed before testing final-submission resolution.
Before screenshots remain under `.browser-check/for-sale-feedback-draft`.
The old draft renderer is retired. Scope and verification:
`docs/i18n-reviews/023-for-sale-feedback-applied.md`.

For the applied For Sale board copy, use the port5194 server below and run
`node platform/web/i18n-review/for-sale/browser-check.mjs` from the root.
The gallery is `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-applied/index.html`.
It uses production game dictionaries in thirteen existing states, checks locale
retention and ranks, and includes source lines and normal scenario links.
Pending and missing-data links use the isolated server's explicit
`boardReviewState=pending` / `boardReviewState=loading` fixtures. They force
those states without replacing copy and can be resized directly. Normal routes
and the production build do not include these overrides. The old candidate-only
board transformer/generator is retired.

For the approved review-copy follow-ups (2026-11-19), use the same server below
and run `node platform/web/i18n-review/typography/browser-review-applied.mjs`.
The current gallery is `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/typography-review-applied/index.html`.
It captures five cases in three languages, checks 300px count summaries, tests
Tab / Shift+Tab focus wrapping, and indexes exact production JSON source lines.

For the applied typography and menu hints, start the regular backend on
port 3192, then run `node platform/web/i18n-review/typography/start.mjs`.
It serves an isolated frontend on port 5194. Run
`node platform/web/i18n-review/typography/browser-applied.mjs` for production
screens at 390px and 1440px in three languages, plus 300px / 320px checks.
The gallery is `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/typography-applied/index.html`.
Each scene links to its live page. Only Room data uses the existing local
`roomScene` fixture. Font styles, menu hints and examples come from production
React/CSS and catalogs. No candidate CSS or For Sale copy transformation is
loaded. Historical before/after images remain under `typography-preview`.
Game-specific copy still awaiting its language phase retains its source text.

For the shared restart and player-return messages, run
`node platform/web/i18n-review/system-messages/browser-check.mjs` from the root.
Set `GAME_FEEDBACK_DEV_URL` for a different frontend (default port 5192).
The For Sale scenario checks locale switching on the same record, history
deduplication, literal names and recipient-filtered private records. Review
18 screenshots and catalog lines under `.browser-check/system-messages-applied/index.html`.

For localized in-game loading, connection and operation feedback, run
`node platform/web/i18n-review/game-feedback/browser-check.mjs` with the frontend
and backend running. Set `GAME_FEEDBACK_DEV_URL` to the frontend URL (default
`http://127.0.0.1:5192`). The check uses the existing For Sale opening scenario,
the live game route, local ACK fixtures and a real Socket.IO transport reconnect.
Review the 54 screenshots and catalog line numbers under
`.browser-check/game-feedback-applied/index.html`.

For the shared chat copy, start the port 5190 preview and run
`node platform/web/i18n-review/game-chat/browser-check.mjs`. It uses the
production catalogs, existing game scenarios and local history and
acknowledgement fixtures. It tests a real clipboard paste into the composer.
Screenshots and JSON editing locations are written to
`.browser-check/game-chat-applied/index.html`.

For the seven game shortcut panels, start the port 5190 preview and run
`node platform/web/i18n-review/game-shortcuts/browser-check.mjs`. It opens
More → Shortcuts in existing dev scenarios and checks all three locales, key
combinations, Catan resource labels and narrow layouts. After the screenshots,
it closes Shortcuts with Escape and verifies that S opens personal settings.
The review gallery and catalog line numbers are written to
`.browser-check/game-shortcuts-applied/index.html`.

For the in-game More menu and room panel, start the port 5190 preview and run
`node platform/web/i18n-review/game-room-panel/browser-check.mjs`. It checks
all seven games, translated variant help, confirmations, and browser fixtures
for roster loading, an empty roster and clipboard failure. Screenshots and
catalog line numbers are written to `.browser-check/game-room-panel-applied/index.html`.

For the shared rules reader, start the local port 5190 preview below and run
`node platform/web/i18n-review/rules-shell/browser-check.mjs`. It checks all
seven game menus and frozen in-game rule panels in three locales, plus the
desktop Hub and a fixture that omits rules. Screenshots and catalog line
numbers are written to `.browser-check/rules-shell-applied/index.html`.

The Catan map copy review uses the same local port 5190 server below. Run
`node platform/web/i18n-review/catan-map-draft/browser-check.mjs` to verify the
production Room map help, the GameMenu rule chapter, and the in-game rule panel
in the frozen `catan/mid-game` scenario. Review the nine screenshots and source
line index at `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/catan-map-applied/index.html`.

For the 2026-11-09 Room copy review, use Node 22.22.0. Run
`node platform/web/i18n-review/room-draft/start.mjs` to start isolated port5190.
Open `/for-sale/DRAF?locale=zh-CN&roomScene=host-open`; the review toolbar selects
game/state. This server uses local identity/Socket fixtures and never proxies
real game actions to the backend. It renders the production Room, Dialog and
locale JSON directly.
Run `node platform/web/i18n-review/room-draft/browser-check.mjs`, then
`node platform/web/i18n-review/room-draft/gallery.mjs` for 56 scenes / 168 actual
three-language screenshots and 150 copy records with production file lines.
Gallery: `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/room-draft/index.html`.
Coverage and verification are recorded in `docs/i18n-reviews/010-room-draft.md`.
The automatic-reconnect refusal and live connection-capacity fixtures verify
the review fixes. The timer check reads the localized `aria-valuetext`, and
the capacity scenario checks that the Settings button can still be clicked.
Ask separately before the two independent Astra reviews.

Foundation review fixes (2026-11-06): user approved all four findings and
delegated the former fallback exercise. Closeout checks pass with 2,863 tests /
179 files (`--maxWorkers=2`), zero-warning
web lint and production build. The migrated 21-state check produces 63 images;
the Lobby/Menu check produces 81 images. Actual More-menu copy failure and
generic/legacy locale parameters were additionally verified through the existing
For Sale members scenario. Current evidence and limits:
`docs/i18n-reviews/009-foundation-fixes.md`.

i18next foundation (2026-11-05): same P04 27-scene/81-shot check now verifies
the semantic JSON catalogs; source index94entries uses JSON AST field positions.
Existing copy, inputs, notifications and theme behavior are preserved. Local
supplement `.browser-check/i18next-migration/probe.mjs` verifies cross-tab locale
sync, saved preference after reload, input retention, removal of the retired
review page and the
updated language-flow explainer. Source snapshot parity and the unchanged
reserved p01.test.js exercise are recorded in docs/i18n-reviews/007-i18next-foundation.md.
On the current full-C machine, set TEMP/TMP to this worktree's .tmp directory
before running Node22 commands; no user-file deletion is needed.
After review-tool cleanup, all 2,860 tests / 179 files pass with
`npm test -- --maxWorkers=2`; default concurrency timed out in spectator-board
tests on this machine. Source timeouts are unchanged. Web lint, build and the
81-shot browser matrix pass; the 534.28 kB entry retains Vite's size advisory.

P04 applied copy (2026-11-04): ordinary Vite frontend 5180 with backend 3180;
Node 22.22.0. `node platform/web/i18n-review/start-review.mjs` optionally
starts the same application on 5183; the old draft transform is removed.
User-approved catalog and status: `docs/i18n-reviews/004-lobby-menu-draft.md`.
Run `node platform/web/i18n-review/platform-copy.browser-check.mjs` from this worktree
root for 81 screenshots and assertions. Gallery on 5180:
`/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/p04-applied/index.html`.
It covers 27 state groups in three locales: partial/invalid inputs, pending,
timeouts, availability, saved-room counts/ARIA, seven briefs, desktop/dark,
English subtitle visibility and real Settings locale changes. Existing input,
validation/timeout messages and the M11 notification update across language
changes; the notification DOM node is retained. Request/member fixtures are
browser-local, and actual created test rooms are left through their UI.
The rejected-request scene preserves a raw existing server error and labels
its translation as deferred to platform feedback. Full rules and other Room
copy remain outside this approved batch. The gallery includes production
file/line edit references; historical `p04-draft` captures remain unchanged.
After user visual acceptance, ask before starting the two Astra reviewers
(omission/flow review and exhaustive copy-quality review).

P04 follow-up (2026-11-05): the same browser check now verifies all five
Catan brief glyph title/ARIA names in each locale and after Settings changes.
The source index has86entries; Catan images list actual extracted labels.
Desktop 1440px and interactive data-flow checks are reproduced by
`node .browser-check/p04-fixes-2026-11-05/probe.mjs` in the current local artifact
directory. This probe is not shipped source. Font diagnosis/current screenshots
and browser-only comparisons are under `.browser-check/p04-font-diagnosis/`;
font stacks and weights were not changed. See the P04 follow-up document.

Platform state screenshots (migrated 2026-11-06): run
`node platform/web/i18n-review/platform-states.browser-check.mjs` on Node 22.22.0
from this worktree root with its dev frontend/backend running. COPY_DEV_URL
overrides frontend 5180. Outputs 63 actual screenshots and a comparison gallery
under `.browser-check/platform-states/`. Twenty-one states include empty/partial/
valid forms, pending/timeout/rejected requests, availability, actual room/copy
failure/disconnect/recovery, game loading, session bootstrap failure, capacity
and inactive-tab notices. Local browser Socket ack/event and network mocks
trigger actual components; DOM text is never replaced with proposed translations.
Gallery: `/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/platform-states/index.html`.
The earlier dated gallery remains historical evidence. Current assertions use
semantic keys; no dependency on the P01 learning adapter remains. Copy-failure
checks switch the same notification across all three locales and preserve its
node/lifetime. finally leaves only this run's room through its own session/UI;
cleanup failure preserves session state in the ignored output for recovery.
The gallery includes current JSON source file/line references. Use ?locale=en
or ?locale=zh-TW for current development links; ?p01locale is a legacy alias.
The game feedback regression above verifies the localized failure screen for a
rejected board module. Earlier translation gaps and main-only states are listed
in `docs/i18n-reviews/003-platform-followup.md`.
User review precedes permission to start an Astra low/medium omission audit.

Shared settings (2026-11-03): open actual Lobby `/`, any GameMenu or waiting
Room and use the gear button. In any existing game scenario, use More → Settings
(`设置` / `設定` according to saved locale). The existing Room settings item
remains separate. Language and appearance update immediately and save locally.
The panel uses rows: theme first with a sun/moon switch, then a language dropdown.
Unmodified S also opens Settings; Escape closes it. The S reminder is printed
below and outside the two-row box. Verify input/IME/modifier/repeat/overlay
guards, no duplicate panel, and focus return to the visible gear or More button.
Only approved P01 copy and the settings UI currently follow the locale; remaining
game copy is still pending translation review.

Run `node platform/web/src/components/settings.browser-check.mjs` with supported
Node; `SETTINGS_DEV_URL` overrides the default `http://127.0.0.1:5180`.
The script uses actual pages and the existing seven-game scenarios, covers
language/theme combinations, storage/reload, cross-tab language, drafts, native
modal keyboard/focus, responsive containment and fixed-theme games. No new
gameplay action or authoritative state path is introduced by settings.

Language flags follow-up (2026-11-05): the same Settings check also covers
English/TW/CN order, 16x12 flag artwork within 20x12 decoration slots,
selected-flag synchronization, picker light/dark colors,
rounded corners, 44px option targets, viewport containment and below-first
placement when space permits. Open-picker captures at phone and desktop sizes
are written to `.browser-check/flags-fix/`. Base-select checks apply only in
supporting browsers; text-only fallback is the current compatibility behavior.

Historical P01 approved copy review (2026-11-03; retired 2026-11-05):
The route below has been removed. Use the current applied screenshot gallery
and JSON source index described above; this paragraph records past evidence.
`/dev-ui/shared/p01-copy?item=23&p01locale=en` shows each approved item in
zh-CN/zh-TW/en, with Previous/Next and an item picker (01–32). The navigation
sample prints title/ARIA names as well as allowing hover inspection. Its room
buttons are illustrative; links open the actual Lobby and For Sale menu.
In development only, `?p01locale=zh-CN|zh-TW|en` selects P01 copy on actual
routes on initial load. The shared settings feature now saves the global language
preference across navigation; this query is a development-only initial override.
The route is excluded from production. Existing unapproved longer phrases
remain unchanged. Verified: all 96 translations; preview widths 300/320/390/
820/1440 in three languages; actual Lobby, GameMenu, and a temporary Room in
three languages, with exact hover/ARIA labels and no browser page errors.
The temporary room was left through its own Leave control. Physical devices
and real screen readers remain unverified.
P2 Room membership mockup (proposal only, 2026-11-03):
`/dev-ui/shared/room-header?scope=waiting&scene=offline&device=phone&theme=light`.
Scenes: `offline` (explicit member status, seated online count, optional start
confirmation), `host` (unseated host labels), `shrink` (6-to-4 seat impact,
cancel/confirm, result notification). `viewer=affected` in `shrink` shows June
after the change. Each scene compares illustrative current/proposed content;
`canvas=1&variant=proposal` opens a direct viewport. Devices: `small`, `phone`,
`landscape`, `desktop`; `theme=dark` supported. Check offline recovery, start
confirmation, reduction cancellation/confirmation, affected-player notice,
Escape/focus restoration, narrow/short viewports and overflow. All room data
and interactions in this mockup are local simulations.
The user subsequently approved P2-4/5/6 integration and P2-7 IME protection.
P2-8 stays unchanged and P2-9 is declined. The mockup still uses simulated data.
Verification: 30 scene/theme/viewport cases (300/320/390/568/1440px), eight
modal containment/Escape/focus cases, affected-player notice, and the original
P1 preview passed. Full suite: 2,802 tests; frontend lint: zero warnings.
Phone modal and comparison screenshots inspected; physical IME is unverified.

Production integration (2026-11-03): real Room now implements these member
states and confirmations. A temporary seven-session For Sale room passed
12 light/dark viewport cases at 300/320/390/568/820/1440px, real offline/recovery,
start cancellation and confirmed offline start, shrink cancellation/confirmation,
stale affected-roster rejection, and June's incoming loss-of-seat notice followed
by reseating/notice removal. Native dialogs fit short/narrow screens; Escape and
focus restoration passed. Synthetic composing Enter/Escape and keyCode 229 kept
nickname editing open with zero emits; a subsequent normal Enter emitted one
trimmed rename, and ordinary Escape cancelled. The owned test room was destroyed
and auxiliary contexts closed. Full suite: 2,810 tests / 168 files; lint has zero
warnings; production build passes. Independent review fixes cover seated-host
result persistence and old-room confirmation rejection; focused re-review passes.
Production phone dialog screenshot inspected. No frozen waiting-room scenario,
physical IME/device or screen-reader verification is claimed.

P2 GameMenu entry feedback (2026-11-03): use the seven existing game-menu routes,
for example `/for-sale`. A four-character code shows format confirmation plus
the current missing-room creation rule. Pending create/join locks both fields,
changes the button label/busy state and ignores duplicate submissions; ACK
failure or the existing timeout restores retry controls and an inline alert.
Seven games at 300/320/390/568/820/1440px in light/dark passed 84 layout/copy/
label-focus cases. A real For Sale room supplied 12 saved-row viewport cases;
the whole row is a >=44px navigation target and supports keyboard activation.
Real offline create and join requests each queued once, timed out without a
remaining buffered request, restored fields, and allowed a later real create.
The test room was removed. All 2,799 tests, zero-warning lint and build passed;
independent static review found no actionable issue. The 390px dark saved-room
view was visually inspected. Physical devices and screen readers are unverified.

Room waiting-header mockup (P1-2 proposal, 2026-11-03):
`/dev-ui/shared/room-header?device=minimum&compare=1` compares the current header
with a proposal at an actual 300px iframe viewport. Other devices: `small`,
`phone`, `landscape`, `tablet`, `desktop`; `theme=dark` previews dark mode.
`compare=0&design=proposal&canvas=1` opens the proposed Room canvas directly.
The default `design=compact` keeps every header entry visible, removes the ROOM
prefix and uses an icon-only Back below 360px, with title/ARIA labels retained.
Below 360px, header side padding is 12px and the monospace room-code button is
68px wide. Header actions and rename have 44px minimum targets.
The compact header's Leave/Home labels now remain visible at 400px and wider;
below 400px they use their existing icons and accessible names. The historical
`design=current` comparison retains its original 640px label cutoff.
`design=proposal` retains the earlier More alternative: Back and room code stay
visible while Home / Theme / Leave move into a native popover.
Check copy feedback, More / Escape / outside dismissal, keyboard focus, dark
theme, and horizontal overflow at 300/320/390/568/820/1440px. Shared ThemeToggle,
copyText and player colors are reused; remaining room content is illustrative.
No room is joined or game action sent by the dev-only mockup. The compact
header is now applied to production Room; the More alternative remains a
historical comparison, and other audit findings are not implicitly approved.
2026-11-03 More verification: all 12 light/dark viewport cases passed header/rename
44px bounds, no proposal horizontal overflow, menu containment and Escape focus
return. Copy feedback, native theme toggle, outside dismissal and keyboard
opening also passed. The 300px comparison screenshot was visually inspected;
physical touch and screen readers remain unverified.
Initial compact follow-up: 24 light/dark cases covered the representative viewports plus
the Back-label and previous 640px navigation-label boundaries. All five header actions
remain visible with 44px targets and no horizontal overflow. Copy feedback and
theme switching were also checked.
400px label refinement: 60 light/dark browser cases across the compact mockup
and real For Sale Room passed at 300/320/359/360/390/399/400/401/430/568/639/640/
641/820/1440px. Leave/Home labels show from 400px, stay on one line, and all
header targets remain at least 44px without horizontal overflow. The original
comparison retains 640px. All 2,797 tests, zero-warning lint and build passed.
2026-11-03 production integration: the actual For Sale waiting room passed
18 light/dark cases at 300/320/359/360/361/390/568/820/1440px, including the
Back-label boundary, five visible 44px header actions, rename targets and no
horizontal overflow. Real copy, rename, take/switch/leave seat, menu/home return
with retained membership, and explicit room leave passed; the test room was
removed through its own leave flow. All 2,795 tests, zero-warning web lint and
build passed. Static independent review found no actionable issue. Physical
touch, Safari and actual screen readers remain unverified.

P1-1 disconnect reminder preview:
`/dev-ui/shared/room-header?device=small&compare=0&design=compact&connection=offline`.
One static amber status banner appears above the header and stays visible.
Change the preview's connection selector to normal to simulate recovery and
remove the banner. The 12 light/dark representative viewport cases passed
no-overlap/no-overflow and one-status checks; simulated recovery/reminder
restoration also passed. Preview controls do not disconnect the app.
2026-11-03 live integration: real Room now subscribes to the current Socket.IO
connection and displays the same inline status while disconnected, clearing it
on reconnect. A real For Sale room passed 12 light/dark viewport cases,
two transport-drop/offline/automatic-reconnect episodes, retention of existing
Room content, persistence beyond five seconds, and unmount/remount cleanup.
Connection listener counts returned from 3/1 to their original 2/0 after leaving
the Room route; only the test's own room was removed. Nine focused Room tests,
all 2,797 tests, zero-warning web lint and build passed. Static independent
review found no actionable issue. There is still no dedicated frozen Room
waiting-page scenario; physical devices and actual screen readers are unverified.

Shared toast preview: `/dev-ui/shared/toasts` (development only). Check the three-toast
limit and type-neutral overflow, exact-message renewal versus distinct same-type errors,
independent 5-second deadlines, single-item dismissal and 320px wrapping / 44px close targets. The preview
uses the production `DialogProvider` and `Dialog`, not a parallel mock renderer.
Also check that one polite announcement log exists before the first toast,
contains new notification text, and visual error cards create no assertive live
regions. These DOM checks do not replace physical VoiceOver/NVDA acceptance.
Use “连接提示与三条通知（重播）” for two persistent status banners plus three
transient toasts. At 390×844 and 1440×900 they must flow without overlap; at
320×280 the shared top region must fit the viewport and scroll to the final
44px close target. Also check 568×320 landscape. Toasts still expire after five
seconds while connection banners remain; “清除连接提示” simulates recovery.
The offline reminder is static and individually dismissible. Closing it must
leave the capacity notice and toasts intact; ordinary parent updates keep it
hidden. Replaying the simulated connection episode shows it again. In live
games the stable, sorted offline player-ID set defines the episode; member
status in RoomPanel remains visible after dismissing the top reminder.
`SHARED_TOAST_SCREENSHOT_DIR` optionally saves normal and short viewport images
from `shared-toast.browser-check.mjs`.

High Society 特殊情况：`empty-wallet`（已花完）与 `committed-empty-wallet`（可退回已出 $3,000）都应保留至少 44px 筹码行。`faux-pas-one` / `faux-pas-many` / `faux-pas-last-green` 覆盖从 1/6/7 张中自动弃最低、保留其他身份牌及结算后立即终局。

High Society 快捷键：`committed-bid`、`reverse-faux-pas`、`committed-empty-wallet`
也支持 Live，被动机器人只退场。运行
`node games/high-society/frontend/keyboard.browser-check.mjs`，可用
`HIGH_SOCIETY_DEV_URL` 指定现有服务。320×568 与 1440×900 检查实际出价／退场、
Space 选择、Enter 不误退场、Esc 不收回既有出价、输入／弹窗／提交／离线保护，
以及等待玩家、观众和终局排名入口。
手动弃牌变体、阶段、动作及 C 版预览已于 2026-10-17 移除；设计与截图保存在 [历史归档](games/high-society/DISCARD_CHOICE_ARCHIVE.md)。现有 mockup 仅保留 A/B，旧 `scene=choose-*` 与 `design=discard` 参数回落到普通默认预览。
终局 `/dev/high-society/ended-tie-cash?mode=view&seat=0`（同身价，现金 $81,000 胜过 $58,000）和 `/dev/high-society/ended-tie-highest-luxury?mode=view&seat=0`（身价 6、现金 $74,000 均相同，最高单张 3 胜过 2）。检查名次和胜者一致，逐出者不参与比较；后者相关姓名下显示「最高单张 · N」，前者和完全并列场景不增加说明。检查 320px、矮横屏、桌面、观众、暗色和长姓名细滚动条。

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

High Society 终局排名：`/dev/high-society/ended-five-player?mode=view&seat=0`；改为 `seat=spectator` 检查观众共用排名。
另有 `ended-winner`、`ended-poorest-tie`、`ended-tied-winners`、`ended-all-cast-out`，覆盖高分逐出、并列最穷、并列获胜和无人获胜。
进入终局自动打开，关闭按钮／Escape／遮罩关闭后可从「查看本局排名」重开，焦点返回入口；短横屏检查正文滚动。
`/dev/high-society/three-green?mode=live&seat=0` 选择筹码 4 并出价，机器人退场后翻出第四张绿牌，可验证 Live 自动弹出。

新增正式场景 `mixed-normal` / `mixed-reverse` 均支持 view/animate/live，默认 seat 0 可出价。
五人同时覆盖：Vivienne 有牌未出价、Augustus 无牌未出价、Cordelia 多牌未出价（含声望和过气）、
Alexandria Rose 有牌已出价、第五位无牌已出价。两套均从合法动作重放；无对手现金/手牌泄漏。

`crowded-tableau`（mockup 局面 `crowded`）由合法动作生成同人 5 张身份牌与 7 枚出价筹码。
新版身份牌/公开出价区使用 `3fr / 2fr`（可用列宽的 60% / 40%）；始终并列、各自换行，不按牌数拆成上下两行，
不互相重叠，不给玩家区增加局部滚动。姓名为独立横向滚动例外：最大宽度、可键盘聚焦、定制细滚动条。
新版 dock 在非本人回合、已退场及其他玩家弃牌时保留禁用按钮，不重复等待文字；观众没有玩家操作。
窄屏拍品区为卡牌预留比例列并在列内居中，避免卡牌紧贴页面左边。

High Society 完整素材目录：`/dev-ui/high-society/assets`（DEV-only，桌面全宽），
也支持共享 `/dev-gallery/high-society` 的 390px 框。检查全部 16 张身份牌（含三张声望）、
11 个筹码面额、身份牌牌背、筹码背面、全部缩小版、三种操作状态与明暗主题。
比较区与旧钱牌展示已移除，操作状态是静态外观示例。
已选素材也用于正式游戏页：优化版身份牌、9 号原版人物加优化版外框、圆形筹码。
详情见 [素材说明](games/high-society/ASSETS.md)。

2026-10-17 文案与滚动：金额说明和新日志显示 `$3,000`（内部值仍为 3），筹码正面保留短面值；身份分改称身价，牌面移除效果描述。出价按钮未选时为「请选择筹码」，已选为「出价 · $3,000」；退场显示「退场 · 拿回 $0」或本轮退款。玩家列表完整展开，长牌组/出价换行，仅整页滚动。使用 `five-player-tableau`、`long-bid-combinations`、`reverse-passe` 和各终局场景检查手机、横屏及桌面。

High Society 已将草图布局接入正式 Board（2026-10-15）。可操作五人场景：`/dev/high-society/five-player-tableau?mode=live&seat=0`；静态观战使用 `?mode=view&seat=spectator`。DEV-only 设计预览 `/dev-ui/high-society/page` 保留屏幕、视角和九种局面切换，并与正式页共用 `HighSocietyTable` 和 CSS。固定上下结构，本轮钱牌正面公开，历史只记录总额。详见 [设计与接入记录](games/high-society/UI_DESIGN.md)。

[Documentation index](docs/README.md) · [Game development](docs/game-development.md) · [UI/UX](docs/ui-ux.md)

A **dev-only** system for inspecting any game's UI in a specific, reproducible
situation — without finding players and grinding to that state. Built for a
**browser agent** (deterministic, URL-addressable, no-flake) and equally usable
by a human from the lobby.

> Client dev routes use `import.meta.env.DEV` and are excluded from production
> builds. Server seeding/teardown handlers reject production use at runtime;
> live bots also need the explicitly enabled development-session endpoint.

One scenario definition can feed **up to three modes**:

| Mode | Live game server? | What it's for |
|---|---|---|
| **view** | No | Static layout / typography / spacing of one frozen state |
| **animate** | No | Play a deterministic state sequence → animations (dice, FlyingCards, card deals) |
| **live** | **Yes** | Real engine + scripted bots actually executing — backend run-through |

All modes still require the app's `/api/session` bootstrap on a fresh page load.
Run `npm run dev` from the repository root to supply both frontend and backend.
“No” means no live game room/socket action processing, not an offline application.

Fixed 2026-10-06: changing **Perspective seat** or **Mode** stays on the
scenario route. Preview protection is set before game socket subscriptions and
remains active across replay reloads; changing parameters immediately unmounts
the previous game until its new frame/session is ready. This prevents real
`REJOIN_ROOM` requests for the virtual `DEV` room and the resulting `/dev`
redirect. Swallowed preview emits also consume Socket.IO's timeout/volatile
modifiers, so the next live request uses its normal acknowledgement signature.

2026-10-06 verification: all seven games' controls kept the scenario URL for
seat 0 → spectator → seat 1; For Sale also passed View ↔ Animate and
View → Live → View (including spectator normalization to live seat 0).
Lifecycle and transport-modifier regression tests are included; this is not
multi-browser production acceptance.

Every scenario has **view**. **animate** appears when a replay has actions; **live** appears
when bot policies are configured.

---

## How it works

### Shared room panel checks

Notes/O follow-up (2026-10-11): all three shortcut guides use bullet lists for
closing notes, retaining 12px text, justify/last-line-left and one separator.
Unmodified O opens RoomPanel on Members for all seven games; P remains For
Sale's Pass. The formal checker covers O from ordinary content, Escape/focus
return, an already open room panel, More-popover blocking and visible chat
inputs. Ten new unit cases cover modifiers, repeat, handled events, IME/keyCode
229, editable targets/focus, visible/hidden overlays, missing content and exact
listener removal. The positive O checks failed before implementation; the
bullet-size check caught inherited 13px before restoring the original 12px.
Fresh 1,810 tests / 120 files, zero-warning web/three-guide lint, build, formal
seven-game More and seven-game / six-viewport mockup checks passed. Phone and
desktop note screenshots were inspected. The approved More follow-up keeps its
copyable room code and removes its mode row; the existing all-game browser check
asserts that modes are absent from More and verifies Battle Line CLASSIC/TACTICS
in RoomPanel Settings. This follow-up passed fresh 1,810 tests / 120 files,
zero-warning web lint, build and the formal seven-game browser check; the mockup
matrix was not rerun because it does not render More. Physical devices and Safari were not
checked; build retains its large-chunk warning.

Shared pause-help follow-up (2026-10-11): Battle Line, Catan and For Sale reuse
`KeyBindingsNotes` for a plain “快捷键何时暂停” section with common notes and
game-specific bullets. Native panel navigation remains available. Catan's
close-rule list has one divider between rows and no tinted box; map gestures
have their own section. The existing More checker verifies section title,
transparent background, single dividers, 12px bullets and text alignment. Catan
game-page roles show YOU only; host identity remains in RoomPanel. The updated
`games/catan/frontend/intel.browser-check.mjs` verifies 168 player-count/host/
viewport combinations. Fresh 1,811 tests / 120 files, zero-warning web and
three-guide lint, build, formal seven-game checks and the seven-game /
six-viewport mockup matrix passed. Physical devices and Safari were not checked.

Catan help-row follow-up: all four close-rule rows now reuse `KeyBindingsList`,
each with its own Esc key; the section heading has no keycap. Map gestures are
three native list items with the same disc, 12px and justify/last-line-left
styling. The existing More checker verifies row bindings, single dividers and
map bullets. Fresh 1,811 tests / 120 files, zero-warning web/Catan-guide lint,
build and the formal seven-game browser check passed; phone screenshots were
inspected. The mockup matrix was not rerun for this follow-up.

Uniform-setting follow-up (2026-10-10): every Settings row now has a closed
native disclosure, including participant count and mode; titles/values stay
visible. The display-only `collapsible` field is removed from all callers.
Twenty-one formal seven-game / three-viewport cases and the seven-game /
six-viewport mockup matrix passed, including retained independent open state.
Full tests: 1,800 / 120 files; zero-warning web/No Thanks lint and build passed.
Catan IntelRail's two extra lint errors were confirmed already present at HEAD.
Phone Catan and For Sale screenshots were inspected. The user's CSS exercise
was accepted on 2026-10-11: fresh seven-game formal More checks passed, including
computed justify/last-line-left assertions for all three shortcut guides at
phone, landscape and desktop sizes. Full tests passed again (1,800 / 120 files),
with zero-warning web lint. Battle Line 320px/desktop screenshots confirmed two
existing separators at the group boundary: the preceding shortcut row's bottom
border and the following section's top border. Current layout (revised later on
2026-10-11) keeps title/description in the left column and keys in the right:
`minmax(0, 1fr) clamp(112px, 40%, 192px)`, with a 12px gap. Rows have consistent
column widths; long key groups wrap inside the right column without splitting
chords or orphaning `/`. Each list's final row drops its bottom border; group
sections retain their top divider. A section's first following paragraph gets
its own top divider for closing notes; Catan retains its bordered footer.
The formal More checker now verifies matching title/description columns,
consistent bounded key widths, intact key groups/separators, no duplicate
final-row divider, and a closing-note divider for all three guides. The new
column check failed on the previous full-width-description layout before the
fix. Fresh 1,800 tests / 120 files, zero-warning web lint, build, seven-game
formal More and seven-game / six-viewport mockup checks passed. Battle Line
320px/desktop/closing-note, Catan phone and For Sale screenshots were inspected.
Current shortened Battle Line mode descriptions were preserved; three stale
example-copy assertions now check the registered description for the actual
mode. Build retains its large-chunk warning. Physical devices and Safari were
not checked.

Battle Line exhausted-card endings (2026-10-14):

Empty hand-tray follow-up: `node games/battle-line/frontend/hand-tray.browser-check.mjs`
compares the existing `endgame-draw` fixture with an injected one-card view at
20 sizes spanning phone, wide phone, tablet and large portrait, short landscape,
bottom dock and desktop. Phone portrait zero/one/seven/nine-card trays fill the same
allocated column, including 450–750×750 and the square viewport. Empty trays
retain one card row in Grid and phone Flex layouts; the existing Scout-nine
replay checks that local arrow-key scrolling reveals the ninth card. No phantom
card or keyboard stop is added.

Mud claim fixtures (2026-10-14):

- `/dev/battle-line/mud-claim-blocked?mode=live&seat=0`: select flag 1 and confirm.
  Green 2/5/7/9 is flush 23; Black 1 can be completed with unseen Black 6/8/10
  into flush 25. The claim fails, the flag remains unclaimed, chances go 3→2.
- `/dev/battle-line/mud-claim-valid?mode=live&seat=0`: the same proof pool with
  Green 2/5/9/10, flush 26. The claim succeeds and chances remain 3.

Both support View and Live, conserve seventy unique cards and have exactly one
Mud flag. They are static fixtures, not full-match replays. Bots pause; refresh
resets the fixture. Run `node games/battle-line/frontend/mud-claim.browser-check.mjs`
for real-server keyboard checks at 300, 600 and 1440px.

`/dev/battle-line/morale-claim-proof?mode=live&seat=0` checks the resolved morale
name in the proof message. Select flag 1 with Space and confirm with Enter, then
open chat. Alexander is already deployed; the real Black 5 is publicly discarded.
The opposing possible wedge is Black 2/3/4 plus `Black 5（ALEXANDER）`, so the
host's flush-23 claim fails. Parentheses contain only the printed morale name.
Refresh resets the conserved seventy-card static fixture; the bot pauses.
The same browser checker covers this third Live fixture at all three widths,
checks its actual chat message, and explicitly removes its own test rooms.

Battle Line confirmation follow-up (2026-10-14): `keyboard.browser-check.mjs`
keeps focus on hand/flag/deck/discard/tactic-target choices when pressing Enter,
captures exactly one expected action and validates it with the real engine.
Space selects; Enter confirms the available main action without moving focus.
Disabled confirmation does not select or cancel the focused choice. The runner
also retains input/IME/modifier/overlay/inactive checks and verifies native
Enter on the overview navigation button. Mud Live checks confirm directly from
the selected flag.

Shared desktop rail: `node platform/web/src/components/game/hub-viewport.browser-check.mjs`
checks all seven games, three desktop sizes and both rail states during document
scrolling, plus hidden mobile rails. See [shared page scrolling](docs/game-page-scroll.md).

- `/dev/battle-line/empty-hand-claim?mode=live&seat=0`: click End Turn;
  the bot plays one troop and ends its turn, then the empty host receives a
  private system notification and enters claiming. Open the game center to
  inspect the private chat record. The user action starts the bot deterministically
  instead of depending on whether its listener catches the initial seed push.
- `/dev/battle-line/exhaustion-win-a?mode=live&seat=0`, `exhaustion-win-b`
  and `exhaustion-draw`: select the single hand card, select the discard pile,
  then confirm. Inspect the public exhaustion notice, flag result and final
  winner/draw message. Refresh resets each conserved static fixture.
- `/dev/battle-line/endgame-draw?mode=view&seat=0`: frozen draw banner;
  `seat=1` and `seat=spectator` check the other perspectives. A regression test
  confirms this fixture matches the real engine's final state.

Run `node games/battle-line/frontend/exhaustion.browser-check.mjs` from the
root. It verifies actual Socket recipient filtering and reconnect histories for
both players and a spectator, all three public endings, and private chat / draw
banners / keyboard Live actions at 300px and 1440px. It cleans up its own rooms.
All modes share the engine's exhaustion check; Classic boundary states are
covered by unit tests, without claiming those states are normally reachable.

Battle Line tactics lab (2026-10-13):
`/dev/battle-line/tactics-lab?mode=live&seat=0` is one Live midgame fixture
with Alexander, Fog, Mud, Scout, Redeploy, Deserter and Traitor in the host's
seven-card hand. Both sides own one flag; public troops provide tactic targets
and two lanes remain empty. The opponent pauses. Refresh creates a new room
and restores this fixture, so each card can be tested independently. It is a
conserved-card static seed, not a match replay. `npm run dev` enables the needed
development bot sessions; manual server startup requires
`--enable-development-sessions`. Run
`node games/battle-line/frontend/tactics-lab.browser-check.mjs` to verify
all seven card effects, normal draw/end-turn and refresh reset through real
Socket.IO. `BATTLE_LINE_DEV_URL` overrides the default port 5191.
2026-10-13 verification: all seven Live card flows and refresh resets passed;
1,966 tests / 129 files, zero-warning web/scenario lint and production build
passed. The existing large-chunk advisory remains. Physical devices and Safari
were not checked.

Battle Line keyboard controls (implemented, 2026-10-12): run
`node games/battle-line/frontend/keyboard.browser-check.mjs` from the root,
using `BATTLE_LINE_DEV_URL` to override the default `http://127.0.0.1:5191`.
Existing dev URLs accept `?mode=view&seat=0`, `seat=1` or `seat=spectator`.
New conserved-card static fixtures: `keyboard-tactics`, `keyboard-classic`,
`keyboard-claiming`, `keyboard-discard`, `keyboard-redeploy`,
`keyboard-deserter`, `keyboard-traitor`, `keyboard-scout-drawing`. They are
individual phase fixtures, not full-match replays; scenario tests check card
uniqueness/counts and engine acceptance. Existing Scout return/short-deck and
endgame fixtures are also used.

The runner covers 51 cases at 300×650, 568×320 and 1440×900: keyboard-only
Classic/Tactics turns, morale/Fog/Mud deployment, deck choice, discard,
claim/end-turn, Scout draw/return, Redeploy move/discard, Deserter and Traitor,
including keyboard hand activation of each Guile card before resolution.
It captures real frontend action payloads and applies them to the real engine,
then injects only `getStateForPlayer` projections. Navigation/selection do not
submit; Escape clears previews without reversing committed guile steps.
It also checks native modifier/repeat/IME guards, chat and panel priority,
waiting/spectator/finished controls, panel guide reachability and focus styling;
an injected phase change preserves chat focus. Full suite: 1,954 / 128 files;
web/changed-game lint had zero warnings and the production build passed with
the existing >500 kB chunk advisory. After final guide/display-prop cleanup,
the 41 focused frontend tests and production build passed again.
Phone/desktop screenshots were inspected. Frozen previews with engine injection
do not verify real Socket.IO delivery; physical devices and Safari remain separate.

Battle Line follow-up (implemented, 2026-10-10): `dense-battlefield` (TACTICS)
and `endgame-winner` (CLASSIC) at 320×568 / 568×320 / 1440×900 verify the
light parchment palette and expanded current-mode descriptions without resizing
the shell. The user's Board slot exercise is integrated: both players and
spectators have Members / Settings / Keyboard, with only the existing controls
documented. Eighteen mode / viewport / role cases passed, as did the formal
seven-game More matrix. Updated copy names the selected action and gives placement
and claiming/end-turn examples. Full tests: 1,800 / 120 files; zero-warning web
and guide-component lint and production build passed. Formal phone screenshots
were inspected. Additional whole-Board lint found 2 errors / 12 warnings already
present at HEAD (Hook dependencies/manual memoization and an unused handler).
Physical devices and Safari were not checked.

Marrakech host identity (2026-10-10): `opening?mode=view` at 320×568, 568×320
and 1440×900 with seats 0 / 1 / spectator. Confirm no HOST badge on the game
page, retained YOU, host-only More actions, and the host tag in Members.
The formal Marrakech RoomPanel uses its sand / wood / terracotta palette
(`#fff8e7` surface); Treasure Hunt uses its board's parchment / wood palette
(`#f4ebd8` surface). Both match the game-palette mockup. The shared
`more-menu.browser-check.mjs` checks all five computed theme tokens on both tabs.
2026-10-10 palette correction: the seven-game phone / landscape / desktop More
matrix passed, and both games' formal backgrounds and five tokens matched their
game-palette mockups at 320×568 / 1440×900. Both formal phone and desktop
screenshots were inspected. Full tests: 1,795 / 119 files; zero-warning web lint
and production build passed. Physical devices and Safari were not checked.

Treasure Hunt host identity (2026-10-10): `opening` / `playing` at 320×568,
568×320 and 1440×900, with seats 0 / 1 / spectator. The game page has no HOST
badge; existing YOU markers remain. More retains host-only management entries,
and Members identifies the real host. Run
`node games/treasure-hunt/frontend/host-identity.browser-check.mjs`
(`TREASURE_HUNT_DEV_URL` defaults to localhost:5174). These preview checks
verify UI permissions; they do not simulate management actions on a live server.

2026-10-10: the approved fixed-size design now ships in shared `RoomPanel`.
All seven games have Members / Settings; Catan, For Sale, Battle Line and No Thanks also have Keyboard.
More entries select the matching tab. Settings show actual participant count,
including offline players and excluding spectators, and the current mode for
multi-mode games. Catan / No Thanks supply projected variants via `roomSettings`;
read-only rows share `RoomSettingsList`. No server contracts or bindings change.

`platform/web/src/components/game/more-menu.browser-check.mjs` checks all seven
games at 300×650, 568×320 and 1440×900: real titles / codes / counts, fixed shell,
available tabs, arrow / Home / End switching, retained variant disclosures,
Escape and More focus restoration. Catan help is keyboard-scrollable at
320×568 / 568×320 / 1280×900. For Sale's 20-member fixture has six participants
and fourteen observers: Settings shows six. Other checks cover list scrolling,
focus wrapping, X/backdrop close, dragging and No Thanks light/dark themes.
Preview checks exercise clipboard success/failure and per-tab reading state.

Verification (2026-10-10): 119 files / 1,794 tests passed; web lint had zero
warnings and production build passed (existing large-chunk warning remains).
The formal seven-game panel matrix, No Thanks 3–7 player/spectator layouts and
six-viewport shared preview checks passed. Formal No Thanks 390px and Catan
320px screenshots were visually inspected. Safari was not checked.

Physical touch devices and multiple real-browser clients were not checked in this round.

2026-10-07: open `/dev/for-sale/members?mode=view&seat=spectator` for four players, the unseated host Ken and offline observer Amy; More → `成员 · 6` appears above keyboard help. `/dev/for-sale/members-many?mode=view&seat=spectator` provides the room limit of 20 members and a 15-character name. Check filled avatar rings, player/observer groups, self/host/offline labels, list-only scrolling at 320×568 and 568×320, Tab/Shift+Tab cycling, Escape/backdrop/X close and return focus. These virtual presence fixtures do not simulate network delivery.

Member panels also drag by the title text area using Catan's shared hook: verify movement, clamping with an 8px overlay margin, resize recentering, list scrolling and close after dragging. Pointer cancellation/multiple-pointer isolation are covered by unit tests; these checks do not replace physical touch testing.

All seven existing scenarios (`for-sale/members`, `treasure_hunt/opening`, `marrakech/opening`, `battle_line/dense-battlefield`, `catan/mid-game`, `no-thanks/fresh`, `high-society/opening`) passed 320×568 spectator, 568×320 player and 1440×900 spectator checks: correct groups/counts, self labels, reachable close and no horizontal list overflow. Player previews without observer fixtures show `暂无观众`; spectator previews add the viewing identity to the virtual room. Separate real Socket.IO regressions cover observer disconnect/reconnect, retained counts and per-recipient hidden-state projection in all seven games. Physical-device and multi-browser acceptance remain separate.

### Shared GameHub interaction checks

2026-10-05: use existing `for-sale/opening-bid`, `no-thanks/fresh`, `catan/mid-game`, `battle_line/dense-battlefield`, `marrakech/opening`, `treasure_hunt/opening` and `high-society/opening` at 300×650, 568×320 and 1440×900 (`mode=view&seat=0`). Verify one mobile entry, repeat-button / X / Escape dismissal, modal background isolation, reachable composer/send/close, draft retention after reopen and desktop collapse. Some games start with the desktop Hub collapsed: expand it before typing. Catan also needs 1280×1600 portrait →1440×900 landscape: full backdrop, sheet below its 80px nav, draft retained after the drawer becomes a rail. No Thanks needs light/dark and 390×844 ⇄1440×900 checks because its board shells differ.

This round passed 22 scenario/viewport cases plus No Thanks breakpoint/theme checks. In a separate local three-player For Sale room, real Socket.IO chat confirmed 10 messages remain unread while reading rules; opening latest clears them; a new message while reading old chat leaves the scroll offset at 0 and shows the jump button. Close/reopen retains that offset and the draft. Use human messages for unread checks: system notifications intentionally do not count. A frozen view does not prove message delivery or prevent real game actions. Physical soft keyboards, browser toolbar and safe-area behavior still require device acceptance; short viewport checks cover control geometry only.

Chat delivery/length acceptance (2026-10-05) reuses `for-sale/opening-bid?mode=live&seat=0`: verify the draft stays while sending and clears only on success; 100 simple emoji arrive intact; pasting 101 Chinese characters keeps the entire draft, reports one excess character and disables send. Send 11 short messages inside 10 seconds to check the rate-limit error and retry action. This passed at 390×844, including failure retention after closing/reopening and 390×844 →1440×900; retrying after the window expired delivered the retained message. Frozen `mode=view` explains that Live is required and provides a deterministic failure for rules-tab/reopen checks. At 300×650 and 568×320, check overflow text and a 90-character multiline failed draft: composer/send/feedback stay within the panel, and editing back to one line clears the error without an empty/single-line scrollbar. Real integration tests also cover replacement-socket retry without duplicate delivery, stale-session rejection and server overlength rejection; hook/component regressions cover disconnect/no buffering and acknowledgement timeout. These checks do not simulate a physical keyboard or guarantee chat retention across server restart.

Long-message wrapping acceptance (2026-10-05): in the same live For Sale scenario send 100 consecutive `a` characters, a 100-character unspaced URL and a message with an explicit newline followed by a long English token. Verify the entire text remains in each bubble, the newline is preserved and the log/body `scrollWidth` does not exceed `clientWidth`. Passed at 300×650, 390×844 and 1440×900. The original unspaced ASCII case overflowed the 358px log to 741px; after allowing long-token breaks, both widths are 358px. Chinese/emoji-only checks did not cover this case.

### Shared chat layout checks

2026-10-06: run `node platform/web/src/components/game/chat.browser-check.mjs` against the existing dev server. `GAMEHUB_DEV_URL` overrides `http://localhost:5173`; `GAMEHUB_OUTPUT_DIR` overrides the OS temp `gamehub-chat` output folder. This uses the existing scenario `window.__dev.inject` hook for a deterministic mix of 20 system records, four player messages, private results, a restart divider, exactly 15-minute gaps and a one-minute midnight crossing. Fixtures exercise the real ChatPanel, but are not evidence of server delivery; the final live For Sale case uses real send acknowledgement and host restart.

Passed 26 cases: all seven games at 390×844, 568×320 and 1440×900, plus For Sale 300×650, Catan 1280×1600 portrait, No Thanks dark at 390×844 /1440×900, and live For Sale send/restart. Checks cover duplicate nicknames with different IDs, own right-side direction, grouped avatars, escaped HTML text, long ASCII wrapping, private/restart markers, date/time dividers, retained draft, old-message scroll and a one-message unread jump. A system notification received while reading rules does not add unread. Live send clears only on acknowledgement, and restart retains the earlier player message.

Layout: log padding 12px, avatars 32px with 3px color rings, avatar/content gap 8px, bubble/card padding 10px, body text 14px, metadata 12px, composer 16px. Message content shrinks/wraps within the remaining log width. Existing rail / modal geometry stays in place. Deep green No Thanks chat now gives its gold text a dark mobile background; physical keyboard and safe-area acceptance remain separate.

2026-10-07: the same 26 browser cases passed after adding explicit spectator labels. The fourth human fixture is now `Alex · 观战`, with trusted `senderSeat: null` and neutral `#64748b`; every game checks that its group metadata contains the label. Component regression coverage also checks self spectator labels, participant →spectator grouping changes and legacy messages without seat metadata.

The same cases also verify colored avatar interiors rather than plain white / transparent backgrounds. Rings keep their full player color; fill uses 20% of that color mixed with the theme base, matching the members list. Light and No Thanks dark screenshots were inspected. Full tests passed with `--maxWorkers=2` after the initial high-concurrency run exhausted memory; lint and build passed on retry.

2026-10-07: all 26 cases passed after unifying game colors. Each game/viewport now opens More → Members and compares its first two computed avatar ring colors with chat; Catan additionally compares the ring against an actual board piece's computed SVG fill. Catan uses its shared OKLCH palette rather than CSS named colors. Colorless engines use the same seat fallback on both surfaces; observers use neutral `#64748b`. Full tests: 1,612 passed; frontend lint: zero warnings; production build passed.

The same 26 cases passed after removing the system/private card's thick left accent and shadow; computed styles verify equal left/right border widths and `box-shadow: none`. Other bubble and input styling stays unchanged. Full tests, zero-warning lint and build passed again.

2026-10-08: `chat.browser-check.mjs` also checks recovery with a full 500-entry queue through the documented `CHAT_HISTORY` inbound hook: initial history is quiet, moving the FIFO head retains the visible message offset, one newly recovered human message yields one unread, and an expired anchor shows the oldest retained record with a notice. Its live For Sale case navigates through the production play/room route with a full client reload and verifies exactly one restored player message plus the restart separator; it destroys only its own dev room afterward. Fixtures do not prove server delivery; the Socket.IO integration test separately covers offline/refresh recovery, original-recipient private filtering, nonmember rejection, restart retention and the 500-entry bound. The client also expires old public entries when unseen private records advanced the global server window. History is memory-only even when local room snapshots are enabled.

Final verification: 28 browser cases passed with no page errors; 1,619 tests across 110 files passed with `--maxWorkers=2`; frontend lint had zero warnings; production build passed. Epoch-reset, snapshot/live race and private-sequence-gap regressions are covered. Frozen previews generate local IDs without requiring HTTPS-only Web Crypto APIs.

2026-10-08 date-format update: chat dividers now use DD/MM/YYYY, for example `08/10/2026 · 14:30`. The same 28 browser cases passed with an explicit two-digit day/month format check across all seven games; all 1,619 tests, zero-warning lint and production build passed. The 15-minute and midnight divider rules are unchanged.

2026-10-08 filter/fold update: the same script passed 30 cases across all seven games, including light/dark and short landscape. It checks All / Chat / System filters, restart visibility, original-sequence grouping boundaries, private records outside folds, expansion into original cards, and filter/expansion retention through Rules → Chat. Human messages arriving in System retain unread; the new-chat entry switches to Chat/latest. The fold control remains available alongside unread on short screens. Two real sends hold only the page's acknowledgement callback to verify filter + responsive remount, and same-filter Rules → Chat remount followed by reading old messages; the latter temporarily disables the page's ResizeObserver so resizing cannot mask scroll recovery. Display-only system fixtures in that live case dispatch through the connected client's inbound event path and do not claim server delivery or persistence. Real restart and full-reload recovery still verify the actual retained player message. Final verification: 1,680 tests across 115 files, zero-warning frontend lint, production build, and all 30 browser cases passed with no page errors. Physical keyboard/safe-area and deployed-session acceptance remain separate.

2026-10-08 Hub height update: the board-first mobile sheet now defaults to 75dvh instead of 70dvh. The 390×844 For Sale screenshot shows a 633px panel, 42px taller than before; short-screen and visual-viewport constraints retain their existing behavior. All 30 shared chat browser cases passed without page errors, all 1,680 tests across 115 files passed, and frontend lint had zero warnings. Physical soft-keyboard acceptance remains separate.

2026-10-08 Hub background-scroll fix: at 390×650, the For Sale document is taller than the viewport. Before the fix, a wheel gesture over the open Hub backdrop moved the background page by 159px. Shared modal CSS now locks document/body user scrolling and contains chat/rules scroll chaining. The new browser case checks backdrop scrolling, actual chat/rules scrolling, both log boundaries, a stable return-button position, and restored whole-page scrolling after closing. All 31 shared browser cases passed without page errors; 1,680 tests across 115 files, zero-warning frontend lint and production build passed. Browser wheel checks do not replace physical Safari/Android touch and keyboard acceptance.

2026-10-08 user correction supersedes the earlier return-button design: the mobile modal no longer duplicates or tracks the chat invoker. All seven game checks now assert the copy is absent; the final scroll-lock case focuses the composer, reduces the viewport to 390×350, confirms no duplicate appears, and closes through the backdrop. Closing restores focus with `preventScroll: true`. The 17 Hub unit tests cover the changed controls and touch-opener focus restoration. All 31 browser cases passed without page errors, all 1,680 tests across 115 files passed, frontend lint had zero warnings, and production build passed. Reduced-viewport automation is not physical-keyboard acceptance.

2026-10-08 Hub top alignment: modal sheets now start at the visual viewport top, including Catan desktop portrait; the former 64px/80px navigation offsets are removed. Board-first sheets keep 75dvh (633px at 390×844); short screens use visible height minus an 8px bottom margin. The shared browser helper verifies modal top alignment and visible-height bounds across the existing seven-game scenarios. All 31 browser cases passed without page errors; 1,680 tests across 115 files, zero-warning frontend lint and production build passed. Physical safe-area/keyboard acceptance remains separate.

2026-10-08 pre-commit verification preserves the user's `top-2` change: board-first sheets now leave 8px at the visual viewport top, including Catan portrait, and their height cap subtracts 16px to retain an 8px bottom margin as well. Normal portrait stays 75dvh. Full sheets retain their existing top/bottom geometry. All 31 browser cases passed with explicit top-gap and visible-height bounds and no page errors; all 1,680 tests across 115 files, zero-warning frontend lint and production build passed using Node 22.22.0. Physical-device and production-session acceptance remain pending.

### Shared rules checks

#### Catan rules design prototype

`/dev-ui/rules` is a development-only interactive mockup, also linked from `/dev`. It uses the real Catan rules and shared renderer. Compare GameMenu / GamePage context, continuous / single-chapter reading, top / side directory, desktop / phone preview, light / dark, 15 / 17 / 19px text, comfortable / compact density and plain / bold / highlighted emphasis. Search includes authored text in headings, body, nested lists, notes and examples; an empty result can return to all chapters. The mockup has no game actions or room creation. Search and typography controls are prototype features, not changes to the production rule panel.

Run `node platform/web/src/pages/rulesMockup.browser-check.mjs` with `GAMEHUB_DEV_URL` pointing to the frontend dev server. Four cases at 300×650, 390×844, 568×320 and 1440×1000 passed: searching/clearing/no results, layout/directory switching, previous/next chapter, font/density/emphasis, preview theme independent of the app theme, phone width, reset and keyboard directory navigation. Screenshots go to the OS temp `rules-mockup` folder; do not commit them. This is UI prototype acceptance, not Catan gameplay or physical-device acceptance.

Prototype verification: 1,685 tests across 117 files passed, zero-warning frontend lint and production build passed; the built assets contain no mockup page code or scoped mockup CSS. Phone and desktop screenshots were inspected. The existing shared-bundle size advisory remains.

#### Shared reader acceptance

2026-10-08: `node platform/web/src/components/game/rules.browser-check.mjs` checks the existing seven frozen game scenarios and each real GameMenu route at 300×650, 390×844, 568×320 and 1440×900, plus No Thanks dark at 390×844 / 1440×900. `GAMEHUB_DEV_URL` overrides localhost:5173; `RULES_OUTPUT_DIR` overrides the OS temp `gamehub-rules` folder. Each game uses a fresh browser context to release its module graph. No game actions or rooms are created.

The 58 cases check 15px body text, rendered emphasis/glyphs, no horizontal overflow, directory collapse, focused target sections clear of the sticky directory, unchanged game-page scroll on chapter jumps, and Rules → Chat → Rules reading-position restoration. Dark body/headings must meet 4.5:1 contrast against their actual card background. Screenshots cover For Sale phone, Catan phone/desktop menu, and No Thanks dark phone/desktop. Catan uses three numbered turn steps, with optional pre-roll knights in a note and grouped timer details under room settings. Browser checks do not replace physical touch, soft-keyboard or production-session acceptance.

All 58 cases passed without page errors after the directory jump included the scroll container's top padding. For Sale, Catan and No Thanks screenshots were visually inspected. Standalone Chromium intermittently exhausted resources during repeated runs; the successful final run isolated each game's browser context and ran after the unit suite.

Final verification on Node 22.22.0: 1,684 tests across 116 files passed, frontend lint had zero warnings, and production build passed (the shared bundle still triggers the 500 kB size advisory). No engine or Socket.IO behavior changed.

2026-10-08 rules feedback: the same 58 cases now assert column-first ordering, phone Rules → Join/create → Rules document-scroll restoration, and Hub close/collapse → reopen restoration in addition to the existing Chat round trip. Catan phone reproduced 3,777px → 0 before the menu fix and retains 3,777px afterward. The four prototype cases also check column-first ordering in the top directory and phone's two-column side directory. Reading position is retained within the mounted menu/game page; refresh or navigating away is outside this scope.

Feedback verification: all 62 browser cases and 1,686 tests across 117 files passed, frontend lint had zero warnings, and production build passed with the existing bundle-size advisory. No game rules or Socket.IO behavior changed.

2026-10-08 follow-up: native chapter selects coexist with the directory in menus and game panels; single/side mockup layouts retain their own select. The directory's sticky position is unchanged, with opaque theme masks covering the scroll viewport's top padding and the phone menu's 4px tab gap. The same 62 browser cases now check select jumps, repeated ArrowUp selection without losing focus, blur reset, padding-mask geometry/theme, and mockup selects in continuous/single layouts. All 1,687 tests in 117 files, zero-warning frontend lint and production build passed; the existing bundle-size advisory remains. Light phone/menu, dark desktop/menu and dark phone/game screenshots were inspected. Physical devices were not tested.

2026-10-08 final preference supersedes the select follow-up: GameMenu is the design baseline, with in-game rules using the same continuous chapters, collapsed top directory, 15px body, comfortable spacing and selective bold. Duplicate chapter selects were removed from the shared reader and mockup; directory navigation and single-chapter previous/next still work. All 62 browser cases passed after this removal, checking that the continuous reader has no select while retaining chapter jumps, reading positions and opaque padding masks. The Catan phone menu was visually inspected. Layout/font controls remain available only in the mockup.

Final-preference verification: 1,687 tests across 117 files, zero-warning frontend lint and production build passed. The existing bundle-size advisory remains; physical-device acceptance is still separate.

2026-10-08 format documentation: the shared summary now reads `规则目录 N`, where N is the rendered rule-card count, without `章` and with lower emphasis. `/dev-ui/rules/formats`, linked from the rules mockup, demonstrates all 13 documented formats through `RulesContent` with source data alongside. The prototype browser check adds 300px/1440px guide cases for actual glyph/bold/list/note/example rendering, a reachable PDF, shared dark styling, no page overflow and return navigation. All 64 browser cases and 1,687 tests in 117 files passed; frontend lint had zero warnings and production build passed with the existing bundle-size advisory. A dark desktop guide screenshot was inspected. The guide and prototype are excluded from production; physical-device acceptance remains separate.

2026-10-09 directory-state feedback: Catan reproduced an expanded directory becoming closed after Rules → Join/create → Rules and Rules → Chat → Rules, despite restoring the numeric scroll offset. GameMenu/GameHub now own the directory's open state, forwarded through RulesPanel to RulesContent. The 58 formal-reader cases additionally check expanded state and reading position across both tab round trips and Hub close/collapse/reopen. All passed; 1,688 tests in 117 files, zero-warning frontend lint and production build passed, with the existing bundle-size advisory. Directory jumps still close the menu; refresh/navigation persistence and physical devices remain outside this verification.

2026-10-09 selected-card correction: the user's reported brown border was the card's focus outline, not the directory's open state. Catan phone reproduced unchanged 1,456.67px document scroll after Join/create, but the returned card had no solid outline because it no longer held focus. The owner now saves a section index; `data-selected` retains the 2px theme outline and the directory marks its button with `aria-current`. The exact Catan flow passed with `rgb(121, 85, 72)` outline before/after, without refocusing; direct card selection also replaced the old marker and survived the round trip. The screenshot was inspected. All 58 formal-reader cases now check selected marker/visible outline through tab and Hub remounts; 1,689 tests in 117 files, zero-warning frontend lint and production build passed. The existing bundle advisory and physical-device gap remain.

2026-10-09 cancellation and Catan artwork: 58 formal-reader cases passed repeated card/directory selection, Escape cancellation, IME Escape, tab round trips after cancellation, and mobile Hub's first-Escape-clear / second-Escape-close behavior. Catan resources, board pieces, robber and knight now reuse the game's components. Resource/knight markers and SVG bounds passed at 15px body text (16.5px inline glyph height), with no clipping. The Catan phone construction-cost screenshot was inspected; a separate 390px/1440px menu check confirmed Escape preserves document scroll (phone 3,202.67px before/after). The four mockup and two format-guide cases also passed. All 1,690 tests in 117 files, zero-warning frontend lint and production build passed. The shared artwork also updates these tokens in chat/stats; the main production chunk is about 529KB versus 514KB previously, retaining the existing size advisory. Text corrections remain suggestions recorded as RULE-02; physical-device and production-session acceptance were not performed.

#### Final rules-panel review — 2026-10-10

Astra high independently reviewed every tracked/untracked session change against
`24a90b1c1b01c410da8bb5b37b74c6c956533fdc`, including connected renderer callers,
Catan frontend/backend contracts, tests and docs. No actionable findings were
reported; the user's finalized Catan `rules.js` remains unchanged by this review.
Its gold-shortage paragraph describes the agreed website policy, not official
clockwise Seafarers allocation.

Independent browser checks passed all seven games' spectator/keyboard readers
at 390×844 and 1440×900 (14 cases). Catan desktop → phone → desktop retained
scrollTop 3,564, the expanded directory and selected chapter index 5. Light
phone/dark desktop Catan and short 568×320 For Sale spectator screenshots were
inspected. Sticky masking, chapter focus, single selection and Escape worked.

The coordinating agent reran all 58 formal-reader cases, four prototype cases,
two format-guide cases, and Catan's resource-shortage script (real multi-client
broadcasts/retry, local-engine shortage replay, and 15 bank-mode/viewport cases).
All passed. Frontend lint had zero warnings, production build passed, and its
assets contained no prototype/format-guide content or scoped prototype CSS.
Full `npm test -- --maxWorkers=2` passed 1,698 tests / 118 files. The initial
default-concurrency run timed out in the unchanged startup configuration test;
that test passed separately, then the complete suite passed with fewer workers.
No source or timeout setting was changed to obtain this result.

Physical devices, screen-reader software and production sessions were not
verified. The existing bundle-size advisory and user-accepted dismissible
resource-notice overlap remain. Gold production uses local engine replay for
the shortage fixture; this is not live-server dice-roll acceptance.

#### Structured note lists — prepared checks, 2026-10-10

`note` now accepts the existing string or `{ body, list, ordered }`, reusing
the rule list renderer. `/dev-ui/rules/formats` retains 13 format categories;
its note category shows three cards: legacy string, body with nested bullets,
and an ordered list without body. The prototype search includes structured
note body/list text instead of object metadata. Catan's finalized text was
not changed.

Prepared-code checks passed: 1,700 tests / 118 files with two workers,
zero-warning frontend lint, production build, 58 formal-reader cases, and
four prototype/two format-guide cases. The guide checks all three note forms,
nested ordering and absence of empty paragraphs at 300px/1440px. The 390px
note preview was visually inspected with no horizontal overflow. The user's
reserved unit test for an ordered note without body remains pending; this
is not final learning acceptance or a new commit. The additional Astra review
was interrupted by usage limits. Physical-device and production acceptance
remain outside these checks; the existing bundle-size advisory remains.

2026-10-10 final follow-up: the user corrected the test's data nesting so
`note` belongs to `rules.sections[0]`. All nine focused reader tests passed;
the exercise is accepted. The user's Catan edits put ordinary-shortage notes
in bullets, group gold production in a nested list and add three allocation
examples. Their wording and test assertions were preserved; the agent only
removed a test-line trailing space.

Final checks passed with that content: 1,701 tests / 118 files, zero-warning
frontend lint, production build, all 58 formal-reader cases and all six
prototype/guide cases. Catan's 390px menu screenshot was inspected. Earlier
attempts hit allocation failures and missing temporary files while C: reported
zero free space; the successful retry ran serially with one worker, a 384MB
Node heap cap and TEMP/TMP in this worktree's ignored `.browser-check` directory
on D:. No timeout/config change or user-file cleanup was used. The additional
Astra review remains unavailable due to usage limits; do not extend its earlier
verdict to this follow-up. Physical-device/production checks remain separate.

### Catan panel keyboard checks

Map placement keyboard checks: run `node games/catan/frontend/map-keyboard.browser-check.mjs`
with optional `CATAN_DEV_URL`. Existing `mid-game` view mode supplies controlled
setup, paid/free build, city and robber states; live mode confirms a real paid
road and exact resource deductions. The script covers Tab/arrows/Space/Enter/Esc,
pointer preview/cancel, duplicate submission, stale previews, rejection recovery,
inputs/overlays/modifiers/IME/repeat and spectator boundaries at 320×568, 568×320
and 1440×900. Screenshots go to the OS temp directory `catan-map-keyboard`.
Keep running `map-interaction.browser-check.mjs` for touch gestures and edge
confirmation placement; emulation does not establish physical-device support.

Disabled-action explanations and persistent panel rejection feedback reuse the existing keyboard fixtures:

```powershell
$env:CATAN_FEEDBACK_ONLY = '1'
node games/catan/frontend/keyboard.browser-check.mjs
Remove-Item Env:CATAN_FEEDBACK_ONLY
```

This checks non-submitting explanations at 320×568, 568×320 and 1280×900, plus rejection/retry inside discard, steal, player trade, Gold and bank panels. Errors must survive the four-second global toast and an unrelated state update. The bank message must not claim a partially successful batch wholly failed. Results are written to the OS temp directory as `catan-feedback-results.json`. The script hides the developer toolbar only in its own test page so it cannot intercept game controls.

`node games/catan/frontend/robber.browser-check.mjs` checks the unified player-status reminder (not the obsolete turn-banner breakpoint), screen-space touch targets and live pan/drag/confirm/steal behavior across nine portrait/landscape viewports. Resize assertions wait for the layout transition to settle. Both commands use `CATAN_DEV_URL` when provided.

`node games/catan/frontend/map-interaction.browser-check.mjs` uses the existing frozen `mid-game` scenario to check wheel zoom, single-finger map pan, page scrolling outside the map, two-finger map pan/pinch, four illegal robber-drop reasons and confirmation/cancel reachability at all four map edges across seven portrait/landscape viewports. It holds outbound game actions in its own page to prove invalid drops and cancel never submit. Results go to the OS temp directory as `catan-map-interaction-results.json`; set `CATAN_DEV_URL` to the dev origin. The live robber script uses one finger to pan the map and one finger to drag its independent robber handle. Simulated touch does not replace physical-device verification.

`node games/catan/frontend/spacious.browser-check.mjs` checks the existing frozen `asset-gallery` scenario across W/H=999/1000/1001 and H=1279/1280/1281, plus the formerly overflowing large-screen four-player rail. It waits for finite chrome transitions before comparing actual card, font, Bank and turn-control sizes; the intentional second dock row may redistribute a small amount of rail height. Results go to the OS temp directory as `catan-spacious-results.json`. This script, the responsive/portrait/intel checks and the map/robber checks accept `CATAN_DEV_URL` for isolated dev-server verification. Full gesture and physical-device acceptance remain separate.

`node games/catan/frontend/motion.browser-check.mjs` uses the existing frozen `asset-gallery` Board and browser `prefers-reduced-motion` emulation to check CSS/SVG static hints, fog masking, authoritative dice faces, queued/active resource-flight cancellation, runtime preference changes, initial reduced-motion loading and no stale production replay. It injects controlled dice/production and a fog tile through the documented dev channel, holds outbound game actions in its own page, and checks six small/large portrait/landscape viewports. Set `CATAN_DEV_URL` to the dev origin. OS preference settings and physical-device behavior still require manual acceptance; emulation does not establish keyboard-only map play.

Open-panel reflow checks reuse the same fixtures:

```powershell
$env:CATAN_PANEL_REFLOW_ONLY = '1'
node games/catan/frontend/keyboard.browser-check.mjs
Remove-Item Env:CATAN_PANEL_REFLOW_ONLY
```

This verifies mounted selection/draft, focus, scroll and control reachability across rotation, tablet/desktop changes, modeled 200% page zoom and doubled text. It writes `catan-panel-reflow-results.json` separately from the normal keyboard report. Device-specific rotation/font behavior still needs physical-device verification.

Shared More contents/positioning and the redesigned Catan help can also be checked with:

```powershell
node platform/web/src/components/game/more-menu.browser-check.mjs
```

This covers all seven games at 300×650, 568×320 and 1440×900: room copying in More, metadata absent from the nav identity, no mode row in More, Battle Line CLASSIC and TACTICS in RoomPanel Settings, window resizing, Catan Hub collapse/expansion, right-edge alignment and three help viewports. Frozen scenarios use the platform-provided `DEV` room label; real rooms show their actual code.

The shipped bindings and per-condition results are in [KEYBOARD_TEST_REPORT.md](games/catan/KEYBOARD_TEST_REPORT.md).
Run the existing dev frontend/server first, then set `CATAN_DEV_URL` to its origin:

```powershell
$env:CATAN_DEV_URL = 'http://localhost:5174'
node games/catan/frontend/keyboard.browser-check.mjs
node games/catan/frontend/keyboard-live.browser-check.mjs
```

The first script checks actual panel components and Board against controlled states in existing frozen scenarios at 320×568, 568×320 and 1280×900. The second performs real engine-backed discard, steal, player/bank trades, Monopoly, Gold and Year of Plenty through existing live scenarios. It briefly holds outbound actions to verify busy behavior before sending them to the server. Reports are written to the OS temp directory as `catan-keyboard-results.json` and `catan-keyboard-live-results.json`. Both scripts require installed Edge. Native key presses are used; modifier/IME guards additionally use synthetic events.

### Special-state inspection

Catan special-state inspection: `/dev/catan/end-game?mode=view&seat=0` shows
the end-game overlay; `/dev/catan/discard?mode=view&seat=0` shows a required
5-of-11 discard. Use `seat=2` for the non-discarding player's waiting view.
The discard scenario also offers `live` mode for engine-backed submission.
`/dev/catan/waiting-discard?mode=view&seat=0` starts with your seven-card hand
and three opponents still owing discards, so the turn button shows disabled
`WAITING` without opening your discard panel. Use `mode=live`: the server's
30-second discard timeout resolves the opponents, then you can move the robber.
Reload / Restart resets the waiting state. No new progression controls are added.
`/dev/catan/resource-shortage?mode=live&seat=0` combines Gold and Year of Plenty
with bank stock WOOD 1, BRICK 0, SHEEP 2, WHEAT 4, ORE 0. Resolve the two initial
Gold picks by taking SHEEP twice, then play Year of Plenty: choose WOOD once
(the second WOOD becomes disabled), then WHEAT to succeed. Empty-stock resource
options are disabled. The server still rejects invalid payloads without mutation;
the picker stays open on rejection and allows retry.
`view` freezes the initial Gold panel; reload or restart the live scenario to
reset stock. This literal seed reuses the main-phase board, marks the existing
city's tile as Gold, and moves bank cards into an opponent's hand to preserve
19 cards of each resource. It tests shortage handling rather than replaying
the original production roll. Submissions wait for authoritative success before
closing; frozen `view` mode therefore keeps the busy panel open until reload/reset.
`/dev/catan/resource-last-card?mode=live&seat=0` starts with exactly one card in
the entire bank (WOOD 1; all other resources 0), two owed Gold picks, and Year
of Plenty in hand. Take WOOD with Gold: the bank becomes empty, the remaining
Gold pick is forfeited, and a visible notice explains this. Year of Plenty then
shows an empty-bank message with all choices disabled and keeps the card.
Use `plenty-last-card-public` to test Year of Plenty against the same one-card
bank without a pending Gold event: one WOOD click completes the card.
`view` freezes the initial Gold state.
The last-card scenario also has `resource-last-card-half-hidden` and
`resource-last-card-hidden` variants. Their pickers show the original `1-4`
range or `?`, without exact choice limits. Year of Plenty accepts two WOOD
selection intents and awards the single actual card, then reports the result.
When the bank has at least two cards, insufficient combinations still reject
atomically without consuming the development card.

`resource-workbench-public`, `resource-workbench-half-hidden`, and
`resource-workbench-hidden` combine six owed Gold picks and Year of Plenty
in each bank mode. Take SHEEP twice then WHEAT four times: the remaining count
decreases after each successful pick, the compact receipt records SHEEP ×2 /
WHEAT ×4, and one WOOD remains for Year of Plenty. All players must finish Gold
before other game actions resume; closing the picker only hides it.
Use `plenty-shortage-public/half-hidden/hidden` for independent shortage / retry
tests, and `plenty-last-card-public/half-hidden/hidden` for independent last-card
tests. These seeds reuse the same board and conserved stock, with no pending Gold.
Restart resets the seed; all variants offer `live` mode.
Year of Plenty's first pending resource appears beside Cancel using the shared
selected-card tray. Click that card to remove it and choose a different first
resource without closing the picker or consuming the development card. Hidden
bank labels remain unchanged by undo. The second choice still submits immediately;
Gold and Monopoly have no pending first selection to undo.
Gold receipts cover picks confirmed through this mounted UI; they are local
feedback, not a persisted action history.

The turn button now reopens Discard, Steal, Gold, or final stats using short
labels (`弃牌`, `偷牌`, `金矿`, `战绩`); waiting for other players shows disabled
`WAITING`. Trade reopens through the existing Trade card, whose red dot marks an
ongoing offer for either proposer or recipient. Year of Plenty / Monopoly cancel
local selection and do not create a reopen button. `turn-panel.browser-check.mjs`
checks seven viewport sizes, non-current-player discards, Gold waiting / recovery,
and final-stat reopens. `steal.browser-check.mjs` covers live Steal reopening;
`resource-shortage.browser-check.mjs` also verifies real multi-client Gold gating.

Run `CATAN_DEV_URL=http://localhost:5174 node games/catan/frontend/resource-shortage.browser-check.mjs`
with the local dev server (set the environment variable using your shell's syntax).
It also creates real clients to verify another player's stock update and stale-pick
rejection/retry in all modes. A deterministic local-engine production replay with
two gold recipients and one remaining card cancels all gold before seeding the
real room; both clients' subsequent picks reject with `NO_PENDING_GOLD`, and
the retained bank stock stays redacted correctly. This replay is not a live-server
dice-roll check. The older last-card UI seeds deliberately retain two pending
choices to exercise empty-bank cleanup; real production now caps a sole recipient
to one choice before broadcasting.
See `games/catan/RESPONSIVE_UI.md` for implemented panel layouts and remaining
work; scenario availability is not visual sign-off.

2026-10-09 resource-stock change verification in the rules-panel worktree:
`npm test` passed 1,697 tests across 118 files; frontend lint had zero warnings,
and the production build passed with existing chunk-size/plugin timing notices.
The updated resource-shortage browser script passed real multi-client broadcasts,
stale-choice retry and replay-based shortage rejection in all three bank modes,
plus the picker checks at 280×568, 320×568, 568×320, 768×1024 and 1280×720
(15 mode/viewport combinations). The narrow last-card resource notice obstructs
the Hub trigger until dismissed; recorded as UX-CATAN-01, not fixed in this rule
change. The user's single-city shortage test exercise remains pending; this is
not a claim that the learning task or physical-device acceptance is complete.

2026-10-10 follow-up: the user's single-city test now checks the returned action
success and has a shorter title; the exercise is accepted. Full `npm test`
passed 1,698 tests / 118 files after an initial 5-second timeout in
`start.test.mjs`'s invalid-production-configuration test. That test passed
separately and the unchanged full suite passed on recheck. The user accepted
UX-CATAN-01 because the resource notice can be dismissed; no layout change or
new browser/device acceptance was performed in this follow-up.

```
Lobby ─ <DevPanel/> ─ compact link to /dev
                          │
   /dev ─ searchable/filterable Scenario Workbench
                          │
   /dev/:gameId/:scenarioId?mode=view|animate|live&seat=&seed=&speed=
                          │  (DevScenario + edge control dock)
        ┌─────────────────┼──────────────────────────┐
     view/animate                                   live
        │                                             │
  engineRunner.runScenario()                   liveSession.startLiveSession()
   replays the REAL engine with a               creates a real room, spawns N
   SEEDED rng → state frames                     scripted bot sockets, START_GAME,
   (real getStateForPlayer redaction)            seeds via DEV_SEED_STATE, then
        │                                         stays inside the /dev route
  devChannel.injectInbound('GAME_STATE_UPDATED', frame)
   feeds frames to the component's OWN
   socket subscription (no server)
```

- **view** = inject the final frame once.
- **animate** = inject frames on a timer (and/or drive them by hand via `window.__dev`).
- **live** = the real socket path; bots react to `GAME_STATE_UPDATED` with deterministic presets. Replay settings are also passed through the real room's settings validation before start, so registered variants and modes remain consistent on restart. Use the game's namespaced settings bag for variants.

The `/dev` workbench searches both English and Chinese game names. Its game filter uses
English names and includes every registered game, even before that game has a scenario.
Game headings show both names and use a native disclosure toggle to collapse each group.

Because `view`/`animate` replay through the **same engine the server runs** (seeded),
replay actions are checked against the engine. The anti-drift test
(`platform/web/src/lib/dev/devScenarios.drift.test.mjs`) covers explicitly registered
scenario modules in CI. Literal state factories do not prove legal reachability,
and newly discovered files must be added to the test before they are covered.

---

## The per-game contract: `games/<id>/frontend/devScenarios.js`

```js
export const presets = {                 // bot policies for live mode (optional)
    turn:    { minimal(state, botId) { /* → action | null */ } },
    trade:   { accept() {…}, reject() {…} },
    discard: { highest(state, botId) {…} },
    setup:   { 'first-legal'(state, botId) {…} },
};

export const scenarios = [
    {
        id: 'roll-production',                 // unique within this game
        label: '掷骰 · 资源飞行',
        description: 'Short tooltip',
        seats: [{ name: '玩家1 (你)' }, { name: 'Bot 2' }, …],   // N seats; index 0 = viewer/host

        seed: {                                // EXACTLY ONE of replay | state
            rngSeed: 7,
            replay: {                          // preferred: valid-by-construction, animatable
                settings: { /* roomData.settings */ },
                actions: [ { seat: 0, type: 'ROLL_DICE', payload: {} }, … ],
            },
            // state: ({ ids, seats }) => ({ …full gameState… }),   // escape hatch for unreachable boards
        },

        bots: { 1: { onMyTurn: 'minimal', onDiscard: 'highest' }, 2: {…} },  // per-seat (index); enables live mode
    },
];
```

**Rules**
- Without `playerCount`, `seats.length` is the fixed player count. Variable fixtures opt in with `playerCount: { min, max, default?, reason? }`, within the registered game's limits; `seats` must supply `max` templates. `default` is an integer within that range and preserves the original fixture count when more templates are added; when omitted it remains `seats.length`. Fixed or narrower regression fixtures explain their constraint in `reason`, shown below the Players control. The control resolves selected seats **before** IDs and seeding. Factories must build a coherent state for those IDs, including ownership, decks and per-player records; adding count metadata alone does not adapt a hard-coded replay or state. Player references in replay actions and bot configuration use seat indices.
- Optional `observers: [{ name, online?, isHost? }]` supplies spectator templates. The DEV Spectators control selects 0–`MAX_ROOM_MEMBERS - players` (currently 20 total room members), with at least one when viewing as a spectator. Extra spectators receive generated names. Engine seat IDs and room participant IDs match. In View/Animate the first observer uses the spectator viewer's identity; without a template, that viewer is named `You`. The first seated player is the default virtual host unless an observer has `isHost: true`. Live creates authenticated, online development sessions for observers, without seats or bot reactors; simulated `online`/`isHost` flags only apply to preview. Restart/count changes dispose of all created guest sockets and the old room.
- `seed.replay.actions[].seat` and `bots` keys are seat **indices** — never raw player ids.
  The platform maps index → real id per mode (view/animate: viewer id + `dev-seat-N`; live:
  host id + bot player ids).
- `seed.replay.actions` accepts an array or a synchronous `({ ids, seats, seed }) => actions`
  factory. `seed` is the effective RNG seed after the URL override and scenario default
  are resolved. The factory runs once for the selected roster before replay. For example,
  Treasure Hunt adds the third player's configuration actions only when three players
  are selected; its default remains two. Factories expose Animate without being invoked
  during scenario discovery; an empty array remains View-only.
- Optional synchronous `seed.replay.prepare(state)` sets up a controlled fixture
  after real engine initialization, before the first frame and replay actions.
  Per-viewer projection still runs afterward. High Society uses it to fix the
  demonstration starter while production games choose a random first player.
- `seed.replay.actions[].payload` may be a literal object or a synchronous factory
  receiving the current authoritative state. Factories must only read state and return
  the action payload; this lets guarded actions use the current decision version.
  No Thanks uses `state => ({ roundId: state.roundId, actionSeq: state.actionSeq })`.
  Its shuffled cards and turns remain seed-deterministic; `roundId` is a fresh public
  identity on every initialization so prior-round requests cannot apply to a new round.
- A scenario has **either** `replay` **or** `state` (the registry validates this).
- `state` is a factory receiving `{ ids, seats }` (real ids, index-aligned) — use `ids[0]`,
  `ids[1]`, … wherever a player id appears, so literal states never hard-code placeholders.
- `replay` is preferred (drift-proof + the only thing `animate` can play). Use `state` for
  contrived/terminal boards that aren't reachable by legal play (winner banners, edge cases).
- Distinguish synthetic visual fixtures from playable fixtures. A visual asset gallery
  may intentionally show more copies than a physical deck contains; describe that limit
  and keep it out of Live. Playable fixtures need complete authoritative inventories,
  valid actors and engine-valid actions for every supported player count. A passing
  rendered preview alone does not establish those properties.

---

## URL & query params

Catan timer 专属入口：`/dev/catan/timer-main?mode=live` 为 30 秒主阶段；`/dev/catan/timer-interrupt?mode=live` 为主阶段与修路共用 70 秒余额、被金矿 30 秒暂停的等待。领取后继续同一余额，两条免费路完成不会重置主阶段时间；余额耗尽则先完成剩余合法道路，再结束回合，途中金矿先领取。view 可检查显示，live 才验证服务器同步与超时。场景为显式 state fixture；计时规则和加时限制见 [Catan TIMER.md](games/catan/TIMER.md)。

```
/dev/:gameId/:scenarioId
```
| param | default | meaning |
|---|---|---|
| `mode` | `view` | `view` \| `animate` \| `live` |
| `seat` | `0` | seat index, or `spectator` for a read-only view/animate perspective; live still uses seat 0 |
| `players` | `playerCount.default ?? seats.length` | selected player count, clamped to the fixture's supported range; missing/invalid values use the default; fixed fixtures show a disabled control |
| `observers` | declared observer count, at least 1 for spectator perspective | spectator count within the shared room-member limit; includes the viewer in spectator perspective |
| `seed` | scenario `rngSeed` | RNG seed override |
| `speed` | `900` (animate) / `700` (live) | ms between frames / bot actions; `0` = instant |

`gameId` is the **registry id** (e.g. `battle-line`, `catan`). The page recomputes from the
URL, so refresh just re-runs it — no reliance on `location.state`.

Catan `timer-main`, `timer-long-name` and `timer-interrupt` support 2–4 players.
For example, `/dev/catan/timer-long-name?mode=view&seat=0&players=2&observers=3`
shows two actual engine players plus three room spectators. Use the Players/Spectators
controls inside the expandable DEV dock; changing a count rebuilds the scenario and saves
it in the URL. A removed perspective resets to seat 0. Live uses the same counts with
real room membership. Existing fixed fixtures retain their player count. The workbench
shows an allowed range and default separately, such as `2–4 seats · default 2`;
the number of supplied templates is not the default roster size.

### Player ranges across games (2026-11-02)

| Game | Ordinary scenes | Preserved defaults and focused exceptions |
|---|---|---|
| Treasure Hunt | 2–3 | Default 2; exact terminal replay stays at 2. |
| Marrakech | 2–4 | Default 2, or original 4 for the final board; bankruptcy comparisons require 3–4. Numbered Player Intel presets keep their stated counts. |
| Battle Line | 2 | Two-player game; every fixture explains its fixed count. |
| Catan | 2–4 | Original defaults 3 or 4; road-transfer/simultaneous-victory and the two-crown asset gallery require 3–4. Low-road-stock supports 2–4. |
| No Thanks | 3–7 | Default 3; numbered layout presets keep their stated counts, exact tie fixtures keep 3. |
| High Society | 3–5 | Generic auctions default to 3; exact card-sequence, special-result and five-player display replays keep their original 3 or 5. |
| For Sale | 3–6 | Default 3, room-members preview 4; numbered buying, six-player selling and the 20-member room preset retain their stated counts. |

No Thanks `mid-runs`, `mid-runs-public`, `big-pot`, `game-over` and For Sale's
synthetic display boards preserve their original visible numbers rather than
repairing incomplete inventories or inventing a legal match history. Their descriptions
identify that limit; they remain View-only. Catan's asset gallery and its derived
low-stock scene likewise keep illustrative card counts and expose View only.
Changing player counts does not add Live capability to any scene.

Run `node platform/web/src/lib/dev/scenario-rosters.browser-check.mjs` against an
existing dev server (`DEV_SCENARIOS_URL`, default `http://127.0.0.1:5191`).
`ROSTER_GAMES` optionally selects comma-separated game IDs. The check visits each
scene's default and range endpoints, tests Animate where present, spectator limits,
reload and narrow/short controls, and opens endpoint Live rooms only for games
with an existing variable Live scene. Live checks require the development-session
backend. Engine-level roster/supply/privacy assertions live in each game's fixture tests.

### Spectator verification (2026-10-05)

Use `seat=spectator` in **view** or **animate**. Every seated player gets a
synthetic ID; the actual viewer ID remains outside the engine participant list.
The real engine then produces its spectator projection. For example,
`/dev/for-sale/selling-partial?mode=view&seat=spectator` shows public Checks,
submission slots and card backs, with no Your Hand / Bid / Pass / Play Card.
Perspective can be changed in the scenario controls without a full URL load.
Live mode still requires its host at seat 0 and does not simulate an unseated host.

Representative checks: For Sale `selling-partial` and `6-player-buying`, Battle
Line `dense-battlefield`, Catan `mid-game`, Treasure Hunt `opening`, No Thanks
`fresh`, Marrakech `opening`, High Society `opening`. Test at 390×844 and
1440×900 with `mode=view&seat=spectator`; public boards remain visible,
participant-only prompts/hand controls remain absent or disabled, and More /
chat / rules remain available. For Sale retains the separate selling slots and
horizontal public-card scrolling. Catan retains public bank stock and dice,
without another player's private inventory. A separate real-Socket integration
test covers all seven games' start/rejoin/refresh, forged spectator actions,
chat and unseated-host administration; it is not a multi-browser live test.

Catan spectator follow-up (2026-10-06): `mid-game` at 320×568, 568×320 and
1440×900 keeps the public bank, actual rolled dice and "You are spectating"
status, without personal resource/dev-card regions or game actions. Before the
first roll, no fabricated dice result is shown. `discard`, `waiting-discard`
and `resource-workbench-hidden` do not open participant prompts; `end-game`
stats can be dismissed and reopened from the dock. Seat 0 retains its player
dock. Targeted pendingTrade is filtered; proposal chat is public by design,
while stolen resource details go only to the thief and victim. Catan's 463
tests and the full 1,588-test suite passed, with zero-warning lint and build.

---

## `window.__dev` — agent stepper (view / animate)

Exposed only in view/animate so a browser agent can drive frames deterministically instead
of racing the auto-play timer:

```js
window.__dev.frames        // array of state frames
window.__dev.index         // current frame index
window.__dev.getState()    // current frame (for assertions)
window.__dev.seek(i)       // jump to frame i (injects it)
window.__dev.step(n = 1)   // advance n frames
window.__dev.play(ms)      // start auto-advance
window.__dev.pause()       // stop auto-advance
```

Example — verify a transition: `window.__dev.seek(0)` → screenshot → `window.__dev.step(1)` → screenshot.

**Verifying dice → FlyingCards:** load `roll-production` in **live** mode, then click 掷骰 (ROLL_DICE)
at `TURN_START` to watch the real engine's production animation; or append a trailing
`{ seat: 0, type: 'ROLL_DICE' }` action to the replay to capture it as animate frames.

---

## Seedable RNG

`view`/`animate` need reproducible decks/dice. Engines using this seam accept an optional final
argument `{ rng = Math.random }` on `initializeGame` / `processAction` and route every
shuffle/dice/draw through it (`shared/rng.js#createRng(seed)` is a mulberry32 PRNG).

> **Invariant:** any *new* randomness added to an engine with seeded scenarios MUST route
> through the injected `rng` (default `Math.random`) or it breaks dev-scenario determinism.
> The default (no-rng) path is unchanged, so the server and existing tests are unaffected.

Other engines get this seam only when they gain scenarios that need it.

---

## File map

Local screenshots, throwaway mockups and verification copies stay in `.browser-check/`; Git ignores this directory and Vitest excludes it from test discovery. Keep maintained dev-only previews and browser checks in the owning game's frontend directory, not inside local verification copies.

### No Thanks production A layout

2026-10-09: the permanent player-count/settings strip is removed. More → 房间设置 opens the shared room panel directly on Settings; No Thanks offers Members and Settings only. Read-only values come from the player-projected settings; the icon matches Catan's two sliders. `GameTopNav.roomSettings` / `keyBindings` supply content; only available tabs and matching menu entries render. The layout browser check verifies hidden/public values, no editing controls and the 960/1280 boundaries. Outside phone-portrait, the earlier width-only layout still needs a short-landscape improvement: at 844×390 the 249px sticky dock obscures the public card area. This is a recorded design limitation, not a completed landscape acceptance.

The production Board uses fixed seat order including self in both stack/split layouts. Split places public cards and actions/status together on the right; stack retains its sticky controls. Use `/dev/no-thanks/layout-7?mode=view&seat=0` or `seat=spectator`; `layout-3` through `layout-7` cover all counts with complete artificial resources and scenario-owned identities. Live seat 0 can act while others wait. `layout-7-long` adds long names, public counts and waiting; `no-chips`, `bridge-runs` and `tied-game-over` cover boundaries. `layout-long-hand` supplies 23 consecutive cards for horizontal scrolling; `layout-many-runs` supplies eleven isolated groups and a legal 14 bridge for desktop wrapping budgets and same-size layout stability.

2026-10-10 phone-portrait iteration: at widths ≤599px with portrait orientation, the normal table is about 170px high (72px deck / 88px current card). The top turn and intel headings are removed. Avatar rings reuse public room colors; identity/role and right-aligned chip/card/score columns share one PlayerHeader, including the own dock. Current-player borders and the bottom “X 的回合” label replace the top prompt, including spectator views. The take button uses a 30×42px NumberCard with a complete accessible name. At 300px, keep at least 40px for names, wrap numeric groups when necessary, and reveal long names on focus. layout-3…layout-7 each has a seven-card, three-run seat 1; also check seat=1 for a dense own hand. First verify 390×844, then 300×650, 320×568 and 430×932. The 599/600px portrait boundary and other viewport geometry remain as before. Request item 9 (remove the two leading button emoji) was submitted and accepted on 2026-10-11: the 390×844 layout-7 seats 0/1 and no-chips checks retain labels, SVGs, 48px targets and correct enabled states.

Run `node games/no-thanks/frontend/layout.browser-check.mjs` with optional `NO_THANKS_DEV_URL`. It checks 3–7 players on phone/desktop in player and spectator views, 300px and responsive boundaries around 960/1280px, reachable final players above the mobile dock, waiting controls and absent taunt buttons, light/dark theme icon centering, Hub rules/collapse, and closing/reopening a tied ranking. It injects a real engine's terminal spectator projection while Hub is open to verify that ranking replaces the mobile Hub and retains Tab/Escape/focus behavior. The existing replay-motion frames verify chip flights and a take flight into the own dock. The shared Hub remains at one React position as layouts resize. Also run `actions.browser-check.mjs` for Live submission/timeout/disconnect and reduced-motion replay regression; View alone does not prove network behavior. Screenshots belong in ignored `.browser-check/`. Physical-device and multi-browser checks remain separate.

### Shared room-panel mockup (candidate design, 2026-10-09)

2026-10-10: preview reuses production `RoomPanel` and `RoomSettingsList`.
`/dev-ui/shared/room-panel` previews the shared panel for all seven enabled games.
It is dev-only and does not join a room or send game actions. Select a game,
generic light/dark or candidate game colors, phone/small-phone/landscape/tablet/
desktop viewport, roster state (full seats, 20 total members, loading, empty),
and participant/observer identity. The iframe uses actual viewport dimensions.
For example, `/dev-ui/shared/room-panel?game=catan&device=phone` shows three tabs;
All games show members/settings; Catan, For Sale and Battle Line additionally show keys.
Settings use a fixture player count (spectators excluded), supported game
mode when multiple modes exist, and actual variant definitions. Each setting
places its title on the left and read-only value on the right, with descriptions
below the whole title/value row in browsers supporting subgrid and
`::details-content`. Older browsers retain the previous left-column help layout.
The list starts directly with player count, without a read-only notice banner.
All setting descriptions use native, initially closed `details` / `summary` with
the setting title and a chevron as the entry (candidate B), including players
and game mode. The right-hand value is outside the disclosure.
Display rows no longer need `collapsible`; every row has the same interaction,
regardless of setting key or description length. Descriptions justify both edges, with
the last line start-aligned. Value chips stay at the right edge of their column,
with centered text on every line; option wording remains unchanged. The header
uses 玩家 / 观众 for the viewer's role, rather than implying a lifecycle phase.
Rows open
independently; settings stay mounted in a hidden container when inactive,
preserving expansion across tab switches. Closing the panel or recreating the
preview resets the disclosures. Summary supports native Enter/Space and at least
a 44px target; hidden summaries are excluded from modal focus traversal. The
right-hand value column and fixed shell dimensions remain unchanged.
Key guides reuse shipped
Catan/For Sale content and shared keycaps. Twenty members means actual maximum
player seats plus spectators (No Thanks: 7 + 13), not twenty players. One short
name is replaced by exactly fifteen capital Ws to check wrapping.

The shared shell is `min(560px, viewport width - 32px)` by
`min(640px, viewport height - 32px)`, further inset by device safe areas.
At 390×844 it is 358×640; at 568×320 it is 536×288. The header uses the Chinese
game name, includes a separate copyable room code, then the English game name
and presence/role context. For example: 不了，谢谢！ / No Thanks!.
The 玩家/观众 labels describe participant/observer identity, without implying
waiting, game-over or disconnected lifecycle states.
Header and tabs stay fixed; only the body scrolls, preserving each tab's reading
position. Copy success/failure occupies an overlay without changing shell size.
Tab switching preserves position, including after dragging. Only viewport
resize recenters the panel. Preview and production share layout and interaction;
palette controls and artificial roster data remain dev-only.

`canvas=1` opens the probe directly for verification. Run
`node platform/web/src/pages/room-panel-mockup.browser-check.mjs`; set
`ROOM_PANEL_DEV_URL` for a different origin (default localhost:5174).
Checks cover all seven games at 300×650, 320×568, 390×844, 568×320, 768×1024,
1440×900, fixed geometry between tabs, body scrolling and reading position,
copy success/failure, focus containment, Escape/backdrop, reopening and toolbar
interaction. Disclosure checks additionally cover Catan and No Thanks at
320×568, 390×844, 568×320 and 1440×900: default closed state, independent
expansion, preserved state across tabs, keyboard toggles, hidden focus exclusion,
unchanged value-column placement and shell size. This is design verification,
not live multiplayer or physical-device
testing. Candidate colors for games without existing overrides are illustrative.

### Shared player palette (2026-10-11)

The approved nine-color palette now lives in `shared/constants.js`: red, blue,
purple, green, orange, brown, teal, pink and cyan, in that order. The temporary
player-color mockup, its route and dedicated checks were removed after approval.
Its earlier eight-background / four-viewport comparison is historical design
evidence, not a maintained scenario. The palette is not validated for color vision.

Use `/dev/no-thanks/layout-7?mode=view&seat=0` to verify seven distinct board
and member avatar rings (the seventh is teal), including light/dark themes.
Run `node platform/web/src/components/game/chat.browser-check.mjs` with
`GAMEHUB_DEV_URL` set to `http://localhost:5174` for the maintained cross-game
chat/member-color check. Existing engine colors are preserved;
new games and restarts use the configured palette. Catan and Marrakech keep
their independent palettes.

Application verification on 2026-10-11: 1,812 tests / 120 files, zero-warning
frontend lint and production build passed. The maintained seven-game chat check
passed, including member/chat color matching and Catan piece colors. A focused
No Thanks seven-seat check passed at 320×568, 568×320 and 1440×900 in both
themes; phone board/member screenshots were inspected. Physical devices and
color vision were not checked; the build retains its existing large-chunk warning.

### No Thanks layout mockups

Current unified policy (2026-10-13): all widths use normal stack → compact
stack spacing → usable split → scrolling stack. Tokens use actual game width
after the Hub and are passed unchanged to CSS. Stack spacing restores
continuously before public cards grow; collected-card/text sizes do not
shrink. The 1280px boundary selects chrome only.
Stack/split capacity now counts players, controls, gaps and reserve only;
the public cards/labels/winner text may scroll completely out of view.
`playersAndDockFits` reports core capacity, while `stackFits` still reports
whether the resolved complete stack needs no page scrolling.
Split checks minimum public/
control height. Actual terminal footers and wrapped labels have separate
budgets. Same-size actions stay latched; geometry/new-round/terminal changes
re-evaluate. Same-width height reductions while editing keep pre-edit geometry
until blur, including gradual steps at either chrome tier.

Formal `node games/no-thanks/frontend/viewport.browser-check.mjs` covers
91 paired/boundary dimensions, 3–7 players, Hub states and spectator stress
scenes: 549 combinations, plus gradual keyboard-like height changes and
draft/blur behavior at 1100/1440px. `layout.browser-check.mjs` covers full
portrait/Hub/ranking/animation; `landscape.browser-check.mjs` covers split
geometry, fixed-gap centering and bridge layout stability at 1352×566.
Compare auto/stack/split via the all-width “布局策略” select; forced splits
still require public/control height and column width. Only frozen development
previews accept the override.

Four players at 1000/1001/1002×750 use stack; 1002px uses normal spacing
even though the complete page scrolls. Four/five at 1440×900 also use normal
spacing; seven at 1920×1080 use stack. At 1280×1600 with expanded
Hub, game width is 940px and player/action width is 852px. The dated records
below describe superseded iterations. Latest verification is in the game
README; hardware/Safari/safe-area/soft-keyboard/actual zoom remain unchecked.

2026-10-15 keyboard follow-up: No Thanks adds N (refuse/pay one chip) and T
(take the card/pot), with native focused Enter/Space and a shared-panel guide.
Run `node games/no-thanks/frontend/keyboard.browser-check.mjs` with optional
`NO_THANKS_DEV_URL`. The full flow runs at 390×844: Live tests pending/animation
locks, held T/Enter across unlock, native Enter/Space on Refuse, zero chips,
waiting after refusing, modifiers/IME, O/dialog/nav guards; View checks seat 1,
spectators and `tied-game-over`. Live always controls seat 0. Live N/T and guide
smoke checks also run at 844×390 and 1440×900, with real desktop-chat typing;
the guide is checked at 300×650. The runner limits repeated Live creation to
respect existing join rate limits. All 2,224 tests / 138 files, zero-warning
lint and build passed; screenshots were inspected at 300px. Hardware/Safari
and the full unrelated viewport matrix were not repeated.

2026-10-14 main-sync verification: 1,878 tests / 124 files, zero-warning
lint, build and a zero-vulnerability production dependency audit passed.
The 91-size / 549-case formal matrix, portrait/animation/ranking/Hub,
landscape/bridge/resize/new-round, 76-canvas mockup, three-size Live and
cross-game More/RoomPanel/Hub checks passed. The shared rule reader passed
58 menu/game cases after retaining both sets of development routes and
No Thanks scoring/tie/privacy content. Independent integration review found
no actionable issue. No Thanks gameplay shortcuts remain deferred.

2026-10-12 overall viewport audit: [full report and proposed policy](games/no-thanks/RESPONSIVE_AUDIT.md)
covers 83 dimensions with rotation pairs, 3–7-player layouts, Hub states and
spectator stress/terminal scenes, totaling 509 completed combinations. No
recorded page JavaScript errors, whole-page horizontal overflow or action
targets below 44px; two blank-page load timeouts passed isolated retry.
Temporary DOM probes support normal/compact stack preference before split;
extremely short public/control columns need an additional height guard.
At that date this was an audit/recommendation, before the unified resolver
above; the desktop-only selection below describes that version.
Physical devices/Safari/keyboard/real zoom and Live were not tested here.

2026-10-12 all-viewport side-list follow-up: split rails center the player
list as one group with fixed 8px gaps at every width, using flex columns
and list `margin-block:auto`. Overflow resolves auto margins to zero so
lists start at the top and scroll. This supersedes desktop-only centering
and mobile top-alignment records below. Three-player 844×390 centering,
three-player 568×320 overflow and seven-player end reach passed, along with
1844 tests / 121 files, zero-warning lint and build. Physical devices/Safari
and Live were not repeated for this CSS-only change.

Historical desktop selection (2026-10-12): viewport width ≥1280px first uses a
candidate stack height budget from `responsiveLayout.js`: row heights
(including wrapped card runs), player gaps, controls/status, layout
padding/gaps and 24px reserve. Remaining height goes to the public region.
Stack if it accommodates the minimum public region (normally 170px); adapt
deck/current-card widths between 88 and 128px, keeping collected cards at
56px. A full-size normal public region needs 226px. Otherwise
split requires usable width ≥572px (520px for height <500px) and W/H≥1.2.
If neither fits, retain stack with scrolling. Width <1280px keeps the accepted
mobile rule. Short split lists at every viewport center vertically; overflowing lists start
at the top and scroll. Selection updates on viewport/Hub geometry, count,
viewer role, round ID and game-over changes, not same-size card actions.

Compare `/dev-ui/no-thanks/layouts?layout=play&players=3&device=desktop&seat=0&ntLayout=auto`:
“桌面布局” selects auto/stack/split in frozen development previews only.
Mobile ignores overrides. `laptop` is 1366×900; `layout-many-runs` contains
eleven isolated groups at seat 0. 1440×900/3 players budgets 787px≤820px
and stacks with 128px public cards; 4 players has a minimum budget of
852px>820px and splits. At 1440×960 it stacks with 108px public cards.
1920×1080/5 players stacks at 999px≤1000px with 107px public cards.
The many-runs laptop stacks at 820px with 88px public cards; at 1366×844
it splits because its minimum budget exceeds the available 764px.
The legal 14 bridge reduces needed rows, but cannot flip layout mid-action;
the next resize uses current cards and a new round recalculates immediately.
The landscape script covers these decisions, complete stacked-page fit,
short-list centering, overrides/mobile invariance, bridge stability and round
reset. Budget tokens must track CSS; hardware safe areas/fonts are unverified.

Remaining-height/presentation verification: 121 files / 1845 tests,
26 focused budget tests, zero-warning workspace and changed-file lint,
production build, full portrait/layout/animation and extended landscape
checks passed. Empty-hand text centers in both axes. Playing spectators use
the shared action row: centered `You are spectating` replaces both buttons,
with the unchanged turn text below. Checks cover 390×844, 844×390 and
1440×900, adaptive four/five-player stack fit and bridge stability at
1366×844. Phone spectator, four-player 108px and five-player 107px screenshots
were inspected. Live, physical devices and Safari were not repeated.
This supersedes the fixed 128px budget and separate active spectator dock.

Earlier desktop-fit verification: 121 files / 1844 tests, zero-warning workspace and
changed-file lint, production build, full portrait/layout/animation regression
and extended landscape checks passed. The latter verifies 3/4/5/7-player
fit, centered desktop lists, unchanged mobile top alignment, legal bridge
stability, resize/new-round recalculation and preview overrides. Three-player
stack/split and four-player large-screen screenshots inspected. Live and
physical-device/Safari checks were not repeated; the existing chunk warning
remains.

2026-10-12 refinement checks: `landscape.browser-check.mjs` additionally
checks transparent-at-rest name scrollbars and keyboard-focus visibility at
all nine sizes, scrollability, matching action-strip/button top radii, and
regular/large public-column width ≤480px with more width for players.
Shared Hub geometry uses
`node platform/web/src/components/game/gamehub-header.browser-check.mjs`:
seven games at 1280×900 and 1440×900 in their existing themes, including
No Thanks light/dark. It checks exact 44px targets, centered icons, reachable
chat/rules switching and header bounds. Catan retains its existing portrait
Hub contract; No Thanks portrait Hub is covered by its full layout script.

Refinement verification passed: 121 files / 1827 tests, zero-warning
workspace/changed-file lint, build, full No Thanks portrait/landscape checks
and the seven-game Hub header check. No Thanks phone/desktop and For Sale
desktop screenshots inspected. Live actions were not repeated for this
style-only refinement; physical devices/Safari remain untested.

No Thanks split public/action follow-up (2026-10-12): `nt-public` centers
public cards and controls/status as one vertical group. Buttons and turn text
sit directly below the card/pot grid (12px regular, 8px compact), with no dock
background/border. Spectator/result status follows the same grouping; stacked
layout retains its sticky strip. The landscape script checks the ≤24px gap,
transparent backing, reachable errors, fixed public group while the rail
scrolls, and full spectator card/pot visibility. Portrait/animation regression
checks the wrapper's `display:contents` behavior indirectly through geometry.

Public/action follow-up verification: 121 files / 1827 tests, zero-warning
workspace/changed-file lint, production build, nine-size landscape checks
and full portrait/layout/animation regression passed. Desktop and 568×320
seven-player long-name screenshots inspected. Live/physical-device/Safari
checks were not repeated for this layout-only change.

2026-10-11 landscape baseline (desktop selection superseded above): measure actual main width W
after the Hub, and height H after the 64/80px navigation. W ≥520px and
W/H ≥1.2 uses a left list containing every fixed seat, including self, and
public cards/actions on the right. Otherwise use the portrait stack. The
left list scrolls independently; self has no duplicate hand dock. Split
density is compact below H=500px, large at W≥1200px and H≥800px, otherwise
normal. Public/collected cards are 88/40px compact (80/36px below H=300px),
104/48px normal, and 128/56px large; action heights are at least 44/48/52px.
The rail container at ≤420px places metrics beside identity and cards below.
This supersedes the historical landscape dock/deferred notes below.

Production preview: `/dev-ui/no-thanks/layouts?layout=play&players=7&device=widePhone&seat=2`.
The “正式页面” choice loads actual frozen View scenarios inside an iframe:
3–7 players, any self seat or spectator, dense hands, long names, zero chips
and tied game-over. Actions do not submit; Hub/theme/More and scrolling work.
Canvas scaling preserves the selected internal viewport. Device keys include
`phoneLandscape` (568×320), `widePhone` (844×390), `compact` (1024×768),
`nearSquare` (1024×960), `hubSquare` (1280×1024), `desktop` (1440×900),
`largeDesktop` (1920×1080), `narrowLandscape` (480×320), and `ultrawide`
(2560×1440), alongside the existing portrait presets. Original A/B choices
remain local mockups and retain their previous interaction behavior.

Run `node games/no-thanks/frontend/landscape.browser-check.mjs` with
`NO_THANKS_DEV_URL` when needed. It checks those nine landscape/fallback sizes
as player and spectator, seven ordered seats, unique animation targets,
independent scrolling, fixed public area, equal card sizes, reachable errors,
44px actions, complete spectator public-card visibility, and no overflow.
At 1280×1024, collapsing Hub changes usable space from 940×944 (stack) to
1200×944 (split), retaining the chat draft. The production preview controls
are checked too. `actions.browser-check.mjs` adds 844×390 Live action coverage
to the existing phone portrait and desktop cases. Hardware/Safari acceptance
and user visual feedback remain pending.

2026-10-11 landscape verification: 121 files / 1827 tests, zero-warning web
lint, production build, full portrait/layout/animation checks, nine-size
landscape checks and production preview controls passed. Live checks passed
at 390×844, 844×390 and 1440×900. The existing server reached its 50-room
limit; Live verification used temporary isolated services without deleting
retained rooms. Compact spectator, near-square and desktop screenshots were
inspected. The build retains its existing large-chunk warning.

Current production portrait layout (2026-10-11): all `(orientation: portrait)`
viewports, including square ones, use one fixed-seat column containing self.
Below 600px, public/collected cards are 88/40px; at 600–1000px they are
104/48px; above 1000px they are 128/56px with 18px names and 36px avatars.
The centered main column caps at 900px, or 1100px above 1000px; the action
strip matches the player-list width. Below 390px, metrics sit to the right
of identity and collected cards occupy the next row. Height ≤700px reduces
vertical spacing, preserving card/font sizes and 48px actions (52px on large
portrait). Chrome follows width independently of orientation: below 1280px,
64px navigation and modal Hub; from 1280px, 80px navigation and a permanent
340px side Hub (80px collapsed). Portrait spectator/result status is sticky
at the viewport bottom, while the final player remains reachable above it.
The production layout check covers 3–7 players at 390×844, 768×1024,
1024×1366, 1280×1600 and 1440×900, plus 300×360, 390×650, 600×600,
600×700/701, 768×800, 389/390px and 1000/1001px boundaries, and 1280×1280.
It checks action/list width alignment, narrow metric placement, size tiers,
player/spectator ordering,
last-seat reachability, orientation changes retaining chat drafts and unique
own animation targets, and portrait/landscape pass/take/deal flights.
The portrait audit additionally checks 1279/1280/1281px with side Hub
expanded/collapsed, empty collections, 1920×2160, tablet/desktop terminal
rankings, 44px Hub-header targets and 4.5:1 small board-label contrast in
both themes against gradient endpoints and player surfaces. At 1280×1600,
expanded/collapsed Hub leaves 876/1036px for the player list and action strip.
The dated phone-only records below describe earlier iterations.
Verification: 120 files / 1812 tests, zero-warning workspace/changed-file
lint, production build, full expanded layout/animation checks and
390×844/1440×900 Live checks passed. Tablet/wide portrait screenshots were
inspected. The later full-width action / large-tier / narrow-metric refinement
also passed 120 files / 1812 tests, zero-warning lint/build and full layout,
animation and Live checks; narrow and large portrait screenshots inspected.
2026-10-11 final portrait audit: 120 files / 1812 tests, zero-warning lint,
production build, expanded layout/animation and mobile/desktop Live checks
passed. Stable light/dark tablet/desktop and spectator screenshots inspected.
Portrait is the accepted browser baseline for the next landscape pass; short
landscape dock occlusion remains deferred. Physical keyboards, touch safe
areas and Safari remain untested.

2026-10-11 production follow-up: portrait deck and current card widths both
measure 88px. Names center beside avatars and scroll horizontally;
focus no longer expands them into wrapped lines. Self uses name/YOU identity rows;
HOST is absent from player headers. The user's deck rotation removal exercise
is accepted; isolation retains the translated stack edges. The take button now
uses a text card value and preserves its pot-chip visual and accessible name.
Production layout checks cover equal card
widths, straight/equal-sized visible cards, avatar/name centering, absent HOST
and scrollable long names, plus self's name/YOU rows and text-only card values.
The approved portrait follow-up is implemented: widths ≤599px in portrait
use one column in fixed engine seat order, including self. P3 stays at P3 for
every player/spectator view. Each entry has identity/numbers left and cards
right, wrapping below when space is insufficient; the 390px fixtures use
86px entries and 300px fixtures use 150px. Chips/card score/total score share
one row below the avatar/name. Names are horizontally left-aligned
with vertical centering; self retains name/YOU rows. Portrait's own dock is
removed during play; only actions/turn feedback remain sticky (about 92px).
No Thanks taunt state, sender/listener, button and bubbles are removed.
Desktop 6–7-player spacing is compacted to accommodate the metric row.
Other viewports retain the previous own dock. Layout checks include
self at seats 0/1/2/6, target uniqueness, long runs, last-seat reachability,
spectator errors, rankings and the 599/600px boundary. Portrait Animate pass,
take and deal were checked; take lands in the fixed self seat. Full tests
passed 120 files / 1811 tests; zero-warning lint/build and layout/Live checks
passed. Physical devices remain untested.

Metric-row/taunt follow-up verification: 121 files / 1814 tests,
zero-warning lint, build and phone/desktop Live checks passed. 390px
three-digit metrics and 300px wrapping screenshots were inspected; the last
7-player desktop spectator entry ends at 890px in a 900px viewport.
The user waived the coding exercise; the maintainer supplied the taunt
zero-count assertion. The full layout script now passes, including waiting
viewports, long names/hands, Hub, rankings and animation. At 300px the wider
identity column fits the original long name, so the scroll stress check
explicitly lengthens it and verifies scrolling without page overflow.

`/dev-ui/no-thanks/layouts` is a maintained **dev-only design preview**, separate from the production Board and the view/animate/live scenario system. It compares A (left player rail) and B (top player grid), reusing the actual card assets, GameTopNav, More/member list, and GameHub. Select 3–7 players, four screen sizes, player/spectator, active/waiting/zero-chip/tied-game-over, hidden/public information and long names. Both layouts use the same complete artificial fixture and real engine projection; the game-over fixture has two equal winners for every supported player count.

Examples: `/dev-ui/no-thanks/layouts?layout=A&players=7` and `/dev-ui/no-thanks/layouts?layout=B&players=3&device=phone`. The toolbar scales an iframe with the selected **actual viewport size**, so shared media queries and fixed dialogs respond to the preview screen rather than the outer browser. `canvas=1` opens the selected layout directly, without the toolbar, for browser verification. Changing toolbar options or resetting recreates the local fixture. Chat and take/pass actions only update this preview; no live room is joined and no game actions are sent.

Run `node games/no-thanks/frontend/layout-mockup.browser-check.mjs`; use `NO_THANKS_DEV_URL` if the dev server uses a different origin. Fixture tests check card/chip conservation, spectator privacy and equal winners. The browser check covers both layouts and all counts on phone/desktop, then long names, zero chips, waiting and close/reopen ranking at tablet and compact desktop widths, shared member/rule entries and toolbar interactions. It is design/browser verification, not live Socket or physical touch-device verification.

| File | Role |
|---|---|
| `games/<id>/frontend/devScenarios.js` | Per-game `scenarios` + bot `presets` |
| `platform/web/src/lib/dev/devRegistry.js` | Glob discovery, `validateScenario`, `assignIds`, `listScenarios`/`getScenario` |
| `platform/web/src/lib/dev/engineRunner.js` | `replayScenario` (pure core) + `runScenario` (lazy engine loader) |
| `platform/web/src/lib/dev/devChannel.js` | `injectInbound` — feed states via the component's real subscription |
| `platform/web/src/lib/dev/liveSession.js` | `startLiveSession` — deterministic bots + `DEV_SEED_STATE` seeding |
| `platform/web/src/pages/DevWorkbench.jsx` | `/dev` searchable catalog grouped by game and capability |
| `platform/web/src/pages/DevScenario.jsx` | `/dev/...` route; visible playback state + `window.__dev` stepper |
| `platform/web/src/components/DevScenarioControls.jsx` | Collapsible mode, seat, seed, speed, restart, and frame controls |
| `platform/web/src/components/DevPanel.jsx` | Compact lobby launcher for the workbench |
| `platform/web/src/components/GameMount.jsx` + `lib/lazyGameComponent.js` | Shared lazy game-component mount (also used by `Game.jsx`) |
| `shared/rng.js` | `createRng(seed)` deterministic PRNG |
| `platform/web/src/lib/dev/devScenarios.drift.test.mjs` | Anti-drift: replays every scenario through the real engine |
| `platform/server/src/handlers/devHandlers.js` | Host-only, dev-only live-state seeding and teardown |

---

## Adding scenarios to a game

1. Create `games/<id>/frontend/devScenarios.js` exporting `scenarios` (and `presets` if you
   want live bots). Use `seed.replay` where the state is reachable by legal play; `seed.state`
   for contrived boards.
2. If the engine uses randomness, route it through the optional `{ rng }` seam (see above).
3. Add the game's engine + scenarios to `devScenarios.drift.test.mjs` so the anti-drift net
   covers it.
4. Restart the dev server — the `/dev` workbench auto-discovers the file and generates
   only the modes supported by each scenario. (Disabled games in the registry are skipped.)

---

## Browser verification workflow

Battle Line spectator checks use `dense-battlefield`, `scout-nine-cards`,
`scout-eight-cards` and `endgame-winner` with `mode=view&seat=spectator`.
At 320×568, 568×320 and 1440×900, check the centered themed status in the
action-slot location (bottom: deck backs/counts left, text right; landscape H<=600px
side dock: decks above text, centered), no hand/game
controls and the existing winner banner. Both hands and decks are server-masked,
including Scout returns and the finished view. Compare seat 0 for the original
hand tray and enabled main action.

Marrakech spectator checks use `opening` (direction), `ready-to-roll` (roll),
`payment-phase` (tax), `mid-game-bankrupt` (rug placement) and `game-over`
with `mode=view&seat=spectator`. Check the centered status inside the existing
action dock, no game-action buttons or selectable cells, and the original
ranking trigger inside the finished dock. Use 320×568, 568×320 and 1440×900;
compare seat 0 to ensure participant controls remain available. The server
projection strips every player's `rugInventory`; public counts remain visible.

Treasure Hunt rules/keyboard checks use
`node games/treasure-hunt/frontend/copy-keyboard.browser-check.mjs`, with optional
`TREASURE_HUNT_DEV_URL` (default `http://127.0.0.1:5191`). The existing `opening`,
`partial-setup`, `playing`, `moving` and `game-over` View scenarios cover 300×650,
568×320 and 1440×900 in participant/spectator views. It checks RoomPanel settings,
the eight-row keyboard guide, Rules chapters/notes/examples and GameMenu rules.
Both submitted preparation examples must appear as separate boxes in the
in-game reader and the visible GameMenu reader at all three viewport sizes;
the mobile GameMenu first switches from Join/Create to its Rules tab.
Keyboard interaction checks distinguish focus, preview, confirmation and Escape,
including O/dialog guards. Captured client payloads are applied to the real
engine initialized/replayed from the same fixture, then its filtered state is
injected through the existing dev channel. This verifies engine acceptance and
UI updates. A separate injected public terminal view checks the leaderboard's
15-step path around a wall against the engine and places the 8-step player
ahead; this isolates display calculation rather than replaying an endgame.
Frozen View scenes do not verify real Socket delivery. Screenshots
are saved in the OS temp directory. Physical devices remain separate acceptance.

Treasure Hunt spectator checks use `opening`, `playing`, `moving` and
`game-over` with `mode=view&seat=spectator`. The new play/results scenarios
complete setup and turns through real engine actions. Verify the centered
"You are spectating" action-area panel, disabled board cells, public player
information and the final ranking trigger at 320×568, 568×320 and 1440×900.
Before game over, targets and pending setup choices remain server-redacted;
the final reveal is public. Participant action controls retain their layout.
Use `partial-setup?mode=view&seat=0` to check that the completed configurer
still sees the confirmed next-player start in the waiting instruction; seat 1
has not yet configured its choices. During setup, confirmed starts remain
visible only to their configurer in the server projection; all perspectives
hide board pawns until setup completes. Check `partial-setup` as seat 1 and
spectator too: no pawns or setup actions for spectators. In `playing`, both
starts and pawns become public while targets remain private.

For Sale layout checks use `/dev/for-sale/full-hand?mode=view&seat=0` for a
ten-card hand and `six-player-selling` for six checks, six submission slots
and long player names. `4-player-buying`, `5-player-buying` and
`6-player-buying` cover opening auctions at each capacity. These fixtures
initialize/replay the real engine and are covered by the For Sale drift tests.
Player intel uses an auto-fit grid in every viewport: it wraps when the next
100px player column does not fit, without scrolling the whole player strip.
At widths up to 768px, both portrait and landscape use compact player
names/spacing/line height and count labels with 48px rings. The public card tray
uses the user-adjusted 95% width and 14/12/16px top/side/bottom padding. Verify the
768/769px boundary, both orientations, horizontal scroll and unchanged card
and selling-slot styles. Selling slots and empty-hand states retain their
existing layout and breakpoints.
At 769–1279px, player names and spacing grow gradually. At all widths from
769px, counts use P/C when the individual player's content width is below
144px, otherwise full labels. At 1280px, verify six players with chat expanded
(P/C) and collapsed (full labels), then full labels at 1440px and wider.
Compare three and six players at 769px and six players at 900/1024/1279px;
check the 768/769 and 1279/1280 boundaries. Rings remain 48px, and the dock
keeps its 1024px stacked/side-by-side breakpoint.
At widths from 1280px, the public area grows with available height up to
520px; the dock follows the content and extra height remains as wood below.
Compare `buying-turn` at 1440x900/1400/2000 and `six-player-selling` at normal,
short and tall heights. Selling slots and card sizes remain unchanged;
content may still scroll vertically when it does not fit.
`opening-bid?mode=live&seat=0` lets you change the bid control from `$1,000` to
`$2,000` and submit, then verify that the server deducts two Bills ($2,000);
bots pause for inspection. Hand Bills, bid controls and labels use dollar
amounts; the action still sends `amount: 2`. `full-hand`
also supports live property submission. See
[For Sale current layout scope and dated verification](games/for-sale/RESPONSIVE_UI.md) for tested
sizes, menu/chat checks and the small-screen scroll fallback.

For Sale's `/dev/for-sale/manual-pass?mode=live&seat=0` replays a legal all-in
auction, leaving you as the penniless starter of the next round. Confirm that
Bid is disabled and Pass remains enabled, and that nothing advances until
you click Pass. Bots pause so you can inspect the normal `Passed` status and
property award; system chat must not disclose why you passed. `view` shows the
seeded state and `animate` replays the auction. Check desktop and mobile.
This scenario is covered by the existing For Sale anti-drift registration.

For Sale keyboard verification: in `opening-bid?mode=live&seat=0`, use `+`/`-`
to edit the amount and Enter from game content, +/- or Pass to submit Bid;
verify the authoritative balance and chat. In `manual-pass`, Enter while
focused on Pass must do nothing because Bid is disabled; Space on Pass and
`P` explicitly pass. In `full-hand?mode=live&seat=0`, arrows move hand focus
without selection, Space on a card selects, Esc clears only the unsubmitted
selection, and Enter submits exactly once. Select one card, focus another,
then confirm Enter submits the selected card, not the focused card.
Submitted hands remain disabled. More → 快捷键 opens the shipped guide on
desktop/mobile; verify Tab/Shift+Tab containment, Esc return focus and local
scrolling at 320×568, 390×844, 844×390 and 1440×900. Apply the same focus checks
to `game-over` rankings. For both `seat=0` and `seat=spectator`, close rankings,
blur the button, then press Enter to reopen directly. Focused View Rankings
must also work with Enter and Space. Test at 300×650, 844×390 and 1440×900;
Enter in chat or on More must retain its own behavior. Typing in chat or opening a menu/dialog must suspend
gameplay shortcuts. Run `node games/for-sale/frontend/keyboard.browser-check.mjs`
against the dev server (optionally set `FOR_SALE_DEV_URL`) for real socket
checks at 390×844, 844×390 and 1440×900, plus a 300px guide/spectator/rankings
check. See [the player/developer guide](games/for-sale/README.md#keyboard-controls-implemented).

1. Reuse an existing `npm run dev` server, or run it from the repository root.
   This supplies `/api/session` for all modes and development sessions for **live**.
2. Open `/dev`, select the affected game and scenario, then use the relevant mode:
   **view** for the final layout, **animate** or `window.__dev` for transitions, and **live**
   for real socket and bot behavior.
3. Check the relevant desktop and mobile sizes, browser console, dark mode when supported,
   and reduced motion for animation changes. If no relevant scenario exists, report that
   verification gap instead of claiming browser verification.

---

2026-10-09 focus follow-up: holding the pointer on card B while A was selected reproduced two outlines: A from `data-selected`, B from native focus before the click. Controlled cards now render explicit false selection and their outlines follow only true selection; theme focus styles cannot redraw a cancelled card. Escape keeps the original focused card and clears selection, with no outline on the card or directory. The browser check now asserts the pointer-down frame, completed switch, retained focus and unchanged reader/page scroll. Desktop Battle Line also exposed browser scroll anchoring during the Hub width animation; `.rp-root` disables anchoring and the check waits for the finite width transition before verifying restoration. All 58 formal cases were verified across the first 32 and remaining 26 cases, followed by four mockup/two guide cases. The harness now waits for lazy GameMenu markup before deciding whether to click its mobile Rules tab. All 1,690 tests in 117 files, zero-warning lint and production build passed; the existing bundle advisory and physical-device/production-session gaps remain.

2026-10-09 Catan copy follow-up: the 14 cards now lead with victory and turn flow, separate trade acceptance from confirmation, explain when trading resumes after a 7, and group current maps and timers under room settings. The Catan `mid-game` menu/game passed at four viewports, together with two No Thanks dark-theme regression cases (10 formal cases), four mockup cases and two format-guide cases. The mockup check selects Longest Road and Largest Army independently using their distinct titles. All 1,690 tests in 117 files, zero-warning frontend lint and the production build passed. This verification covers the rendered copy and existing reader interactions; no engine or Socket.IO behavior changed, and physical-device/production verification remains outstanding.

## Marrakech copy and keyboard checks (2026-10-11)

Run `node games/marrakech/frontend/copy-keyboard.browser-check.mjs` against the
existing dev server (default 5191; override with `MARRAKECH_DEV_URL`). It uses
`opening`, `ready-to-roll`, `payment-phase`, `mid-game-bankrupt` and `game-over`
at 300×650, 568×320 and 1440×900, as a participant and spectator. Check the five
rule chapters, notes/examples, settings' 2–4-player description, eight keyboard
rows and the local PDF in both GameMenu and the in-game reader.

The script separates focus from selection, confirms directions and complete
rugs, rolls/pays, cancels local previews, preserves selection after a panel
closes, and blocks modified Enter, animation and other-player actions. Captured
frontend payloads are accepted by the real engine using a deterministic roll.
Frozen previews do not verify actual multiplayer Socket delivery or physical
mobile keyboards.

Shared callout follow-up: the payment chapter uses `callouts` for two notes and
two examples, in note/example/note/example order. Its maintained check asserts
all four blocks in both readers and confirms the unimplemented variant notice
is absent from the player rules. `/dev-ui/rules/formats` now demonstrates 14
formats, including repeated/interleaved notes and examples; the existing format
and shared seven-game reader checks cover old-data compatibility.

## Existing scenarios (inventory reviewed 2026-09-24)

### Catan P3 review scenarios (2026-10-30)

Keyboard regression follow-up (2026-11-02): `keyboard.browser-check.mjs` now commits
injected snapshots with React `flushSync` before synthetic key presses. End-game
results restore focus to the real `.catan-end-turn` ranking entry; ordinary panel
fixtures still return to their test trigger. The complete matrix passes 404 checks.
These are fixture corrections, without changing gameplay shortcuts.

Development-card touch targets (2026-11-01): run `node games/catan/frontend/dev-cards.browser-check.mjs`
with `CATAN_DEV_URL` set to the dev origin. It reuses `asset-gallery` in View mode,
injects 1–5 owned card types through the preview channel, and checks 16 portrait/
landscape sizes for 44×44px targets, inline versus collapsed capacity, single-row
expansion, matching resource/development face dimensions, horizontal reachability,
keyboard toggling and no page overflow.
At 300×650/320×568, two types fit inline; at 390×844 three fit, at 430×932 four,
and at 600×900 five. Copies of one type share a button. Live/game rules are unchanged.

- `/dev/catan/knight-victory-stat?mode=live&seat=0`: play your third Knight.
  Its Largest Army award takes you from 8 to 10 VP and immediately ends the
  game. Open Ranking → Conflict; the Knight count should be 3. Refresh to reset.
- `/dev/catan/timer-long-name?mode=view&seat=0`: check the long player name
  and a fresh 15-minute timer at 300×650, 320×568 and 568×320. The timer follows
  the text on its own line inside the status box below the player card;
  the name, VP and role labels remain separate.
  Refresh for a fresh 15:00 preview.

The Knight fixture starts from real engine initialization and keeps the
development deck in sync with its two played Knights and one held Knight.
Scenario seed assertions are in `games/catan/frontend/devScenarios.test.js`.

2026-11-01: `node games/catan/frontend/timer-layout.browser-check.mjs`
(set `CATAN_DEV_URL` to the dev server) checks timer placement after status text,
status/header containment, long-name scrolling, player-list height capacity and
page overflow at 17 sizes, including 367/368/369px and 375/390px. All 17 pass
with the status-box timer. Scenario unit
tests derive IDs from the actual seat count and verify every seeded player ID.

`intel.browser-check.mjs` additionally checks 36 four-player discard combinations
with and without timers. The reserved height must match actual status heights;
resource icons and counts remain visible, and every player remains reachable.
When the readable minimum cannot fit, the list scrolls. Ordinary single-timer
desktop checks must fit without extra scrolling; portrait rows must contain
their tallest player and short landscape must allow reaching the last player.

### Catan P2 regression scenarios (2026-10-29)

All five support `?mode=live&seat=0` and `?mode=view&seat=0`. Refresh starts a
fresh room. For example: `/dev/catan/road-building-blocked?mode=live&seat=0`.

| Scenario | Manual check |
| --- | --- |
| `road-building-blocked` | Play the owned Road Building card. Eleven road pieces remain, but no legal positions; consume the card, show the reason, remain in main. |
| `road-building-last-space` | Play the card, preview/confirm the sole legal position. Place one free road, then return to main automatically. |
| `trade-confirm-insufficient` | Player 2 has already accepted. Press 1 and build a road to spend the last WOOD; open T, confirm the trade, observe insufficient resources, then cancel the preserved offer. |
| `turn-entry-victory` | Press 2, build on the central desert's lower-right vertex (index 2). Player 3's road is cut and Player 2 reaches 10 VP and immediately wins during your turn. The old route ID is retained. |
| `simultaneous-victory` | You have 9 VP and Player 2 has 8 VP. Build at the same vertex: the village and road transfer bring both to 10 VP. Both win; the header names both, both rows highlight, and the game stops immediately. |

Trade bots use `keep-stance`, so they do not overwrite the prepared acceptance.
These are controlled mid-game fixtures with real engine initialization, full
authoritative decks and per-player projection. The victory fixture gives Player
2 four cities for the initial eight points. Run
`node games/catan/frontend/transitions.browser-check.mjs` with `CATAN_DEV_URL`
pointing to the dev server to test the actual five live routes at 320×568 and
1440×900. Engine-level seed assertions live in `devScenarios.test.js`.

The `/dev` workbench and each game's `devScenarios.js` are the live inventory;
the table below is a navigation aid, not a browser-verification status table.

| Game | Scenarios |
|---|---|
| Battle Line | `fresh-tactics` · `endgame-winner` · `scout-two-cards-left` · `scout-nine-cards` · `scout-eight-cards` · `dense-battlefield` · `redeploy-long-status` |
| Catan | `mid-game` · `discard` · `waiting-discard` · `panel-workbench` · `resource-shortage` · `resource-last-card` · `resource-last-card-half-hidden` · `resource-last-card-hidden` · `resource-workbench-public` · `resource-workbench-half-hidden` · `resource-workbench-hidden` · `plenty-shortage-{public,half-hidden,hidden}` · `plenty-last-card-{public,half-hidden,hidden}` · `city-upgrade` · `end-game` · `asset-gallery` · `road-building-low-stock` · `roll-production` · `timer-long-name` · `knight-victory-stat` · `malaysia-map` · `pond-map` |
| No Thanks | `fresh` · `mid-runs` · `mid-runs-public` · `big-pot` · `game-over` · `replay-motion` · `decision-guard` · `no-chips` · `bridge-runs` · `tie-last-card` · `tied-game-over` · `layout-3` … `layout-7` · `layout-7-long` |
| High Society | 29 个：正常/逆向出价、长出价组合、失礼自动弃最低及 1/6/7 张结算、五人完整与混合/拥挤牌桌、两种空钱包、三绿及终局现金/最高单张破平手；[完整列表](games/high-society/README.md#开发场景)。`opening`、`faux-pas-one/many`、`five-player-tableau`、两种 `mixed` 及 `three-green` 支持 Live。 |
| For Sale | `opening-bid` · `full-hand` · `six-player-selling` · `4-player-buying` · `5-player-buying` · `6-player-buying` · `manual-pass` · `resolution-motion` · `buying-turn` · `selling-partial` · `game-over` |
| Marrakech | `opening` · `game-over` · `player-intel-2p-bankrupt` · `player-intel-3p-bankrupt` · `player-intel-4p-bankrupt` · `dice-roll-animation` · `game-over-winner-bankrupt` · `mid-game-bankrupt` · `payment-phase` |
| Treasure Hunt | `opening` |

## Terminal ranking access

Catan variants copy acceptance (2026-10-17): reuse
`/dev/catan/mid-game?mode=view&seat=0`, open More → 房间设置, and expand
all eight variant descriptions at 300×650, 568×320 and 1440×900. Check
rendered bold text, four map items, three bank modes and five timing items;
the bank note must follow its list. Also create a local Catan lobby and check
the bank select labels are 公开 / 半公开 / 隐藏, with map / friendly robber /
bank / timing help wrapping within the viewport. Both surfaces passed at all
three sizes with no page errors. These are copy/layout checks, not new live
gameplay or physical-device acceptance.

Content regressions: `node platform/web/src/components/game/rankings-content.browser-check.mjs`
uses the existing Treasure Hunt / No Thanks `game-over` scenarios with real
engine replay/projections at 300×650, 390×844, 568×320 and 1440×900.
Treasure Hunt uses legal 15-character wide names and checks that distance
cells remain visible and the name scrolls with keyboard focus. No Thanks
uses a complete legal card/chip allocation scoring −12 / 6 / 6 and checks
that the two losing players both show second place. These are local display
checks, not live multiplayer completion tests. `RANKINGS_DEV_URL` and
`RANKINGS_OUTPUT` are optional, as for the access checks below.

Run `node platform/web/src/components/game/rankings.browser-check.mjs` against
the development server; optionally set `RANKINGS_DEV_URL` and `RANKINGS_OUTPUT`.
It checks `game-over?mode=view&seat=0` and `seat=spectator` in Treasure Hunt,
Marrakech, No Thanks and For Sale, plus Catan's `end-game`, at 300×650,
844×390 and 1440×900 (30 combinations).
Checks include automatic focus, inert background, Tab/Shift+Tab wrapping,
IME Escape, close/return focus, background Enter, focused Enter/Space,
navigation/chat/help boundaries, zero game actions, and the completed guide row.
For Catan, also close statistics, click the actual map, assert focus is on
the game canvas, and press Enter to reopen; blurring to body alone misses the
canvas's `tabindex=-1` shortcut boundary.
All five dismiss on a backdrop click; clicking content padding or dragging
across the content/backdrop boundary does not dismiss. Themes, Catan's draggable
tabbed statistics and result data stay game-owned.
Battle Line has an outcome banner and is outside this modal check. These view
checks verify local interface behavior, not real multiplayer game completion.

2026-10-17: all 30 cases passed, including Catan's three statistics tabs and
desktop dragging. Shared gesture/shortcut regressions and the full suite
(2,279 tests / 140 files), zero-warning web lint and production build passed;
the existing chunk advisory remains. Phone/landscape screenshots were inspected.
Independent review found no runtime regression and reran 23 shared tests.
Physical devices and Safari were not checked.

Catan tab-size follow-up (2026-10-17): run
`CATAN_ENDGAME_ONLY=1 node games/catan/frontend/modal.browser-check.mjs`
(PowerShell: set `$env:CATAN_ENDGAME_ONLY='1'` first). The existing `end-game`
scenario covers 280×480, 320×568, 390×844, 430×900, 480×900, 568×320,
700×900, 768×1024, 1024×900 and 1280×720. All three tabs must retain the
same panel dimensions and position; tables and names keep local scrolling.
At 1280×720, verify name scrollbars are transparent idle, themed on hover,
keyboard focus and scroll, then hide after inactivity without changing row
height. The regression first failed on the old conflict-tab height at
320×568; the repaired implementation passes all ten viewports. Actual touch
events at 320px verify name swiping does not drag the modal. These checks do
not replace physical-device or Safari verification.
