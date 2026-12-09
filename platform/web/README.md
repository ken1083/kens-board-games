# Web client

[Project quick start](../../README.md) · [Documentation index](../../docs/README.md) · [Game development](../../docs/game-development.md) · [UI/UX](../../docs/ui-ux.md)

Vite / React / Tailwind client for the shared lobby, rooms and game UIs. Install dependencies and run commands from the repository root; game modules outside this workspace reuse the same React runtime.

## Entry points

| Path | Responsibility |
| --- | --- |
| `src/main.jsx` | Fetch `/api/session`, initialize identity and mount the app |
| `src/pages` | Lobby, room, game and dev routes |
| `src/components/GameMount.jsx` | Shared lazy game mounting |
| `src/components/game` | GameLayout, GameTopNav, GameHub, game feedback and themes |
| `src/core/services/socket.js` | Shared connection, preview mode and reconnect context |
| `src/hooks/useGameState.js` | State/error/chat subscriptions and room recovery |
| `src/lib/dev` | Scenario discovery, replay, state injection and live bots |
| `src/i18n` | i18next resources/runtime and the shared React copy hook |
| `i18n-review` | Development-only guard tests that keep approved Lobby/Menu and Room copy in sync with the locale dictionaries |

UI copy uses `src/i18n/locales/<locale>/<namespace>.json` and semantic keys.
Read [localization](../../docs/i18n/README.md) for ownership, approved-copy review,
parameters/plurals and game-rule exceptions.

Use [Dev Scenarios](../../docs/dev-scenarios.md) to verify game changes with the real components. A static scenario does not exercise live network actions.

## Production loading boundaries

`npm run build` emits the browser application into `dist`. The server serves
those files; having an asset in `dist` does not make the browser download it.

| When | Browser content |
| --- | --- |
| First visit | HTML, entry JS, global CSS, favicon; React/Router/Socket.IO client, identity/session bootstrap, theme/dialog/room contexts, Lobby route code, all three locales' JSON catalogs, all registered game metadata, rules text and variants, and shared rule glyphs (including reused Catan artwork) |
| Browser idle after first render | GameMenu, Room and Game route chunks (preloaded; skipped under Save-Data). Opening one of those URLs directly fetches its chunk right after the entry JS |
| Enter a game in progress | That game's lazy board chunk and its static shared dependencies: navigation, chat/rules/settings/help, ranking components/hooks, shared/game CSS as needed; opening each panel is not a separate lazy import |
| Render an image | Referenced external game images; small inlined SVG artwork is already part of its owning JS/CSS |
| Open a rulebook | The selected standalone PDF; only its URL is initially bundled |
| Never in the production browser build | DevPanel, scenario registry/replay/bots, game `devScenarios.js`, dev workbench/gallery/mockup routes and their components, server platform modules, and complete game engine modules |

`Lobby.jsx` gates the **dynamic import** of DevPanel with `import.meta.env.DEV`,
matching the existing dev-route pattern in `App.jsx`. A render-time `return null`
alone does not prevent eager scenario imports from entering the build.
Production pages after the lobby use `lazyPage()` in `App.jsx`: a `React.lazy`
route that also preloads while the browser is idle. `React.lazy` suspends on first
render even when the module is cached, so a preloaded page renders the loaded
component directly instead; the choice is fixed per mount so a page opened before
its preload finishes is not remounted. Add new production pages the same way.
Brand: `public/favicon.svg` is the static KBG logo (dark colours under the browser's `prefers-color-scheme: dark`); `src/components/KbgLogo.jsx` is the same static logo inline, following the site's `html.dark`, used in the lobby header. `public/apple-touch-icon.png` (180px, white background) is that logo rendered for iOS home screens and browsers without SVG favicons. Keep their geometry in step with the loading logo.

Loading screen: `index.html` ships a static `.boot` screen inside `#root`, so the
entry JS and `/api/session` waits are not blank; React replaces it on first render. The
lazy pages' Suspense fallback and `GameLoading` (game board chunks, and the Battle Line,
High Society, Marrakech and Treasure Hunt boards while they wait for server state) render the same
logo through `src/components/LoadingLogo.jsx`, so a direct link stays on one loading
screen. Each screen holds `public/loading-logo.svg` (light: navy with a coral `>`) and
`public/loading-logo-dark.svg` (light grey with a bright coral `>`); the inline `.boot`
styles show the one matching `html.dark`. The static screen is always light because
the theme class is set by JavaScript after it.
The SVG animates by itself (pupils orbit four times, then look around, turning to the
front before each blink), stops under `prefers-reduced-motion`, and the boot screen is
Only the static screen fades in after 0.3s. Edit both SVG files together; their
animation is identical.
A line of text fades in under the logo once a wait reaches 3s: `common:gameFeedback.loadingPage`
("Loading…") for the boot and page screens, `gameFeedback.loading` ("Loading game…")
for `GameLoading`. It also labels the progressbar. The static screen cannot know the
language, so `main.jsx` adds its text (browser/saved locale) as soon as the entry JS
runs, timed from page start; a React screen that replaces the boot screen keeps that
timer instead of restarting it. On fast loads the text never appears. A higher-contrast band sweeps across the text every 2.3s (`background-clip: text`; plain grey where unsupported), and stops under `prefers-reduced-motion`.

