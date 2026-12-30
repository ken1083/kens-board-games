# Platform dev notes

Shared UI (settings, room header, room panel, GameHub chat/rules, rankings, toasts, loading
screens) and the design pages. Back to the [dev scenarios guide](../dev-scenarios.md) ·
[Documentation index](../README.md).

All routes here are **dev only** (`import.meta.env.DEV`); production builds do not contain
them. Run `npm run dev` first. Add `locale=en|zh-CN|zh-TW` to any URL to switch language.

## Design pages

Standalone preview pages outside the scenario catalog. Routes are in
`platform/web/src/App.jsx`. The `/dev` workbench lists them in its **Design pages** row
(data: `platform/web/src/pages/devDesignPages.js`); `devDesignPages.test.mjs` fails when a
`/dev-ui` route is missing from that list.

| URL | What it shows | Useful params |
|---|---|---|
| `/dev-ui/rules/formats` | All 14 rule text formats beside their source data | None |
| `/dev-ui/shared/toasts` | Shared toast stack and connection banners | Buttons on the page |

Neither page joins a room or sends a game action. A mockup made to choose a design is
temporary: remove it once the design ships (see [UI/UX](../ui-ux.md)). Older mockups and asset
galleries were removed on 2026-12-23; they are in the Git history before that date.

## Shared areas

### Three-language checks

Check wording by loading a page with `locale=en`, `locale=zh-CN` or `locale=zh-TW`. Approved
copy is recorded in the [i18n inventory](../i18n/inventory.md) and
[review records](../i18n/reviews/). The per-batch review servers are gone. Two tests in
`npm test` fail when approved wording drifts from the locale files:
`platform/web/i18n-review/approved-copy.test.mjs` (Lobby/Menu) and
`platform/web/i18n-review/room-draft/productionCopy.test.mjs` (Room).

### Settings

- **Open**: gear button in Lobby, GameMenu or a waiting Room; in a game scenario use
  More, then Settings. Unmodified `S` also opens it; Escape closes it.
- **Rows**: theme (sun/moon switch), then language dropdown. Language and theme apply
  immediately and are saved locally. Language order is English, zh-TW, zh-CN.
- **Check**: keyboard guards (input, IME, modifier, repeat, open overlays), no duplicate
  panel, focus returns to the gear or More button, Tab closes an open picker first,
  flags (16x12 art in 20x12 slots), 44px option targets, picker stays inside the viewport.
- **Limit**: the picker uses base-select only in supporting browsers; other browsers show
  text-only options.
- **Script**: `node platform/web/src/components/settings.browser-check.mjs`
  (`SETTINGS_DEV_URL`, default `http://127.0.0.1:5180`). It covers language/theme
  combinations, reload, cross-tab language, native modal focus and fixed-theme games.
  Screenshots go to `.browser-check/`.

### Room header and waiting Room

Real Room shows the compact header: Back, room code, rename, Home and Leave. Labels for
Leave/Home show from 400px wide; narrower screens use icons with accessible names. Header
actions and rename have 44px targets, and the header has no horizontal overflow.

- **Members**: offline members show text status and an online count. Starting with an
  offline member asks for confirmation. A host who is not seated is labelled.
- **Shrinking player count**: asks to confirm, names who becomes a spectator, and tells
  the affected player. A stale roster is rejected.
- **Disconnect**: one amber status banner above the header while the Socket.IO connection
  is down; it clears on reconnect.
- **GameMenu**: a four-character code shows format feedback. Pending create/join locks both
  fields and ignores duplicate submits; failure or timeout restores the fields with an
  alert. A saved-room row is a 44px target.
- **Nickname**: the menu fills in the last submitted nickname (`boardgames.nickname`). Renaming in
  a room updates it; submitting a blank name clears it.
- **Invite link**: the room code button in the header copies the full room URL and confirms it
  with a toast. The in-game More menu and Room panel still copy only the code.
- **Link preview**: chat apps read only the HTML the server returns, so the Open Graph tags in
  `platform/web/index.html` give every page the same card: `public/og-image.png` (the logo,
  1200x630), the site name and one bilingual line. Check with view-source, not the Elements panel.
- **Room link**: `/<game>/<code>` opened by a non-member goes to GameMenu with the code
  filled in and an info toast; nothing joins until the player submits. A malformed code
  shows the error toast and an empty field. Back does not return to the refused link.
- **Seats and settings**: avatar centres stay 76px apart with Host + You badges and a
  15-character name. Small controls have 44px hit areas. Use Catan, which has the most
  settings: at 300px the sliders move below their labels and help text stays 224px wide.
