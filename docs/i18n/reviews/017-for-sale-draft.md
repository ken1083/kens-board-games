# For Sale three-language draft

## Continuation summary

- Active worktree `D:/OnlineGames/.worktrees/bilingual-i18n`, branch
  `codex/bilingual-i18n`.
- Previous phase committed as `b4e6e48` (shared feedback and recovery),
  `32a6147` (system records) and `075fd96` (combined review and documentation).
  Verification passed 2,886 tests, lint, build and browser checks.
- The reviewed For Sale board words are now applied through production i18next
  resources. Current scope and verification are in `020-for-sale-board-applied.md`.
  Game-generated records, rule errors and the full rulebook remain deferred.
  The full phase covers
  UI, accessibility, nine player-facing errors, nine public record categories,
  six rules chapters, locale switching and privacy/history regressions.
- The approved original review fixture remains in
  `platform/web/i18n-review/for-sale/copy-draft.json`. Production strings live in
  `platform/web/src/i18n/locales/<locale>/for-sale.json`. Active browser checks
  are in `platform/web/i18n-review/for-sale/browser-check.mjs`, without copy
  transformations. Historical snapshots remain under `.browser-check/for-sale-draft`.
- User requested the self badge stay anchored to the ring, buying statuses
  omit Bidding, deck count use “牌库 · N / 牌庫 · N / Deck · N”, bidder text
  omit the prefix while keeping its original 16px / 750 styling, and navigation
  title keep left alignment. These choices are reflected in the preview.
- Scene 13 forces a missing-data fallback. The normal route initializes
  identity and game state before mounting For Sale.
- The user approved typography and persistent menu hints on 2026-11-18.
  These are applied to production React/CSS. The current applied scenes and
  verification are in `018-typography-applied.md`. Historical candidate
  screenshots remain under `.browser-check/typography-preview`.
  For Sale board copy is now applied. Records, errors and full rules remain
  in this phase's subsequent language steps.
- User requires copy review before application, screenshots plus file/line
  for each string, scenario links after application, and permission before the
  two Astra reviewers (omissions and language quality). Full system sentences
  use Chinese `。` or English `.`. Preserve user edits and avoid semicolons.
- The typography/menu stage is committed as 865a990, 7bab702 and d8b0668.
  For Sale's board-copy migration is now applied and awaiting visual review,
  followed by records/errors and rules.
  Obsolete typography candidate generators are retired. Historical images remain
  available, and applied browser checks remain in the typography directory.

This phase covers the complete For Sale experience. Board UI application is
the current step, awaiting applied visual review. The records, errors and rules
still retain their source wording.

## Review and implementation order

1. Review board and control copy in actual three-language screenshots. Include
   buying, waiting, a mandatory manual pass, selling, selecting and submitting a
   property, spectators, six-player layouts and final rankings. Review the
   matching labels used by assistive technology.
2. Review the nine player-facing rule errors and nine categories of public
   game records. Use real numeric amounts and lists of players as parameters.
   Extend the message protocol to support this game's records and keep saved
   older payloads readable. Check that choosing a property never exposes its
   identity before all players submit.
3. Review the complete six-chapter rulebook and its credits and English PDF
   label in both GameMenu and the in-game reader. Align its terms with the
   approved board and controls.
4. Apply approved copy through normal entry points. Verify that language
   switching preserves the bid, selected property, pending action and panel
   state. Verify players using different languages in the same room and
   spectator views. Run tests, lint, build and browser checks. After the user's
   visual review, ask before starting the omission and copy reviewers.

## Original source map before board migration