All seven game boards keep their registered dynamic imports. Shared chunks and
CSS can serve multiple games, so this is not a one-game/one-file guarantee.

Catan's browser UI intentionally reuses `backend/longestRoad.js` to display road
lengths. This small calculation remains in the lazy Catan chunk; it does not
grant authority to change server state. Shared rules/constants and the existing
socket preview wrapper/event constants also remain where production imports
need them. Excluding the development workbench does not mean removing every
development-related identifier from shared runtime modules.

2026-11-03 local production build: entry JS **453.47 kB / gzip 146.11 kB**,
down from **614.34 kB / gzip 195.10 kB** (26% less JS). Initial CSS is
114.23 kB / gzip 18.59 kB; standalone rulebook PDFs total 7.23 MB. Gzip numbers
are build estimates, not a measurement of Render response compression. The
500 kB advisory is absent. These measurements do not assert a deployed release.
`production-build.test.mjs` checks the real production module graph without
writing `dist` or changing the test runner's environment.

### Shared toast feedback

Screen-reader announcements use one permanently mounted, text-only polite log.
Only additions are announced; renewing an identical message, dismissal and
expiry do not announce the remaining stack again. Visible cards retain their
close controls without separate assertive live regions. Actual speech timing
depends on the assistive technology; verify with VoiceOver/NVDA on devices.

`PersistentNotice` portals ongoing connection status into the same fixed viewport,
before the transient toast section. Status owners still control their lifecycle.
CSS flex flow separates wrapped statuses and toasts by 8px; the viewport is bounded
by `100dvh` and safe-area margins and scrolls as a whole on very short screens.
Empty viewports are hidden. Persistent status does not consume a toast slot.
The offline-player reminder is static and dismissible; closing it preserves the
actual member status in RoomPanel. A stable, sorted offline player-ID set keeps
ordinary room updates from reopening it; a changed roster starts a new reminder.

`DialogProvider` exposes `showToast(message, type)` and renders up to three accessible global notices. Each expires five seconds after its latest occurrence; exact duplicate messages merge in place and refresh their deadline, while distinct messages stay separate even when they share a type. At capacity, the newest notice replaces the oldest regardless of type. `GameErrorBanner` and Catan's short resource notices use this shared stack. Form validation, game-panel errors, board-anchored prompts and persistent connection state stay with their owning UI. `/dev-ui/shared/toasts` is the development-only preview for overflow, duplicate renewal, independent timers and compact-width close targets.

## Development environment

`npm run dev` starts both workspaces. Vite defaults to port 5173 and proxies **both** `/api` and `/socket.io` to port 3000. A fresh page needs the backend session endpoint even in view/animate mode.

PostCSS resolves the Tailwind config relative to its own file, and Tailwind scans content relative to that config. This keeps custom colors and generated utilities consistent when Vite is launched from the repository root with an alternate config or from the web workspace.

