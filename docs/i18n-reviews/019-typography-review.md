# Typography and menu hints review

The user accepted the applied screens and authorized both reviewers on
2026-11-18. Review was limited to the applied typography/menu scope documented
in [018](018-typography-applied.md), plus the inline English seating requirement.

## Requested punctuation change — applied

The English `seats.required`, `required_one`, `required_other` and
`feedback.seatsRequired` in `platform/web/src/i18n/locales/en/room.json:21`
and line 110 now omit the final period. These are compact inline status hints.
Simplified and Traditional Chinese already omit the period. The copy guide,
Room review catalog and numeric-feedback test now follow the same approved rule.

## Reviewer results

- `gpt-6.2-astra / medium`, omission and implementation review. Source inspection
  plus independent Windows Chrome simulations found one P3 CSS omission. All five
  shortcut notes were still 12px / 19.2px because a more-specific members-panel
  rule overrode the shared role. `members.css:178` now keeps paragraph sizing
  separate from notes, retaining the muted color. Independent rechecks at 300px
  English and 1024px Traditional Chinese confirmed 13px / 19.5px. No further
  confirmed implementation issue remained in scope.
- `gpt-6.2-astra / low`, three-language copy quality review. New menu examples,
  persistent hints and inline required-count wording passed. Two existing copy
  issues and three optional refinements were identified in rendered shared UI.

The raw reports are `.browser-check/typography-review/omissions.md` and `copy.md`.
No extra review agents were started. Untranslated game boards, game records,
errors and rulebooks were explicitly deferred rather than reported as new
font/menu regressions.

## Copy follow-ups — approved and applied on 2026-11-19

1. **Correct Traditional Chinese pass help**, `locales/zh-TW/shortcuts.json:159`.
   The previous text implied that passing always returns part of the bid. In the
   engine a $1,000 bid returns $0, as does passing without bidding. The applied
   wording ends with “並依規則計算退款” rather than promising a partial refund.
   English and Simplified Chinese retain their existing qualified wording.
2. **Unify the Simplified Chinese spectator term**, `locales/zh-CN/room.json:109`.
   The member-panel context now uses the already-approved “观战者” in place of “观众”.
   The same panel's list already uses “观战者”. Other languages stay unchanged.
3. **Seated/online count clarity**, `configuration.seatSummary` in `room.json`.
   The user accepted the Chinese candidate wording while retaining `·` as the
   separator. Chinese summaries now say that the online number is among those
   seated. English already uses `·` and retains its existing compact wording.
4. **Accepted bid-ceiling wording**, the two Chinese `shortcuts.json` files,
   `for-sale.raiseBid.detail`. The gallery offers a concise “最多加至出价上限”
   variant. The original is correct. This is a coordinator-edited alternative
   to the reviewer's optional proposal, not a game-rule correction.
5. **Traditional Chinese Tab detail**, `locales/zh-TW/shortcuts.json:179`.
   The user explicitly accepted the candidate after the coordinator checked
   the real focus behavior. The title states the action and the detail explains
   last-to-first wrapping inside the dialog. Browser checks in all three
   languages also confirm first-to-last wrapping with Shift + Tab.

All fifteen language/case combinations have before/after screenshots and exact
current production source lines in [the comparison gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/typography-review/index.html).
That gallery is the historical candidate comparison. The five accepted follow-ups
are now in production catalogs. The [latest applied gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/typography-review-applied/index.html)
contains fifteen actual language/case screenshots, three extra 300px count checks,
scenario links and exact source lines obtained from the current JSON syntax tree.
No candidate text injection is used for these eighteen applied images.

## Verification and limits

After the punctuation and CSS correction, all 2,888 tests across 185 files pass.
Frontend lint has zero warnings and the production build passes with the already
accepted chunk-size advisory. The applied browser runner produces 93 screenshots
and now checks the actual notes' 13px / 19.5px metrics. The proposal runner
produces 30 screenshots with no page errors and checks candidate text rendering.

Independent review covered source and live UI, including narrow and breakpoint
viewports, spectator membership, offline/full waiting-room states, language and
rule-tab changes with retained inputs, font inheritance and game-theme preservation.
Physical devices, screen readers and real room submission were not exercised.

Visual review and the requested two reviews are complete. All five copy follow-ups
were approved and applied on 2026-11-19, including the user's `·` separator choice.
Only the reviewed dictionary values and the owning copy/review records changed.
Related approved fixtures and member-panel terminology test assertions were
updated to match. Unrelated user edits were preserved. The user requested logical
commits and continuation on 2026-11-19. Obsolete typography candidate-only code
was retired, while historical screenshots and active applied runners remain.

The 2026-11-19 follow-up passes all 2,888 tests across 185 files, zero-warning
frontend lint and build. The new applied runner records eighteen screenshots,
checks the dot separator and actual rendered dictionary values, and verifies
Tab / Shift+Tab focus wrapping in all three locales. No browser page errors.
