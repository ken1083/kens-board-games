# Platform and shared UI dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Three-language review scripts

Run `node platform/web/i18n-review/game-menu-heading.browser-check.mjs` against
the 5194 review server for the For Sale and Treasure Hunt menu title checks.
The script verifies all three languages at 320px, 390px, and 1440px and
generates `.browser-check/game-menu-heading/index.html` from the saved baseline.

For the approved review-copy follow-ups (2026-11-19), use the same server below
and run `node platform/web/i18n-review/typography/browser-review-applied.mjs`.
The current gallery is `/@fs/D:/OnlineGames/.browser-check/typography-review-applied/index.html`.
It captures five cases in three languages, checks 300px count summaries, tests
Tab / Shift+Tab focus wrapping, and indexes exact production JSON source lines.

For the applied typography and menu hints, start the regular backend on
port 3192, then run `node platform/web/i18n-review/typography/start.mjs`.
It serves an isolated frontend on port 5194. Run
`node platform/web/i18n-review/typography/browser-applied.mjs` for production
screens at 390px and 1440px in three languages, plus 300px / 320px checks.
The gallery is `/@fs/D:/OnlineGames/.browser-check/typography-applied/index.html`.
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

For the 2026-11-09 Room copy review, use Node 22.22.0. Run
`node platform/web/i18n-review/room-draft/start.mjs` to start isolated port5190.
Open `/for-sale/DRAF?locale=zh-CN&roomScene=host-open`; the review toolbar selects
game/state. This server uses local identity/Socket fixtures and never proxies
real game actions to the backend. It renders the production Room, Dialog and
locale JSON directly.
Run `node platform/web/i18n-review/room-draft/browser-check.mjs`, then
`node platform/web/i18n-review/room-draft/gallery.mjs` for 56 scenes / 168 actual
three-language screenshots and 150 copy records with production file lines.
Gallery: `/@fs/D:/OnlineGames/.browser-check/room-draft/index.html`.
Coverage and verification are recorded in `docs/i18n/reviews/010-room-draft.md`.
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
`docs/i18n/reviews/009-foundation-fixes.md`.

i18next foundation (2026-11-05): same P04 27-scene/81-shot check now verifies
the semantic JSON catalogs; source index94entries uses JSON AST field positions.
Existing copy, inputs, notifications and theme behavior are preserved. Local
supplement `.browser-check/i18next-migration/probe.mjs` verifies cross-tab locale
sync, saved preference after reload, input retention, removal of the retired
review page and the
updated language-flow explainer. Source snapshot parity and the unchanged
reserved p01.test.js exercise are recorded in docs/i18n/reviews/007-i18next-foundation.md.
On the current full-C machine, set TEMP/TMP to the repository's .tmp directory
before running Node22 commands; no user-file deletion is needed.
After review-tool cleanup, all 2,860 tests / 179 files pass with
`npm test -- --maxWorkers=2`; default concurrency timed out in spectator-board
tests on this machine. Source timeouts are unchanged. Web lint, build and the
81-shot browser matrix pass; the 534.28 kB entry retains Vite's size advisory.

P04 applied copy (2026-11-04): ordinary Vite frontend 5180 with backend 3180;
Node 22.22.0. `node platform/web/i18n-review/start-review.mjs` optionally
starts the same application on 5183; the old draft transform is removed.
User-approved catalog and status: `docs/i18n/reviews/004-lobby-menu-draft.md`.
Run `node platform/web/i18n-review/platform-copy.browser-check.mjs` from the repository root
root for 81 screenshots and assertions. Gallery on 5180:
`/@fs/D:/OnlineGames/.browser-check/p04-applied/index.html`.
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
from the repository root with its dev frontend/backend running. COPY_DEV_URL
overrides frontend 5180. Outputs 63 actual screenshots and a comparison gallery
under `.browser-check/platform-states/`. Twenty-one states include empty/partial/
valid forms, pending/timeout/rejected requests, availability, actual room/copy
failure/disconnect/recovery, game loading, session bootstrap failure, capacity
and inactive-tab notices. Local browser Socket ack/event and network mocks
trigger actual components; DOM text is never replaced with proposed translations.
Gallery: `/@fs/D:/OnlineGames/.browser-check/platform-states/index.html`.
The earlier dated gallery remains historical evidence. Current assertions use
semantic keys; no dependency on the P01 learning adapter remains. Copy-failure
checks switch the same notification across all three locales and preserve its
node/lifetime. finally leaves only this run's room through its own session/UI;
cleanup failure preserves session state in the ignored output for recovery.
The gallery includes current JSON source file/line references. Use ?locale=en
or ?locale=zh-TW for current development links; ?p01locale is a legacy alias.
The game feedback regression above verifies the localized failure screen for a
rejected board module. Earlier translation gaps and main-only states are listed
in `docs/i18n/reviews/003-platform-followup.md`.
User review precedes permission to start an Astra low/medium omission audit.