- **Check**: 300/320/390/568/820/1440px, light and dark.
- **Limit**: there is no frozen waiting-Room scenario, so these need a real room.

### Room panel (More menu)

All seven games have Members, Settings and Keyboard tabs. More entries open the matching tab. Unmodified `O` opens Members.

- **Shell**: `min(560px, width - 32px)` by `min(640px, height - 32px)`, fixed. Header and
  tabs stay put; only the body scrolls, and each tab keeps its reading position.
- **Settings**: every row is a closed native `details` disclosure; the value stays outside.
  Player count excludes spectators; modes show for multi-mode games.
- **Members**: groups for players and spectators, self/host/offline labels. Names scroll
  inside the list; the panel drags by its title (8px overlay margin). Scenarios:
  `/dev/for-sale/members?mode=view&seat=spectator` (six members) and
  `/dev/for-sale/members-many?mode=view&seat=spectator` (20 members, a 15-character name).
- **Keyboard guides**: title/description left, keys right
  (`minmax(0, 1fr) clamp(112px, 40%, 192px)`); closing notes are bullets; Catan help
  rows reuse `KeyBindingsList`.
- **Script**: `platform/web/src/components/game/more-menu.browser-check.mjs` (real panel,
  seven games at 300x650, 568x320, 1440x900; `CATAN_DEV_URL`).

### Player colours

Nine colours in `shared/constants.js`, in order: red, blue, purple, green, orange, brown,
teal, pink, cyan. Existing engine colours are kept; new games and restarts use the palette;
Catan and Marrakech keep their own. Open `/dev/no-thanks/layout-7?mode=view&seat=0` to see
seven distinct avatar rings (the seventh is teal) in light and dark. The palette is not
checked for colour-vision differences.

### GameHub (chat and rules sheet)

Scenarios for every game: `for-sale/opening-bid`, `no-thanks/fresh`, `catan/mid-game`,
`battle-line/dense-battlefield`, `marrakech/opening`, `treasure-hunt/opening`,
`high-society/opening`, with `mode=view&seat=0`, at 300x650, 568x320 and 1440x900.

- **Check**: one mobile entry; button / X / Escape dismissal; background isolated and
  document scroll locked while open; composer, send and close reachable; draft kept after
  reopen; desktop rail collapse. Some games start with the desktop rail collapsed, so
  expand it before typing. Catan also needs 1280x1600 portrait to 1440x900. No Thanks
  needs light and dark and 390x844 to 1440x900.
- **Geometry**: board-first mobile sheet is 75dvh with an 8px margin at top and bottom;
  short screens use the visible height. The sheet does not duplicate the chat invoker.
- **Chat delivery** (`for-sale/opening-bid?mode=live&seat=0`): the draft clears only on
  success; 100 emoji arrive intact; 101 Chinese characters keep the draft, show one excess
  character and disable send; 11 messages in 10 seconds hit the rate limit with a retry
  action; 100 unspaced characters or a long URL wrap inside the bubble. `mode=view` has no
  server, so it explains that Live is required and gives a deterministic failure.
- **Unread**: only human messages count; system notices do not. A new message while reading
  old chat keeps the scroll offset and shows a jump button.
- **Chat layout**: log padding 12px, avatars 32px with 3px colour rings, 14px body text,
  12px metadata, 16px composer. Avatar rings match the Members list; Catan also matches the
  board piece fill; observers use neutral `#64748b` and a spectator label. Filters
  All / Chat / System keep their state through Rules to Chat. Dividers read
  `DD/MM/YYYY · HH:mm` after a 15-minute gap or midnight. History is memory-only (500 entries).
- **Scripts**:
  - `platform/web/src/components/game/chat.browser-check.mjs` (`GAMEHUB_DEV_URL`,
    default `localhost:5173`; `GAMEHUB_OUTPUT_DIR`). Uses `window.__dev.inject` fixtures plus
    one live For Sale case that creates and destroys its own dev room.
  - `platform/web/src/components/game/hub-viewport.browser-check.mjs` (`GAME_DEV_URL`,
    default `127.0.0.1:5191`): desktop rail in all seven games while the document scrolls.
    See [shared page scrolling](../game-page-scroll.md).
  - `platform/web/src/components/game/gamehub-header.browser-check.mjs`
    (`NO_THANKS_DEV_URL`): No Thanks hub header.
- **Limit**: fixtures prove the UI, not server delivery. Reduced-viewport tests are not
  physical soft-keyboard or safe-area tests.

