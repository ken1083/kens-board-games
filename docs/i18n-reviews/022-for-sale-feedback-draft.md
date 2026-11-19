# For Sale error and public-record copy draft

Historical approval record. The user accepted the copy, retaining “The buying
phase is complete.”, and asked to use applied before/after review by default.
See [the applied implementation](023-for-sale-feedback-applied.md). The old
draft renderer and generation command below are retired. Before images remain.

Worktree: `D:/OnlineGames/.worktrees/bilingual-i18n`.
The preceding board stage is committed as 644e030 and 04b7804. This document
describes a candidate for user review. It is not evidence that runtime error or
record localization has been implemented.

## Scope and review surface

The catalog contains nine player-facing engine errors and nine categories of
public records. The final-winner category has both a sole-winner and tied-winner
example, making nineteen rendered cases. The sale-results record includes a
heading and a reusable row template. Each candidate has Simplified Chinese,
Traditional Chinese and English wording, current source location, trigger and
sample parameters.

- Editable candidate catalog:
  `platform/web/i18n-review/for-sale-feedback/copy-draft.json`.
- [Before/candidate gallery with source lines and scenario links](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-feedback-draft/index.html).
- Reproduce with `node platform/web/i18n-review/for-sale-feedback/browser-draft.mjs`
  on the existing isolated port5194 review server. `FOR_SALE_DEV_URL` overrides
  that base URL.

`feedbackDraft=<id>&draftVersion=before|candidate` injects a fixed sample through
the existing development inbound channel. Errors use the existing toast flow.
Records use the existing ChatPanel. This works only in frozen view mode on the
isolated review server. The normal application entry does not import this draft.
These samples do not claim an actual operation occurred in the background board.
Language is chosen by the link. Runtime locale switching and historic replay are
implementation acceptance checks after wording approval.

The two initialization exceptions, INVALID_PLAYER_COUNT and INVALID_PLAYERS,
are developer diagnostics. The start handler catches them and sends the existing
translated `server_request_failed` response. Keep the diagnostics server-side.
Their current source and handling are listed in the gallery rather than adding
two technical player messages.

## Verified source behavior

The action flow is Board → shared event → game handler → dispatcher → engine.
The engine's rejection currently returns an English string. `gameHandlers.js`
emits it to the requesting socket, and useGameState forwards it to the existing
error toast. The newer shared failures already carry stable codes, and the
dialog translates descriptors when rendering. Extend that established pattern
for these game errors while retaining legacy string fallbacks.

For example, an internal BID amount of 3 represents $3,000. An amount of 1.5 is
invalid, an amount no higher than the current bid is rejected, and the affordable
total includes the player's already committed bid. Do not describe the submitted
amount as only the additional cash. A user with $2,000 remaining and $3,000
already committed can bid up to $5,000 in total.

On pass, refund is floor(bid / 2) in $1,000 units. For a $3,000 bid, refund is
$1,000 and $2,000 goes to the bank. The auction winner pays the full bid and
receives no refund. A successful property submission alone does not generate a
public card-value record. Sale results are published only after everyone submits.
Final ties require both equal total wealth and equal remaining cash.

Engine record strings currently enter `res.chatMessages` from the new slice of
`gameState.log`. Initialization creates “Game started.” and the first revealed
properties before that action slice exists. Neither initial entry is explicitly
sent to chat by the start handler. The implementation proposal includes delivering
these public initial records on start/restart, without duplicating later logs or
erasing the existing restart separator.

## Proposed implementation after approval

Keep the existing React/Vite/i18next stack and the project's descriptor pattern.
The browser owns language selection. The server validates actions and supplies
stable event codes with structured parameters. For example, a bid event carries
the name and amount rather than requiring the client to parse “Ken bid $3,000.”.
There is no need for a new localization library or per-language server state.

1. Add the approved `errors` and `records` entries to each locale's existing
   `for-sale.json`, preserving the rest of the reviewed board catalog.
2. Add stable game error identifiers and retain the existing English fallback.
   Forward only recognized descriptors through the existing hook/toast flow.
3. Add validated public record descriptors, preserving the legacy text field.
   Extend the shared message reader and chat rendering without rewriting unknown
   or old string-only history. Preserve history IDs, order, grouping and deduping.
4. Supply initial records and action records through the same history/broadcast
   path, including restart behavior. Store names as data, with winner names in
   an array. Reuse the existing Intl.ListFormat-based name formatting and Chinese
   conjunction spacing. Never recover player-name boundaries by splitting a
   translated sentence.
5. Verify real action rejections, successful bid/pass/sale/end flows, language
   changes while a toast is visible, history re-entry without duplicate records,
   legacy fallbacks, special names, zero refunds and final ties. Assert that
   no secret submission value appears before the sale is resolved. Provide
   actual three-language screenshots and resizable links after application.

The exact wire descriptor names remain implementation choices to settle with
the existing contracts. This draft does not change game rules, event names,
authoritative state, privacy projection or other games' copy. The full rulebook
follows this stage. The learning exercise will be reserved when this approved
copy moves into implementation, rather than asking for a production test against
an unapproved catalog.

## Current status

The draft is ready for user review. Browser verification produced 114
before/candidate screenshots across nineteen scenes and three languages, plus
six 300px captures of the long refund and sale-results records. All sixty
candidate templates have AST-derived file/line locations. The gallery check
verified all 120 image links and 57 candidate scene links. No captured page
exceptions or measured document overflow occurred. Each record example uses an
isolated preview history so untranslated development hints do not mix with it.

A direct real-engine check reproduced all nine error strings. In particular,
an action object without a string type reaches INVALID_ACTION, while an unknown
string type such as UNKNOWN reaches WRONG_PHASE in a normal phase. Malformed
outer payloads such as null or arrays are intercepted earlier by shared handlers.
This check did not claim network delivery of a localized rejection.

All 2,908 tests across 185 files, zero-warning frontend lint and the production
build pass. The existing accepted size advisory remains. Production catalogs,
engines, hook, shared contracts and the user-edited ChatPanel are unchanged.
No reviewers have been started and no commit has been requested for this draft.
Runtime localization, real localized action/history delivery, physical devices
and assistive-technology speech are not implemented or verified by this preview.