## Settings and Room previews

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
modal keyboard/focus, responsive containment and fixed-theme games. It checks that
Tab closes the open language picker before the next Tab moves focus in the dialog. No new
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

## Shared toast preview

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

## Shared room panel checks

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

## Shared room-panel mockup (candidate design, 2026-10-09)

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

## Shared player palette (2026-10-11)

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

## Shared GameHub interaction checks

2026-10-05: use existing `for-sale/opening-bid`, `no-thanks/fresh`, `catan/mid-game`, `battle_line/dense-battlefield`, `marrakech/opening`, `treasure_hunt/opening` and `high-society/opening` at 300×650, 568×320 and 1440×900 (`mode=view&seat=0`). Verify one mobile entry, repeat-button / X / Escape dismissal, modal background isolation, reachable composer/send/close, draft retention after reopen and desktop collapse. Some games start with the desktop Hub collapsed: expand it before typing. Catan also needs 1280×1600 portrait →1440×900 landscape: full backdrop, sheet below its 80px nav, draft retained after the drawer becomes a rail. No Thanks needs light/dark and 390×844 ⇄1440×900 checks because its board shells differ.

This round passed 22 scenario/viewport cases plus No Thanks breakpoint/theme checks. In a separate local three-player For Sale room, real Socket.IO chat confirmed 10 messages remain unread while reading rules; opening latest clears them; a new message while reading old chat leaves the scroll offset at 0 and shows the jump button. Close/reopen retains that offset and the draft. Use human messages for unread checks: system notifications intentionally do not count. A frozen view does not prove message delivery or prevent real game actions. Physical soft keyboards, browser toolbar and safe-area behavior still require device acceptance; short viewport checks cover control geometry only.

Chat delivery/length acceptance (2026-10-05) reuses `for-sale/opening-bid?mode=live&seat=0`: verify the draft stays while sending and clears only on success; 100 simple emoji arrive intact; pasting 101 Chinese characters keeps the entire draft, reports one excess character and disables send. Send 11 short messages inside 10 seconds to check the rate-limit error and retry action. This passed at 390×844, including failure retention after closing/reopening and 390×844 →1440×900; retrying after the window expired delivered the retained message. Frozen `mode=view` explains that Live is required and provides a deterministic failure for rules-tab/reopen checks. At 300×650 and 568×320, check overflow text and a 90-character multiline failed draft: composer/send/feedback stay within the panel, and editing back to one line clears the error without an empty/single-line scrollbar. Real integration tests also cover replacement-socket retry without duplicate delivery, stale-session rejection and server overlength rejection; hook/component regressions cover disconnect/no buffering and acknowledgement timeout. These checks do not simulate a physical keyboard or guarantee chat retention across server restart.

Long-message wrapping acceptance (2026-10-05): in the same live For Sale scenario send 100 consecutive `a` characters, a 100-character unspaced URL and a message with an explicit newline followed by a long English token. Verify the entire text remains in each bubble, the newline is preserved and the log/body `scrollWidth` does not exceed `clientWidth`. Passed at 300×650, 390×844 and 1440×900. The original unspaced ASCII case overflowed the 358px log to 741px; after allowing long-token breaks, both widths are 358px. Chinese/emoji-only checks did not cover this case.

Shared desktop rail: `node platform/web/src/components/game/hub-viewport.browser-check.mjs`
checks all seven games, three desktop sizes and both rail states during document
scrolling, plus hidden mobile rails. See [shared page scrolling](../game-page-scroll.md).