### Rules reader

The reader is shared by GameMenu and the in-game Hub: continuous chapters, collapsed top
directory (`规则目录 N`, N = rule card count), 15px body, no chapter select. The directory
open state, selected card (2px outline plus `aria-current`) and reading position survive
Rules to Chat and Rules to Join/create round trips and Hub close/collapse/reopen. A
directory jump closes the directory. Escape clears the selected card; on mobile Hub the first
Escape clears and the second closes. Reading position is kept while the menu or page stays
mounted, not across refresh.

- **Check**: each game's frozen scenario and real GameMenu route at 300x650, 390x844,
  568x320 and 1440x900, plus No Thanks dark. No overflow, sticky directory does not cover
  the target, dark text contrast is at least 4.5:1, Catan artwork is not clipped.
- **Structured notes**: `note` is a string or `{ body, list, ordered }`; the formats page
  shows all three forms.
- **Scripts**:
  `platform/web/src/components/game/rules.browser-check.mjs` (`GAMEHUB_DEV_URL`,
  `RULES_OUTPUT_DIR`; no rooms created) and
  `platform/web/src/pages/rulesFormatGuide.browser-check.mjs` (the formats page;
  `GAMEHUB_DEV_URL`). Do not commit the screenshots.

### Terminal ranking access

Scenarios: `game-over?mode=view&seat=0` and `seat=spectator` in Treasure Hunt, Marrakech,
No Thanks and For Sale, plus Catan `end-game`. Check automatic focus, inert background,
Tab wrapping, IME Escape, focus return, backdrop click (not padding or a drag across the
edge), zero game actions and the completed guide row. For Catan, close statistics, click the
map and confirm focus is on the canvas before pressing Enter to reopen. Battle Line has its
own endgame checks and finishes in Live.

- **Content checks**: Treasure Hunt with 15-character names keeps distance cells visible and
  the name scrolls with focus; No Thanks scores of -12 / 6 / 6 show both losers in second place.
- **Scripts**: `platform/web/src/components/game/rankings.browser-check.mjs` and
  `platform/web/src/components/game/rankings-content.browser-check.mjs`
  (`RANKINGS_DEV_URL`, `RANKINGS_OUTPUT`, default `.browser-check/rankings`).

### Toasts

`/dev-ui/shared/toasts` uses the production `DialogProvider` and `Dialog`. Check:

- Three toasts at most, with type-neutral overflow. An identical message renews; distinct
  errors stack. Each toast has its own 5-second timer and can be dismissed alone.
- One polite announcement log exists before the first toast; error cards add no assertive
  regions.
- The "connection banners plus three toasts" replay button: no overlap at 390x844 and
  1440x900; at 320x280 the top region fits and scrolls to a 44px close target; also
  568x320. Connection banners stay until dismissed or cleared with the clear button;
  toasts expire.
- Dismissing the offline reminder keeps the other notices; it returns on the next offline
  episode. RoomPanel still shows member status afterwards.
- **Script**: `platform/web/src/pages/shared-toast.browser-check.mjs`
  (`SHARED_TOAST_DEV_URL`, default `localhost:5175`; `SHARED_TOAST_SCREENSHOT_DIR`).

### Loading screens

`?holdLoading=boot|page|game|state` (`platform/web/src/components/loadingHold.js`) keeps one
loading screen up. Dev only; production ignores it.

| Screen | Where it appears | URL |
|---|---|---|
| Boot (static logo in `index.html`) | Any URL while entry JS and `/api/session` load | `/?holdLoading=boot` |
| Lazy page fallback | GameMenu, Room, Game opened directly | `/catan?holdLoading=page`, `/catan/AB12?holdLoading=page`, `/catan/AB12/play?holdLoading=page` |
| Game board (`GameLoading`, "Loading game...") | A game's board chunk | `/dev/<game>/<scenario>?mode=view&holdLoading=game`, for example `/dev/battle-line/empty-hand-claim`, `/dev/catan/discard`, `/dev/for-sale/full-hand`, `/dev/high-society/ended-five-player`, `/dev/marrakech/opening`, `/dev/no-thanks/layout-7`, `/dev/treasure-hunt/opening` |
| Board without state | Battle Line, High Society, Marrakech, Treasure Hunt; For Sale has its own "Setting the table..." | `/dev/<game>/<scenario>?mode=view&holdLoading=state` |