| Surface | Current source |
| --- | --- |
| Card faces and card labels | `games/for-sale/frontend/Board.jsx:40` |
| Player status and card counts | `games/for-sale/frontend/Board.jsx:109` |
| Public offers and high bid | `games/for-sale/frontend/Board.jsx:160` |
| Secret submission slots | `games/for-sale/frontend/Board.jsx:219` |
| Bid stepper and buying controls | `games/for-sale/frontend/Board.jsx:255` |
| Property selection and submission | `games/for-sale/frontend/Board.jsx:312` |
| Final rankings and shared winners | `games/for-sale/frontend/Board.jsx:336` |
| Waiting, personal assets and spectator state | `games/for-sale/frontend/Board.jsx:636` |
| Monetary display | `games/for-sale/frontend/model.js:14` |
| Player-facing rule errors and setup diagnostics | `games/for-sale/shared/constants.js:24` |
| Game-start record and action dispatch | `games/for-sale/backend/engine.js:46` |
| Buying records and validation | `games/for-sale/backend/buying.js:7` |
| Selling records and secret submissions | `games/for-sale/backend/selling.js:7` |
| Final scoring and tied winners | `games/for-sale/backend/scoring.js:26` |
| Per-viewer privacy projection | `games/for-sale/backend/visibility.js:3` |
| Full rules, examples and credits | `games/for-sale/shared/rules.js:1` |
| Already translated keyboard guide | `games/for-sale/frontend/KeyBindingsContent.jsx:4` |

The keyboard guide's references to the Bid, Pass and Play Card controls must
follow the approved button labels in each language. Its shortcut behavior and
existing action/condition structure continue to apply.

The nine public record categories are game started, properties revealed, bid,
pass with refund and payment, auction winner, selling phase started, checks
revealed, selling-round results, and final winner or tied winners. The two
initialization diagnostics are distinct from the nine player-facing action
errors.

## Reviewed board terminology

| Concept | zh-CN | zh-TW | en |
| --- | --- | --- | --- |
| Property / House | 房产 | 房產 | Property |
| Check | 支票 | 支票 | Check |
| Bills balance | 现金 | 現金 | Bills |
| Bid | 加价 | 加價 | Bid |
| Pass | 退出 | 退出 | Pass |
| Play Card | 提交房产 | 提交房產 | Play Card |

The still-unmigrated Simplified Chinese rulebook calls Bills “账单”. The approved
board uses “现金 / 現金” for the spending balance. Each Bill still represents
$1,000. The personal area uses “你的资产 / 你的資產”, covering cash, property
cards and checks. The full rules will align these terms in their later review.

Board copy and its literal English source are listed in
`platform/web/i18n-review/for-sale/copy-draft.json`. Historical draft screenshots
and original line references are under `.browser-check/for-sale-draft`.
The candidate-only transformer and generator were retired after application.
The original review included 68 board copy entries and 39 screenshots across
13 states. Each entry has draft-language lines and current source locations.
Each state links to its real scenario with language and seat parameters.
Special states include instructions for selecting a card, closing rankings,
waiting for acknowledgements or simulating the preparation branch.

The follow-up preview anchors the self badge by its center on the avatar ring,
removes the repeated Bidding phrase from buying statuses, shortens the deck
count to “牌库 · N / 牌庫 · N / Deck · N”, and shows the highest bidder's name
without a visual prefix. The bidder uses the existing 16px / 750 emphasis and
color. Font changes are reserved for the typography discussion. The full
accessible bid description still identifies the bidder. The user chose the
existing left-aligned navigation title. Layouts are checked at 320px, 390px
and 1440px in all three languages.

Scene 13 forces the board's missing-data fallback. The guard checks whether
the displayed state exists and whether the viewer selector returns pending.
The selector returns pending for a missing players collection or identity.
The normal application initializes identity before React, and the game route
requires initial state before mounting the board. A normal initialized For Sale
state includes players. This scene is a defensive fallback preview, and does
not represent the usual module-download or reconnect flow.

## Historical typography discussion, superseded by 018 and 019

The user chose native system fonts and lightweight loading, with a consistent
hierarchy across English, Simplified Chinese and Traditional Chinese. This
direction does not add downloadable font assets. Glyphs may vary by platform.
Language-specific font fallbacks and measured optical adjustments remain part
of the design. Individual games retain their themes and intentional emphasis.