The current [vite.config.js](vite.config.js) uses a literal proxy target; it does **not** read `VITE_API_PORT`. Server scripts do not automatically load a worktree's `.env.local`. Do not copy the former CLAUDE instructions assuming port isolation already exists. If running separate worktrees concurrently, inspect/configure both proxies and the server port explicitly, or stop the unused server with its owner's agreement.

Aliases are defined in Vite config; root `vitest.config.js` supplies test aliases. Preserve shared React resolution when adding dependencies. Do not add per-game package installations.

## Shared game navigation

`GameTopNav.actionsBeforeHub` supplies the board-first mobile slot; `desktopActions` supplies the desktop slot. More's Members, Settings and optional keyboard guide open tabs in one shared `RoomPanel`, avoiding duplicate IDs. Games supply read-only settings through `roomSettings` and keyboard-guide content through `keyBindings`; `GameLayout` forwards both slots.

Every game uses shared More on desktop and mobile, independently of `boardFirst`. Room codes appear in More and `RoomPanel`, with copying and feedback; host restart/terminate and lobby actions retain their permissions and confirmations. `GameMount` supplies the session mode from initial state, room settings, then the registered default. The Settings tab shows it only for games declaring multiple `gameModes`, using `gamePlay.modeDescriptions` for expandable explanations; games do not pass a mode label. More aligns to its actual trigger; browsers without CSS anchor support use the trigger coordinates when opened.

More always includes `成员 · N` before optional keyboard help. `GameMount` reuses `RoomContext.activeRooms` matched by game type and room code, falling back to initial room data (preview scenarios always use their virtual roster). `selectRoomMembers` whitelists ID, name, public player color, participant/spectator role, host and online status; engine participant identity determines the group, while the room roster determines the total, including retained offline members. The Members tab in `RoomPanel` uses a native modal dialog, filled color rings, a fixed header and scrolling list. Escape/backdrop/X close it and restore focus to the visible More trigger; host controls follow the current room host. Existing server projections and mid-game joining restrictions remain in force.

The room-panel title area is draggable with the shared `hooks/useDraggable.js`, which Catan's HUD modals also import directly. It clamps the panel to its overlay with an 8px margin, resets on window resize and ends on pointer cancellation/capture loss. Close/list interactions are separate from the handle. Offline avatars retain their player color at 55% opacity.

`GameHub.desktopMediaQuery` must match the CSS condition for a permanently visible Hub. Catan overrides it for desktop landscape; other games retain the default. For example, a desktop-width portrait layout still needs its Hub drawer, so width alone must not close it. Shared design requirements belong to [UI/UX](../../docs/ui-ux.md), not this API reference.

`GameHub` owns the page-local chat draft, selected tab, non-system read count and separate chat/rules scroll refs. Keep it mounted at one React position when changing shells (including No Thanks). `ChatPanel` accepts optional controlled `draft` / `onDraftChange`, `scrollStateRef`, `readCount` / `onRead` and `isVisible`; it also works independently with local state. `RulesPanel.scrollStateRef` stores its scroll offset. `useGameState` receives messages without forcing scrolling; the visible ChatPanel decides whether to follow latest or preserve old-message reading. Returning to a foreground tab marks latest visible chat read; resize follows latest only when the reader was following it.

The composer auto height includes its borders: `scrollHeight` includes content/padding but excludes borders, while CSS uses border-box. Empty/single-line input must fit without a scrollbar; content scrolls once it exceeds available input height, capped at 100px. In short viewports the composer can shrink its input row while keeping the send control and feedback visible. A width observer recalculates after sidebar expansion or rotation, even when the draft is unchanged. Verify empty →single line →multiple lines →clear in the existing For Sale scenario, including mobile width and sidebar width changes.

### Chat layout and identity

Chat and More → Members resolve avatar colors through `shared/player-colors.js`. Catan's semantic color names map to the exact piece/HUD fill palette owned by `games/catan/shared/constants.js` (for example, `red` → `oklch(0.55 0.20 25)`, not CSS pure red). Other games retain their public player color; engines without one use the shared seat palette. Both surfaces use `#64748b` for spectators and retain their 20% tinted interiors.