- The lobby is not lazy, so it has only the boot screen.
- Text appears 3 seconds after the wait starts. Add `locale=` to check wording; the preview
  locale is saved, so reset it in Settings afterwards.
- `holdLoading=state` is defensive only: `Game.jsx` sends a stateless page back to the room.
  Catan throws and No Thanks renders nothing there, because they never receive null.
- Dark mode: switch the theme in Settings first (stored as `onlinegames.theme`). The boot
  screen is always light because the theme class is set by JavaScript afterwards.
- A hidden tab can pause the 0.2s colour transition and leave a grey background in
  screenshots; check in a visible tab.
- **Logo**: it reads KBG, Ken's Board Games. The lighter `>` is a deliberate effect beside
  the eye, so redesigns keep it lighter. The pupils turn to the front before each blink.
  Shipped colours: light is navy `#08275b` body and pupils with a coral `#e0603a` `>`
  (`public/loading-logo.svg`); dark is `#e6e6e6` with a bright coral `#ff7a52` `>`
  (`public/loading-logo-dark.svg`). The lighter `>` is under 3:1 on light, which is
  acceptable only while it stays decorative.
- **Favicon**: `public/favicon.svg` is the full logo and switches colours through
  `prefers-color-scheme`. The lobby header shows it via `src/components/KbgLogo.jsx`.

## Browser checks

Run with `node <script>` against a running dev server. All use Playwright and write
screenshots to the OS temp folder or `.browser-check/` (ignored by Git). Games' own scripts
are listed in their notes; the roster check is in the [main guide](../dev-scenarios.md#player-counts-and-spectators).

| Script | Covers | Env vars |
|---|---|---|
| `platform/web/src/components/settings.browser-check.mjs` | Settings, languages, theme, flags | `SETTINGS_DEV_URL` (`127.0.0.1:5180`) |
| `platform/web/src/components/game/more-menu.browser-check.mjs` | Real More menu and RoomPanel, seven games | `CATAN_DEV_URL` (`localhost:5173`) |
| `platform/web/src/components/game/chat.browser-check.mjs` | Chat layout, colours, unread, live send | `GAMEHUB_DEV_URL`, `GAMEHUB_OUTPUT_DIR` |
| `platform/web/src/components/game/hub-viewport.browser-check.mjs` | Desktop Hub rail while scrolling | `GAME_DEV_URL` (`127.0.0.1:5191`) |
| `platform/web/src/components/game/gamehub-header.browser-check.mjs` | No Thanks hub header | `NO_THANKS_DEV_URL` |
| `platform/web/src/components/game/rules.browser-check.mjs` | Shared rules reader | `GAMEHUB_DEV_URL`, `RULES_OUTPUT_DIR` |
| `platform/web/src/pages/rulesFormatGuide.browser-check.mjs` | `/dev-ui/rules/formats` | `GAMEHUB_DEV_URL` |
| `platform/web/src/components/game/rankings.browser-check.mjs` | Rankings access and focus | `RANKINGS_DEV_URL`, `RANKINGS_OUTPUT` |
| `platform/web/src/components/game/rankings-content.browser-check.mjs` | Rankings content | `RANKINGS_DEV_URL`, `RANKINGS_OUTPUT` |
| `platform/web/src/pages/shared-toast.browser-check.mjs` | `/dev-ui/shared/toasts` | `SHARED_TOAST_DEV_URL` (`localhost:5175`), `SHARED_TOAST_SCREENSHOT_DIR` |
| `platform/web/src/lib/dev/scenario-rosters.browser-check.mjs` | Every scenario's player counts | `DEV_SCENARIOS_URL`, `ROSTER_GAMES` |
| `platform/web/src/lib/dev/dock.browser-check.mjs` | Scenario dock: URL correction, typed numbers, focus | `DEV_SCENARIOS_URL` |

When the default port differs from your dev server, set the variable. Run `npm test` and
`npm run lint --workspace platform/web` too; the browser scripts do not replace them.

## Known gaps

- No physical-device acceptance: touch, soft keyboard, safe areas, IME. Emulated viewports
  and synthetic key events are the only checks.
- No real screen-reader (VoiceOver/NVDA) acceptance; DOM and ARIA checks only.
- Safari is not checked.
- No frozen waiting-Room scenario; Room header, membership and disconnect behaviour need a
  real room.
- Fixture-based chat and rankings checks do not prove server delivery. Live acceptance only
  covers the paths the scripts exercise (For Sale chat, Battle Line endgame).
- Player colours are not checked for colour-vision differences.
- The production bundle keeps its existing large-chunk size warning.