## Shared chat layout checks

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

## Shared rules checks

### Catan rules design prototype

`/dev-ui/rules` is a development-only interactive mockup, also linked from `/dev`. It uses the real Catan rules and shared renderer. Compare GameMenu / GamePage context, continuous / single-chapter reading, top / side directory, desktop / phone preview, light / dark, 15 / 17 / 19px text, comfortable / compact density and plain / bold / highlighted emphasis. Search includes authored text in headings, body, nested lists, notes and examples; an empty result can return to all chapters. The mockup has no game actions or room creation. Search and typography controls are prototype features, not changes to the production rule panel.

Run `node platform/web/src/pages/rulesMockup.browser-check.mjs` with `GAMEHUB_DEV_URL` pointing to the frontend dev server. Four cases at 300×650, 390×844, 568×320 and 1440×1000 passed: searching/clearing/no results, layout/directory switching, previous/next chapter, font/density/emphasis, preview theme independent of the app theme, phone width, reset and keyboard directory navigation. Screenshots go to the OS temp `rules-mockup` folder; do not commit them. This is UI prototype acceptance, not Catan gameplay or physical-device acceptance.

Prototype verification: 1,685 tests across 117 files passed, zero-warning frontend lint and production build passed; the built assets contain no mockup page code or scoped mockup CSS. Phone and desktop screenshots were inspected. The existing shared-bundle size advisory remains.

### Shared reader acceptance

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

2026-10-09 focus follow-up: holding the pointer on card B while A was selected reproduced two outlines: A from `data-selected`, B from native focus before the click. Controlled cards now render explicit false selection and their outlines follow only true selection; theme focus styles cannot redraw a cancelled card. Escape keeps the original focused card and clears selection, with no outline on the card or directory. The browser check now asserts the pointer-down frame, completed switch, retained focus and unchanged reader/page scroll. Desktop Battle Line also exposed browser scroll anchoring during the Hub width animation; `.rp-root` disables anchoring and the check waits for the finite width transition before verifying restoration. All 58 formal cases were verified across the first 32 and remaining 26 cases, followed by four mockup/two guide cases. The harness now waits for lazy GameMenu markup before deciding whether to click its mobile Rules tab. All 1,690 tests in 117 files, zero-warning lint and production build passed; the existing bundle advisory and physical-device/production-session gaps remain.

2026-10-09 cancellation and Catan artwork: 58 formal-reader cases passed repeated card/directory selection, Escape cancellation, IME Escape, tab round trips after cancellation, and mobile Hub's first-Escape-clear / second-Escape-close behavior. Catan resources, board pieces, robber and knight now reuse the game's components. Resource/knight markers and SVG bounds passed at 15px body text (16.5px inline glyph height), with no clipping. The Catan phone construction-cost screenshot was inspected; a separate 390px/1440px menu check confirmed Escape preserves document scroll (phone 3,202.67px before/after). The four mockup and two format-guide cases also passed. All 1,690 tests in 117 files, zero-warning frontend lint and production build passed. The shared artwork also updates these tokens in chat/stats; the main production chunk is about 529KB versus 514KB previously, retaining the existing size advisory. Text corrections remain suggestions recorded as RULE-02; physical-device and production-session acceptance were not performed.

### Final rules-panel review — 2026-10-10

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

### Structured note lists — prepared checks, 2026-10-10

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
Node heap cap and TEMP/TMP in the ignored `.browser-check` directory
on D:. No timeout/config change or user-file cleanup was used. The additional
Astra review remains unavailable due to usage limits; do not extend its earlier
verdict to this follow-up. Physical-device/production checks remain separate.

## Terminal ranking access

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
These view checks verify local interface behavior. Battle Line is covered by
its own endgame browser checks and also exercises real game completion in Live.

2026-10-17: all 30 cases passed, including Catan's three statistics tabs and
desktop dragging. Shared gesture/shortcut regressions and the full suite
(2,279 tests / 140 files), zero-warning web lint and production build passed;
the existing chunk advisory remains. Phone/landscape screenshots were inspected.
Independent review found no runtime regression and reran 23 shared tests.
Physical devices and Safari were not checked.
