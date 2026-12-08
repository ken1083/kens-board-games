# For Sale full rules applied

Worktree: `D:/OnlineGames/.worktrees/bilingual-i18n`.
This follows the applied errors/public-record batch in [record 023](023-for-sale-feedback-applied.md).
The user requested the next copy phase first and delegated lesson 051.

## Implemented scope

Both GameMenu and the in-game rule reader use all six localized chapters:
cards, setup, buying, selling, scoring and visibility. Introductory text,
directory labels, headings, paragraphs, lists, nested notes, paired callouts,
examples, source credit and edition/language PDF label are included.
There are 49 strings per locale, 147 entries across zh-CN / zh-TW / en.

`games/for-sale/shared/rules.js` now owns stable chapter IDs, order, emoji and
the original PDF filename. The text lives under `rules` in each language's
`for-sale.json`. `localizeGameRules` combines these into the existing reader
format without mutating its input. Board passes the current locale and retains
the original asset href. GameMenu uses the same adapter. The metadata brief
also uses this catalog, and the superseded EN/TW briefs in `games.json` were
removed. The older source-location tool now follows the actual catalog.

Chinese terminology matches the applied board: 现金 / 現金, 加价 / 加價,
退出, 提交房产 / 提交房產 and 观战者 / 觀戰者. EN uses the existing
Property, check, bill, Bid and Pass terms. CN now clarifies the refund rounding
unit and the secrecy of choosing a property, without adding a rule. TW uses
natural local phrasing. Public card counts are stated alongside private values.

All numeric mechanics are retained: initial cash, round counts, the four-player
deck removals, bids, refunds, matching ranks, wealth and tie-breaking. No engine,
socket event, privacy projection or PDF content changed in this rule batch.
The PDF remains the original English document, rather than a translated PDF.

## Applied comparison

[Open the actual comparison gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-rules-applied/index.html).
It retains 26 original Chinese screenshots shared as the before baseline:
all languages showed that same Chinese rule text before this change. It adds
82 actual three-language chapter/intro/source screenshots and 12 width captures.
Long chapters use overlapping scroll captures rather than shrinking their text.
Every entry includes its current catalog key, file and exact line.

Each chapter links to the real menu or existing frozen full-hand scenario.
A review-only helper opens the existing rule UI and selects the chapter, so
the user can resize it. It does not replace content or styles. These helpers
are loaded only by the isolated review server, outside the production build.

The main browser run reports 18 checks and no page errors: six chapters,
working original-PDF responses, same-node selected-chapter locale changes,
and 300px / 1440px widths without page overflow. Six additional state checks
cover the direct buying-chapter links, open directory and selected chapter,
scroll not resetting to the top, and preservation of a selected hand card.
Text can reflow between languages, so identical pixel positions are not required.
These are local synthetic Chrome viewports, not physical-device acceptance.

## Verification and remaining gate

Lesson 051 uses the real English adapter/catalog and checks the unchanged
PDF file/href and original input object. The user requested the worked example,
so no exercise code remains reserved. Five new focused rule tests passed,
alongside existing Catan, menu and Board tests (72 tests total).

The first full run found an obsolete source-index assumption that every game's
Chinese brief lived in `shared/rules.js`. The tool and its existing location
test now follow the For Sale JSON catalog. Its focused rerun passes.
The final full run passes 2,931 tests across 191 files. Frontend lint reports
zero warnings, production build succeeds, and `git diff --check` passes.
The previously accepted chunk-size advisory remains. Recovery comparisons
confirm existing catalog groups and the user's ChatPanel formatting are
preserved. Only the two obsolete For Sale game briefs were removed.
All 147 source lines and all 94 applied screenshots are verified. Gallery QA
confirms 48 scenario links, 120 unique before/after image responses and the
menu/game introduction/source links. Evidence lives in
`.browser-check/for-sale-rules-apply/` and `for-sale-rules-applied/`.

The user accepted the revised applied visual review and authorized the two
combined Astra reviews on 2026-11-20: omissions/source/browser at medium,
exhaustive three-language wording at low, covering this batch and record 023.
See the [combined review](025-for-sale-combined-review.md) for the user's
decisions and applied fixes.

## User copy review, 2026-11-20

The user accepted the revised applied screens. Visual review is complete.
The user then authorized the combined omission and wording reviews for records
023 and 024.

- Comparisons now use four columns: one current-before Chinese screen, then
  zh-CN / zh-TW / en. Previous applied screenshots were saved under
  `.browser-check/for-sale-rules-review-20261120/previous-applied` before editing.
- The shared title is now 规则书（PDF）/ 規則書（PDF）/ Rulebook (PDF), so
  other games with PDF links receive the same neutral wording. For Sale's
  subtitle identifies IELLO 2020 and English without repeating PDF or claiming
  it is the original edition. Its file and URL remain unchanged.
- CN setup now says 准备. The visibility note is one direct sentence explaining
  that others can infer assets from public auction and sale records. The
  semicolon seen in the initial before image belongs to the saved old Chinese
  baseline. The current three-language notes contain no semicolon.
- Menu and in-game chapter contents use the same catalog. The extra in-game
  captures verify layout and scrolling. Menu displays the same brief outside
  the reader rather than repeating it inside the chapter list.
- The source index now includes three shared PDF-title entries, bringing the
  total to 150 entries. Screenshot/source paths and resizable scenario links
  remain in the applied gallery. Follow-up logs live under
  `.browser-check/for-sale-rules-review-20261120/`.
- Follow-up verification passes: 2,931 tests / 191 files, zero-warning frontend
  lint, production build, 18 main browser checks, 15 shared PDF-title checks,
  all 150 source lines, and sixteen four-column comparisons. The gallery's
  119 distinct image URLs respond successfully. Catalog comparison confirms
  only the requested fields changed. The first full run had one High Society
  spectator-render test exceed the default five-second timeout, with no failed
  assertion. A full rerun using `--maxWorkers=1 --testTimeout=15000` passes
  without changing test or game code. The original log is retained separately.
