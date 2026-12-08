# For Sale errors and public records applied

Worktree: `D:/OnlineGames/.worktrees/bilingual-i18n`.
The user approved the copy in record 022 and retained “The buying phase is
complete.”. The user also clarified the default workflow: save before images,
apply directly, then review the real three-language result. That convention is
now recorded in `docs/copy-style.md`.

## Implemented scope

Nine engine rejections now retain their legacy English text and include stable
For Sale error codes. The shared handler forwards those codes, and useGameState
stores a translation descriptor only for recognized codes belonging to For Sale.
Other games and unknown codes retain their existing fallback.

Public records cover game start, public properties, bids, passing/refund/payment,
auction awards, selling start, public checks, sale results and sole/tied winners.
New engine log entries use `{text, message:{code,params}}`. Old string log entries
remain valid. There is no English-sentence parser and no parallel log array.
Amounts are numeric $1,000 units and names remain literal data. Shared validation
strips unexpected fields, bounds/copies arrays, and rejects malformed records.

The server delivers typed records through the existing history path. Start and
restart now publish the two initial records once. Restart keeps its original
separator before the new records. Rejoining reads the same record IDs instead
of republishing initial messages. A secret property submission alone emits no
public value record. The complete sale is published only after all submissions.

ChatPanel uses the approved `for-sale.json` record templates at render time.
`forSaleCopy.js` formats money, lists and sale rows, reusing the established
name-list formatter. Legacy and malformed/unknown records retain their text
fallback. The user's existing ChatPanel formatting was preserved by localized
hunks against a recovery copy. It remains separate from feature staging.

The two initialization diagnostics remain server-side and continue using the
already translated generic start-failure response. Full rules are tracked in
the subsequent [rule localization record](024-for-sale-rules-applied.md).
No new dependency, game rule, event name, identity or privacy projection changed.

## Browser evidence

[The applied comparison gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-feedback-applied/index.html)
preserves 57 before images and presents 57 actual applied images, plus six 300px
captures. It indexes all 60 new template locations from the production JSON AST
and supplies resizable links for nineteen states in each language.

The isolated `feedbackScene` links use inbound fixtures. Error samples come from
the real engine. Public-record samples use the validated wire descriptor with
the old text fallback. No candidate text is substituted into the applied DOM.
Six checks retain the same toast/message DOM node while changing the locale.

Separate Live tests use the real local server and Socket.IO in all three
languages. They verify initial records, actual coded bid rejection, an actual
successful bid, and a rejoin without duplicate message IDs. They also submit one
secret card without producing a public result. An explicitly marked dev seed
then prepares the last-submission boundary, after which a real GAME_ACTION
resolves the sale and publishes the sale/winner records. Test rooms are removed
after successful checks. These are local synthetic viewports, not physical
devices or external-network tests.

The old draft-rendering scripts are retired. The approved catalog remains as
review provenance and fixture metadata. Before screenshots and recovery copies
remain under `.browser-check`, outside production imports.

## Verification and review gate

Focused contract, engine, formatter, history and handler tests pass. The user
delegated lesson 050, whose test preserves “Lee、Jr 和 June” in the Traditional
Chinese tied-winner sentence. Browser output reports 63 screenshots, six locale
retention checks and no page errors. The separate Live run reports six successful
checks and no page errors.

Full verification passes: 2,926 tests across 189 files, zero-warning frontend
lint, production build and `git diff --check`. The accepted chunk-size advisory
remains. The first suite run exposed an old ChatPanel behavior harness that
fully mocked React without the new locale context. Adding that context to the
existing Chinese test harness restored its twelve tests, and the full rerun
passes. The initial failure log is retained separately from the final log.

A comparison against recovery copies confirms all preexisting board strings and
the user's ChatPanel formatting are preserved. Only the authorized localization
hunks were added to that user-edited file. When committing, stage those hunks
separately instead of including the unrelated formatting.

The user accepted the applied screens and asked
to proceed to the next copy phase first. After accepting the revised full-rule
screens on 2026-11-20, the user authorized combined reviews for these two batches.
Astra medium checks omissions/integration and Astra low checks every new
three-language string. The [combined review](025-for-sale-combined-review.md)
records the resulting fixes and verification.