All seven game boards pass their existing `currentPlayerId` through `GameLayout` / `GameHub` to `ChatPanel`. Player messages carry server-derived `senderId`, `senderSeat` (zero-based, `null` for spectators) and `senderColor`; colors reuse the game's public player color, falling back to the shared seat palette or neutral spectator color. No client-supplied identity, color, seat or system flag is relayed. Own messages appear right, other players left, with initial avatars and color rings. Same-sender messages group only when adjacent and at most five minutes apart; system/private messages break the group. Duplicate names do not determine direction or grouping. Legacy messages without identity remain ungrouped on the left.

System records use individual B cards with an even thin border and no shadow, without automatic folding; private cards retain the lock and “仅你可见”. `sendSystemChat` always marks broadcasts `isSystem: true`, including existing rejoin notices. Restart adds `systemType: 'restart'` and broadcasts the separator before the new game's state, retaining earlier room chat within the history limit.

Platform restart and player-return entries include a message code and any named data alongside the Chinese fallback text. The client renders the same entry in the viewer's selected language. The legacy `PLAYER_REJOINED` handler supplies the return entry. The website's normal `REJOIN_ROOM` flow restores the room and its history.

Chat group metadata labels spectators explicitly as `Alex · 观战` / `你 · 观战` when the trusted `senderSeat` is `null`; the neutral color is `#64748b`. Missing legacy seat data does not imply spectator identity. A seat/role change breaks grouping so a previous `P2` label cannot describe a later spectator message.

Avatar rings keep the player color; interiors use the member-list treatment: 20% player color mixed with the light/dark base using native CSS `color-mix`. Initials keep contrasting theme text rather than sitting on plain white.

Date/time dividers appear on the first timestamped message, a change of local calendar day, or an adjacent-message gap of at least 15 minutes. Every message participates, including system/private records. Exactly 15 minutes divides; 14:59.999 does not. A 23:59 →00:00 pair divides even one minute apart. Dates use DD/MM/YYYY (for example, 08/10/2026); times use 24-hour HH:mm in the reader's local timezone.

Chat offers **全部** (default), **聊天** (participant/spectator speech) and **系统记录** (public/private system records). Restart separators remain in every filter; filtered views derive date separators from the visible timeline. Filtering affects rendering only: original IDs, server order, the 500-entry limit and recipient permissions remain unchanged. Original hidden speech still interrupts system batches and original hidden system records still interrupt human avatar grouping. For example, two records, a filtered-out player message and two more records form two separate system batches.

**收起连续记录** enables optional folding of at least two adjacent public system records. A private result, restart, speech, local-day change or 15-minute gap ends a batch. Native `details`/`summary` shows the record count and time range; expanding renders each original B card without summarizing its content. Default rendering stays unfiltered and unfolded. The Hub retains filter/folding preferences, expanded group IDs and separate filter reading positions across dismissal, rules and responsive remounts on the same game page. A hidden saved message inside a closed batch restores to its summary; an expired history anchor still falls back to the oldest available entry.

System-only viewing never marks human chat read, including scroll, resize and foreground-tab events. Its unread action says **N 条新聊天 · 查看**, switches to the chat filter and follows the newest speech; successful sends return to all/latest after acknowledgement using the current view, even if the filter changed while sending. Short viewports (`max-height: 500px`) combine controls into one row: folding uses a labelled 44px icon, and the unread action uses a separate compact count. Message bodies keep scroll space; board-first mobile sheets have an 8px visual-viewport top gap. Short board-first sheets use available height minus 8px at both top and bottom; full sheets retain an 80px bottom margin. Physical-keyboard acceptance remains separate.

### Chat delivery and length

`GameHub` retains send status and the retry request ID beside its draft, including while closed, reading rules, or changing layout. `onSendChat(text, requestId)` returns a promise of `{ success, error? }`; `useGameState.sendChat` implements it with the existing 8-second Socket.IO acknowledgement timeout. The composer is read-only and cannot submit twice while waiting. Only confirmed success clears the draft; failures remain beside the composer with a labelled retry action. Editing a failed draft starts a new send. Disconnected chat is never queued for reconnect; frozen dev previews explain that Live mode is required.

