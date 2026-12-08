# Language and appearance settings

Current implementation (2026-12-04): i18next 27.2.10 and react-i18next 18.0.3
are pinned in platform/web/package.json and package-lock.json. The platform and
all seven games, including rulebooks, errors and gameplay records, read the
three locale catalogs (PRs #69 and #70). Page titles come from
`useDocumentTitle` in `platform/web/src/hooks/`, and `e2e/locales.spec.js` checks
them in every locale. The 2026-11 notes below are kept as history.

The [Room copy reviewed on 2026-11-09](reviews/010-room-draft.md) is wired
to the production catalogs in the bilingual worktree. The isolated port5190
preview uses the production components and provides the three-language
screenshot and source index. `i18n-review/room-draft` retains the approved wording
and its original provenance as review history.

## Copy style and terminology

See the [UI copy style guide](../copy-style.md) for punctuation, approved terminology
and formats such as shortcut descriptions. Record new wording conventions there.

In draft files with `zhCN`, `zhTW`, `en` and English plural fields, edit those
fields for wording. Preserve the original source text and punctuation in
`sources.text` and `sources.literal` so review tooling can match the source.
Regenerate screenshots and the source index after edits.

## Translation API and ownership

LocaleContext remains the single owner of zh-CN / zh-TW / en, saved preference,
browser-language matching, html.lang and same-origin storage synchronization.
Settings uses its existing setLocale API. The thin useCopy(namespace) hook passes
that locale through react-i18next's fixed lng option; it does not add another
language state, detector, cookie or translation HTTP request.

App uses I18nextProvider. i18n/runtime.js initializes bundled resources
synchronously and supplies translate(key, locale, options) for non-React callers.
React components use useCopy(), then t('menu:nickname.placeholder') or a scoped
useCopy('menu') and t('nickname.placeholder'). The namespaces are common, lobby,
menu, room, settings, games, shortcuts, chat, and the game-specific `for-sale`
and `treasure-hunt` namespaces. Use dot-separated semantic keys that describe
what the text does.

Edit strings under platform/web/src/i18n/locales/<locale>/<namespace>.json.
A key missing from one locale silently falls back to English, so
[localeParity.test.js](../../platform/web/src/i18n/localeParity.test.js) requires the
same keys in all three locales (plural forms grouped), no empty strings, the same
`{{placeholders}}` per key and the same list lengths, with no exceptions.
resources.js explicitly registers each supported language's dictionaries. Parameters use the standard
{{roomCode}} / {{count}} syntax; English plural keys use _one/_other and count.
Missing translations fall back to English, unknown keys remain visible, and
React escapes the resulting text. The browser preference fallback is still the
existing saved -> supported browser language -> en rule.

For Sale's board now reads `for-sale.json` through `useCopy('for-sale')`.
For example, `t('offer.remaining', { count: 3 })` renders the localized deck
count. Shared game names and room settings remain in `games.json`. The full
six-chapter rule reader now uses `for-sale:rules` on both GameMenu and the
in-game panel, with the same original English PDF. Game-generated public records
and rule errors now use the same namespace, with typed descriptors and legacy
text fallback. Applied
scope and verification are tracked in [the board record](reviews/020-for-sale-board-applied.md).

High Society's action failures and confirmation timeout use the shared toast.
Its disconnect feedback uses the shared room copy. The `high-society`
namespace also translates public chat records for bids, refunds, payments,
auction awards, Faux Pas effects, and the fourth green card. For example,
`highSociety.luxuryWon` carries a player name, payment total in thousands, and
the Luxury card's value. It renders as one line, with a free-award variant for
zero. If Faux Pas discards a paid Luxury card, its effect gets a separate
record immediately after the award. In reverse auctions the player who passes gets one record for the card,
refund, and any Faux Pas effect. Other bidders each get a `highSociety.paid`
record for the actual amount. Earlier typed and text-only records remain readable.
The auction, wallet,
public player rows, card faces and rankings also use the same namespace.
For example, changing locale updates a selected chip's label and keeps its
denomination and the proposed bid. The menu and in-game rule reader share
`high-society:rules` for the brief, seven chapters and credits. The shared game
rules keep the chapter IDs, icons and Osprey PDF URL. For example, the
`reverse-auction` chapter keeps its ID when its text changes languages.

The shared chat panel uses the `chat` namespace. It stores the send failure's
code and looks up its text at render time. Chat acknowledgements retain the
legacy `error` string for older clients and unknown codes. Chat messages and
nicknames continue to use the text supplied by their sender.

Shared game startup, board loading, connection and operation feedback use
`common:gameFeedback` and existing room or navigation keys. Session startup
can fail before React mounts, so it uses the same saved and browser language
resolution directly. A rejected lazy board import renders the translated
fallback, where returning to the lobby opens a fresh document for a later retry.

For shared `GAME_ERROR` events, the server emits the existing text as its first
argument and the stable game error code as its second. The client stores the
translation key for recognized codes so existing notifications follow language
changes. The legacy text still reaches game callbacks and remains the display
fallback for other errors. For example, a late action carries
`action_expired`. For Sale's known rule codes select `for-sale:errors` while
other games and unknown codes retain their current fallback.

For Sale public records use validated `{code, params}` descriptors beside the
legacy English text. `shared/system-chat-message.js` delegates validation to
the game's shared feedback contract. ChatPanel renders these with `forSaleCopy.js`
and the current locale, formatting raw $1,000 units and name arrays without
parsing historic strings. Start/restart publishes the two typed initial records
through the same history path. Secret submitted values are recorded only when
all players have submitted. For Sale completed the three-language pilot,
including its full rules. The user reviewed the applied screens and the
[combined review and fixes](reviews/025-for-sale-combined-review.md) are complete.
The [migration plan](../superpowers/plans/2026-11-03-bilingual-i18n.md#t5--三款较小游戏)
continues with Treasure Hunt, Marrakech and No Thanks in that order.

Treasure Hunt's board copy is in `treasure-hunt.json`. The board reads the
current language through `useCopy` and supplies one translator to its action,
player info, cell and ranking components. Secret targets, selection coordinates
and phase IDs stay in the existing game state. Treasure Hunt engine errors
reuse the game error event with a stable code. Public game records use the
existing chat history with a validated descriptor and legacy text. The
browser chooses the translation for each viewer. A confirmed setup record
carries the configurer and target player's names. The chosen cell stays
in the protected game state. See the
[applied feedback review](reviews/027-treasure-hunt-feedback-applied.md).
The complete Treasure Hunt rules use the same namespace. The menu and
in-game reader share the brief, six chapters, and source credit.
`games/treasure-hunt/shared/rules.js` owns the chapter IDs, icons, and list
ordering. See the [rules review](reviews/028-treasure-hunt-rules-applied.md).

Marrakech board copy uses the `marrakech` namespace. The board supplies one
translator to the action dock, player information, grid and rankings. The
payment prompt reads the amount and recipient from `pendingTax`. The same
amount goes into each locale, and an unaffordable payment warns the acting
player before confirmation. Engine errors use Marrakech error codes and public
records use validated descriptors in chat history. For example, a player who
owes 4 dirhams and has 1 pays 1, goes bankrupt, and the record names the next
player or includes the final result.

The menu and in-game reader share Marrakech’s localized rule brief, five
chapters, credit and PDF label. `games/marrakech/shared/rules.js` owns the
chapter order, IDs and PDF filename. The rule copy explains that following
the edge path uses one step, and that paying exactly the amount owed leaves
the player in the game with zero dirhams. [Marrakech scenarios](../dev-scenarios.md)

Player-facing grid coordinates start at 1 while action payloads use the
engine's zero-based coordinates. The inventory names each rug color and count
in both layouts. Rankings show a bankrupt player's authoritative 0 points
and unranked status.

No Thanks board copy uses the `no-thanks` namespace for the public table,
player information, turn controls, rankings and local submission feedback.
The pass label groups the translated cost and token icon inline, so they
move to the second line together when a narrow landscape layout wraps.
The layout receives the same translated turn and winner text that the board
renders. Changing the locale recalculates the layout at the current viewport.
For example, at 300px, a longer no-token instruction can reserve a second
line in the action dock. Hidden counts and scores still come from the
server's viewer-specific state, including its masking markers. See the
[No Thanks scenarios](../dev-scenarios.md) for visual verification.

No Thanks engine errors carry a stable code with the legacy text. The
browser localizes known codes and uses the raw message for older servers
or unknown codes. Public chat records carry validated descriptors for
the first player, passing, taking, revealing and scoring. A pass records
the new public token count on the card. The action dock shows whose turn
it is. A round starts with one record, and actions publish their records
once through the chat history path. The end record uses the same winner
names and score as the ranking.

The No Thanks menu and in-game reader share the localized brief, seven
chapters, credit and PDF label in `no-thanks.json`. The shared rule data
keeps the chapter order, IDs, icons and PDF filename. The end chapter
states when the last card triggers scoring.
The room settings chapter follows the player's or spectator's view of
tokens and calculated scores.
See the [combined independent review](reviews/030-no-thanks-combined-review.md)
for reproduction steps and proposed copy changes.

Catan's board and HUD read the `catan` namespace (batch C1): bottom dock, player and bank rail, turn-slot actions, map placement and robber
drop notices. Resource names reuse `games:glyphs`. The board turn banner,
its room-settings summary and the phone player sheet were removed: CSS had hidden
them in every layout, and the room panel already lists the settings. For
example, a disabled road card explains `需要 1木+1砖` in zh-CN and
`Needs 1 Wood + 1 Brick` in English. Card faces no longer carry a fixed
bilingual name banner. Batch C2 adds the discard, steal, trade and resource-picker panels; bold parts of
sentences use `<Trans>` with a `<b>` tag, as No Thanks does. Batch C3 adds the end-game stats panel; its icon-only column headers carry localized tooltips and screen-reader names. Engine errors use the existing
Catan codes (for example `INSUFFICIENT_RESOURCES`), looked up in `catan:errors`. Public and
private chat records carry validated `catan.<key>` descriptors from `games/catan/shared/feedback.js`
beside the legacy Chinese text; `catanCopy.jsx` renders them per viewer and inserts glyphs as nodes,
so a player named `{{robber}}` stays plain text. Only the thief and victim receive the steal
reveal. Under Vitest, `catanEntry` rejects records that do not match their schema. The rulebook
follows the shared catalog pattern: `games/catan/shared/rules.js` keeps chapter IDs, emoji and
ordered-list flags, and `catan:rules` holds the brief, source and 14 chapters in each locale. A test
checks that every translated chapter uses the same glyphs as zh-CN. Room settings were already
localized under `games:catan.roomSettings`.
Unit tests that replace React hooks mock `useCopy` with a fixed zh-CN lookup,
and the Catan browser checks pin `locale=zh-CN` because they assert Chinese text.

Game recovery registers its reconnect callback before the first acknowledgement.
A disconnected mount waits for the central socket connection handler to start
the request. Rejected acknowledgements use the same room feedback mapping as
the waiting room, including when no separate rejection event arrives. Stale
callbacks after a newer attempt or unmount are ignored.

Platform restart and player-return records use `chat:systemMessages`. New
records carry compatible Simplified Chinese `text` and a validated
`message` descriptor with a code and any named arguments. For example,
`playerReentered` captures the room member's name when the record is created.
The browser renders the full sentence in the viewer's locale and treats the
name as plain text. A legacy string, unknown code or missing parameter uses the
existing text path. Each record keeps its server ID, sequence, history epoch
and recipient rules. Engine-generated results and private prose still follow
their existing protocols. Chat history is held in memory for the life of the
room.

## Metadata, glyphs and notifications

gameCopy.js selects names and descriptions from games.json without changing
registry objects. Menu briefs read `<game>:rules.brief` in all three languages
for every game; `games.json` holds no briefs. Brief lookup uses skipInterpolation:true so literal
{{wood}} tokens survive for RulesText. games:glyphs supplies localized optional
glyphLabels; SVG title and aria-label share the same value.

For Sale's `shared/rules.js` retains the six stable chapter IDs, order, emoji
and PDF filename. `localizeGameRules` creates a localized view from
`for-sale:rules`, preserving the original metadata and any PDF href. Its nested
lists, callouts and examples use the existing shared reader format. Neither the
registry input nor the PDF is modified. Both readers pass the current locale.

The shared rule reader uses `common:rules` in all game menus and in-game
panels. `common:gameHub` covers its controls and accessible names, including
the shared top navigation and Catan mobile opener. Per-game chapter content,
PDF subtitles and credits text come from each game rulebook.

The game top navigation and room panel read shared labels from
`common:gameNav` and `common:roomPanel`. The panel reads Catan and No Thanks
setting names, options and help from the same catalogs as the waiting room.
Game navigation passes confirmation keys to Dialog, which translates the
prompt during rendering so an open confirmation follows language changes.

The seven game shortcut panels use the `shortcuts` namespace for headings,
actions, descriptions and game notes. The game components keep the bindings
and their order. Identical actions reuse a semantic key under `shortcuts:shared`,
such as `shared.openRoomPanel`. The common pause notes still use
`common:roomPanel`, and Catan resource icons use `games:glyphs` for both the
tooltip and accessible name. The Catan development-card description uses
`skipInterpolation` so `RulesText` receives the inline resource tokens.

Local validation/timeout state stores semantic keys. The new-room notification
stores { key: 'menu:room.createdMissing', params: { roomCode } }, translated by
Dialog at render time; identity, expiry and input state survive language changes.
Room and GameMenu turn known room request failure codes into descriptors. For
example, a `seats_required` acknowledgement contains the required and seated
counts, and Room renders them in the user's language. The legacy `error` string
remains available for clients that still read it and for unknown codes. Dialog's
notification accessibility labels use the common catalog. Room's game settings
use stable variant IDs and option values under `games:<game>.roomSettings`.

## Review compatibility and evidence

p01.js and P01Provider.jsx now serve the historical p01.test.js learning and
compatibility tests only. The older src/i18n/platform-copy.browser-check.mjs check moved to
i18n-review/platform-states.browser-check.mjs and uses semantic keys directly.
Its extra Room/loading/capacity coverage is retained, old assertions are updated,
and its own test room is left in finally, including failed-run cleanup.
On 2026-11-06 the user explicitly delegated the reserved unsupported-locale
exercise to the agent. Its test now verifies that the nickname lookup for fr
matches zh-CN. This legacy contract is separate from the production runtime's
English translation fallback; no production behavior changed for the exercise.
The existing subtitle expectation also reflects the approved wording correction.
Other obsolete batch/settings adapters and the duplicate P01 review page have
been removed. See the [independent review](reviews/008-foundation-review.md).

Development review tooling lives in platform/web/i18n-review: review-keys.js
maps historical IDs to semantic keys, approved-copy.mjs reads approval tables,
copy-sources.mjs locates JSON fields via AST, and platform-copy.browser-check.mjs
exercises Lobby/Menu. platform-states.browser-check.mjs covers 21 broader states,
including copy-failure notification language changes without resetting lifetime,
and produces .browser-check/platform-states with JSON source lines.
These modules and learning adapters are absent from
the production UI dependency graph.

[Foundation record](reviews/007-i18next-foundation.md) records snapshot parity,
current source lines, browser evidence, dependencies and pending review gates.
The old [P04 record](reviews/004-lobby-menu-draft.md) remains approval history.
The applied gallery indexes actual JSON field lines via AST, including every
language, metadata, settings and glyph labels. The current index has 94 source records.

Typography is unchanged. On the inspected Windows Chrome, zh-TW uses real
JhengHei Bold and zh-CN YaHei Bold at identical CSS weights; the optical
difference is font design/fallback. See [diagnosis](reviews/006-p04-followup.md).

Settings changes apply immediately. Native dialog blocks background interaction,
with explicit focus wrapping, Escape/IME handling and focus restoration. Fixed
game themes remain fixed; the panel still saves the global preference for other
pages and explains this behavior.

The compact panel uses two rows: Theme first (sun/moon icon switch), Language
second (native dropdown). Labels stay on the left and controls align right,
following the existing in-game panel layout. Space/Enter operate the switch;
the dropdown retains native keyboard selection.

Language options use local flag-icons SVG assets (CN, TW and GB), with the
upstream MIT license beside them in `platform/web/src/assets/flags/`. A copy in
`platform/web/public/licenses/flag-icons-LICENSE.txt` ships with the production
build at `/licenses/flag-icons-LICENSE.txt`. In browsers supporting `base-select`,
CSS decorations show 16x12 flag artwork within 20x12 slots on the
closed control and each option. The picker follows the existing light/dark
palette, keeps 44px option targets, and prefers opening below; it may flip
above when space is insufficient. Other browsers retain text-only native
options. Locale IDs, translations and preference storage are unchanged.
Flags use CSS backgrounds rather than rich children inside select/option,
avoiding the current React DOM-nesting warnings.
Options appear in English, traditional Chinese, simplified Chinese order.

Unmodified S opens this panel through the existing gear/More entry, using one
App listener with input/IME/modifier/repeat/overlay guards. Footer reminder is
outside the settings group as a plain localized sentence. Binding details and current
verification are in [keyboard controls](../keyboard-controls-roadmap.md).

In development, a locale query parameter supplies the initial locale for
inspection; p01locale remains a legacy alias for existing review links. New
review scripts and links use locale. Navigation uses the provider's saved/current language;
the parameter does not pin the language against a user's Settings selection.

Verification entry: [Dev Scenarios](../dev-scenarios.md). Remaining scope:
[implementation plan](../superpowers/plans/2026-11-03-bilingual-i18n.md).

2026-11-03 verification: 2,821 tests / 174 files, zero-warning lint, successful
build (existing chunk advisory). Real-browser checks cover 36 lobby combinations
and 21 seven-game viewport cases, plus storage, navigation and modal focus.
No physical-device or screen-reader claim is made. Details: [P02](reviews/002-settings.md).

2026-11-04 pre-commit verification, including S: 2,831 tests / 175 files,
zero-warning web lint and production build pass (existing chunk advisory).
The browser matrix passes all 36 lobby combinations and 21 seven-game viewport
cases, including keyboard guards and the reminder outside the settings group.
Development frontend 5180 and backend 3180 were restarted for review; the
homepage, backend health and proxied session endpoint return HTTP 200.