The gallery includes a three-language specimen with size and weight controls.
The current browser measurements use Segoe UI for English, Microsoft YaHei for
Simplified Chinese, and Microsoft JhengHei for Traditional Chinese.

The proposed process is to choose language/platform font stacks, define roles
for headings, body, controls, status and numeric emphasis, check the available
font weights, and then verify line height, density and alignment in the three
languages. These are discussion inputs, not a new applied typography system.

The following role values are a discussion baseline, not approved CSS changes.
The existing shared rules reader keeps its documented 15px body baseline.

| Role | Proposed baseline | Example |
| --- | --- | --- |
| Section heading | 18px / 700 / 1.35 line height | Buying phase |
| General UI body | 14px / 400 / 1.5 | Waiting explanation |
| Rules body | Existing 15px, regular weight | Rule paragraphs |
| Control label | 14px / 600–700 / 1.4 | Bid or submit property |
| Secondary metadata | 12–13px / 400–600 / 1.4 | Deck count |
| Game-specific emphasis | Preserve the reviewed game styling | Highest bidder and amount |

Start with the same role values in all three languages, then compare actual
fonts and screens. Any script-specific adjustment needs a visual reason and
user review. A requested CSS weight such as 600 does not guarantee that every
system font has a distinct 600 face. Input controls retain the documented
mobile 16px requirement. Compact card numerals and badges need separate
game-specific checks rather than automatic application of the body scale.

Sources include [Fluent typography](https://fluent2.microsoft.design/typography)
and [Spectrum internationalization](https://spectrum.adobe.com/foundations/inclusivity/internationalization).
Game-generated history and the full rulebook will have their own review
screenshots in the following steps of this phase.

The user requested a visual comparison before deciding on typography values.
The isolated preview in `platform/web/i18n-review/typography/` compares twelve
representative scenes in three languages at 390px and 1440px. It includes the
lobby, menu, Room fixture, settings, rules, members, keybindings, chat, For Sale
buying and selling, High Society, and No Thanks. The live page offers an instant
current/candidate toggle. Both versions use the same state and For Sale copy
draft. The menu follow-up moves its blank-field instructions below each input
and uses short example placeholders in the candidate. Source locations and computed metrics accompany
the screenshots. This is a limited comparison, not a site-wide migration or
approval of the candidate values. Instructions are in `DEV_SCENARIOS.md`.

Verification on Windows Chrome produced 72 current/candidate pairs and nine
additional 320px captures, for 153 screenshots. The browser checks preserve
rendered content, check horizontal overflow, retain the 15px rules body and
For Sale bidder emphasis, and verify six live-toggle cases preserve the typed
nickname. Browser page errors are empty. The original For Sale draft generator
still produces 39 state screenshots and 68 source-indexed entries after its
transformer was extracted for reuse. All 2,886 tests across 185 files and
zero-warning frontend lint pass. Other operating systems and physical mobile
font rendering have not been verified. No production typography was changed.

The follow-up corrects inconsistent metric sampling. Buying previously sampled
the player status, while selling sampled the action heading. Both now sample
the player status, which is 13px / 600 in either candidate phase. The action
heading is 12px / 600 in both phases. Gallery captions identify the selector.

At 320px the English instruction placeholders are clipped in both the current
14px input and the 16px candidate. Document-level overflow checks missed this
internal clipping. The candidate now shows the existing instructions as visible,
wrapping helper text and uses short localized examples from `menu-hints.json`.
Helpers are associated through `aria-describedby` and persist after typing.
The browser check additionally measures placeholder text against the actual
input content width at 320px, 390px and 1440px in all three locales. The gallery
includes three narrow before/after pairs and exact copy source lines. This is
a preview proposal awaiting review, not an applied GameMenu change.

The persistent-hint approach follows the guidance to keep instructions outside
placeholder text in the [GOV.UK text input guidance](https://design-system.service.gov.uk/components/text-input/).
The optional short examples inside the inputs are this project's preview choice.