`CHAT_MAX_CHARACTERS` in `shared/constants.js` is 100 Unicode code points, counting spaces, newlines and each simple emoji once. The counter appears from 80 characters. The textarea has a separate 1,000 UTF-16 code unit limit for typing and pasting. Drafts above 100 code points can still be edited up to that limit, and Send is disabled until they fit. For example, 100 copies of `😀` are sendable, 101 Chinese characters show a one-character overflow, and a paste of 10,000 Chinese characters leaves 1,000 in the draft. The server independently rejects empty, malformed and overlong messages.

Message rows use `overflow-wrap: anywhere`, retaining explicit newlines while breaking unspaced English, identifiers and long URLs at the available width. System/private message bodies can shrink within their flex row. For example, 100 consecutive `a` characters must wrap inside the bubble and must not add horizontal scrolling to the chat log. Verify continuous ASCII and long URLs as well as naturally wrapping Chinese/emoji; the length limit alone does not bound rendered width.

`CHAT_MESSAGE` accepts `{ text, requestId }` and acknowledges `{ success: true }` or `{ success: false, error }`, including rate limiting, stale sessions and missing rooms. Legacy string sends remain accepted under the same length limit. The server remembers only the last confirmed ID/text per current player in each live room: a retry of that ID/content confirms success without broadcasting twice or consuming another chat allowance, including after socket replacement. Receipts are transient and released with the room; they are separate from chat history. Player `NEW_CHAT_MESSAGE` carries `{ id, historyId, seq, roomId, gameId, sender, senderId, senderSeat, senderColor, text, time }`; system messages instead carry `isSystem` and optional `isPrivate` / `systemType`. Filtering/folding reuses these existing fields without changing socket payloads.

### Recent room chat recovery

`CHAT_HISTORY_LIMIT` is 500. `ChatHistory.js` keeps one bounded FIFO of all room messages in server memory, outside the room object and engine state, using a `WeakMap` keyed by the room instance. Public chat, engine records, state hints, private results and existing lifecycle notices share this limit. A multiline text is one entry; three engine strings are three entries. Restart keeps the same history and increasing sequence. A new room or server history gets a new `historyId`, so reused room codes and sequence resets cannot merge unrelated histories.

`sendChatMessage` records before emitting; private entries retain the original recipient player IDs and only those recipients receive/recover them. `captureStateChat` records new `gameState.message` hints on state broadcasts. Live clients no longer synthesize state hints from received snapshots; frozen previews retain that local behavior. History is never included in raw room/game projections or filesystem snapshots, and enabling room snapshots does not enable chat persistence. Render sleep/restart/redeploy recovery is not guaranteed.

After a successful authenticated `REJOIN_ROOM`, the server emits `CHAT_HISTORY` with `{ roomId, gameId, historyId, firstSeq, latestSeq, messages }`, filtering private records before transmission. The hook subscribes before requesting rejoin, merges live/history races by ID, sorts by `seq` rather than timestamp, and trims to 500. Initial recovered entries are quiet; later recovered human messages can become unread. Read cursors include the history identity, so eviction and sequence resets do not suppress new unread messages. Reading old messages restores a message-ID anchor and offset; if that anchor has expired, the view starts at the oldest retained entry with a notice. Superseded tabs keep the existing inactive-tab rejoin gate; recovery occurs after the tab legitimately rejoins, without automatic takeover.

Every nav/FAB Hub invoker has `data-game-hub-trigger` and toggles the open state. Its game shell retains `data-chrome` even in the default theme, so the Hub can isolate the background and synchronize expanded/unread attributes. The mobile modal closes through X, Escape or the backdrop. As requested on 2026-10-08, it does not duplicate, track or reposition the chat invoker; closing restores focus to the actual opener with `preventScroll: true`. The modal itself tracks `visualViewport` height/offset for keyboard adaptation. Board-first sheets, including Catan desktop portrait, use the user's `top-2` (8px) gap and retain 75dvh height subject to the visible-height cap. Other full sheets start at the viewport top. The backdrop covers the whole viewport.

While the mobile modal is present, shared CSS disables user scrolling on the document/body and contains scroll chaining inside chat/rules. For example, scrolling beyond the last chat entry must not move the game navigation. Removing the modal restores the existing page overflow rules and document scroll position; desktop rails retain normal whole-page scrolling.

## Verification

### Shared rules reader

GameMenu and RulesPanel share `RulesContent`. Their `RulesText` renderer is also reused by variant descriptions and `KeyBindingsList` description text for inline glyph tokens and selective `**strong**` text. Shortcut action labels and keycaps keep their existing format. The registered game rules additionally accept optional `note` / `examples` and explicit `ordered` lists; see [rule data contract](../../docs/game-development.md#规则阅读数据). Chat parsing is unchanged. The collapsed sticky chapter directory focuses the chosen heading's section; in-game jumps scroll only `.rp-root`, desktop menu jumps scroll `.gm-rules-scroll`, and phone menus use document scrolling. Hub scroll refs continue to retain reading position. Scoped theme variables cover neutral light/dark and the petrol theme without depending on old utility classes.

The menu and in-game reader use continuous chapters, a collapsed top directory, 15px body text, comfortable spacing and selective bold emphasis. The directory is the only chapter jump control; the duplicate chapter select was removed from the reader and mockup. The mockup still offers alternate layouts and typography for comparison. An opaque theme background covers the scroll viewport's reserved top padding (and the phone menu's gap below its tabs), leaving the directory's existing sticky position and introduction placement intact. Directory buttons move focus into the chosen chapter.

The summary reads `规则目录 N`, where N counts rendered rule cards (`sections.length`), without a chapter suffix. [Rule format guide](../../docs/rules-format-guide.md) documents every supported field with examples; `/dev-ui/rules/formats`, linked from the rules mockup, renders 13 examples through the shared component. Both prototype routes are development-only.

Clicking a selected rule card or its directory entry again, or pressing Escape, clears selection without moving the reader. Controlled cards expose `data-selected="false"` when unselected, so pointer focus cannot draw a second outline before the click updates selection. Escape retains the existing focus instead of highlighting the directory. Directory controls retain their keyboard focus styles; cancelling through a closing directory entry returns focus to its visible summary. `rulesSelection` also handles the mobile Hub's capture-phase Escape: first clear a visible selection, otherwise close the modal. IME Escape is ignored. Catan inline resources, pieces, robber and knight reuse the existing game artwork through `InlineGlyph`; the shared tokens also update chat and stats.

GameMenu and GameHub retain the directory's open state alongside the existing reading position. `RulesContent.directoryOpen` / `onDirectoryToggle` accept owner-controlled state; RulesPanel forwards these props. Native toggles update the owner, and chapter jumps explicitly close both the DOM directory and its saved state. This survives tab changes and Hub close/collapse within the mounted page, without persistence across refresh/navigation.

The owners also retain `selectedChapter` (a section index or null), updated by `onChapterSelect` when a card receives focus through a directory jump or direct interaction. `data-selected="true"` keeps the accent outline visible independently of DOM focus, and the matching directory button exposes `aria-current="location"`. Remount restores the marker without refocusing or scrolling the card. Selection has the same page-local lifetime as directory state.

Two-column directories fill the left column before the right while keeping DOM/keyboard order sequential. Catan therefore shows 1–7 on the left and 8–14 on the right. Phone GameMenu saves a separate document scroll offset for Rules and Join/create when switching tabs and restores it in a layout effect after mounting the destination content. Example: read at 3,777px, switch to Join/create, return to Rules at 3,777px. This state lasts only while that menu is mounted; Hub state similarly belongs to the current game page, not browser refresh or navigation away.

Run `node platform/web/src/components/game/rules.browser-check.mjs` from the repository root against a running dev server. `GAMEHUB_DEV_URL` overrides its localhost:5173 default; `RULES_OUTPUT_DIR` overrides the OS temp `gamehub-rules` folder. It uses existing frozen scenarios and the real GameMenu routes; no engine actions or rooms are created.

From the repository root:

```bash
npm test
npm run lint --workspace platform/web
npm run build
```

Frontend behavior/style changes additionally require browser verification using the relevant scenario and viewport matrix. This README is workspace orientation, not a second design or integration guide.
