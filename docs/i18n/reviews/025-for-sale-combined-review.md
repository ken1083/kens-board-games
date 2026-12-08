# For Sale combined localization review

The user authorized both reviewers for the [errors and public records](023-for-sale-feedback-applied.md)
and [full rules](024-for-sale-rules-applied.md) batches. The review used the
uncommitted bilingual worktree on top of `04b7804`. The Astra medium omission
review succeeded on retry after the initial usage-limit interruption. Astra low
reviewed 210 strings across zh-CN, zh-TW and en.

## Findings for user review

1. **Rules, all three languages.** The last bidder starts the next *buying*
   round if there is one. The engine enters selling after the final auction
   and clears `currentPlayerIndex`. Qualify the rule in all three languages.
   [简中](../../../platform/web/src/i18n/locales/zh-CN/for-sale.json#L142) /
   [繁中](../../../platform/web/src/i18n/locales/zh-TW/for-sale.json#L142) /
   [EN](../../../platform/web/src/i18n/locales/en/for-sale.json#L142).
2. **Rules, Traditional Chinese brief.** Replace `再秘密出售房產換取支票`
   with `再秘密選擇要賣出的房產，換取支票`. The property choice is private
   until all players submit, then the sale is public. The proposed spelling
   matches the existing Traditional Chinese board and rules.
   [繁中](../../../platform/web/src/i18n/locales/zh-TW/for-sale.json#L109).
3. **Legacy record rendering.** For Sale fallback system text can turn a
   literal nickname such as `Lee{{wood}}` into an inline Catan icon. Typed
   records preserve the nickname. Render For Sale fallback text literally.
   [ChatPanel](../../../platform/web/src/components/game/ChatPanel.jsx#L185).
4. **Invalid check values.** The record validator accepts a $1,000 check in
   reveals and sale rows. The deck contains $0 and $2,000–$15,000 checks.
   Validate check denominations separately from cash amounts so such
   malformed records take the existing text fallback.
   [Shared record validator](../../../games/for-sale/shared/feedback.js#L57).
5. **Optional refund wording.** Use `收回 {{refund}}` in both Chinese
   locales so the player is clearly receiving the refund.
   [简中](../../../platform/web/src/i18n/locales/zh-CN/for-sale.json#L96) /
   [繁中](../../../platform/web/src/i18n/locales/zh-TW/for-sale.json#L96).

## Evidence

The omission reviewer ran local Chrome checks for six rules panels across
the game menu and spectator view, covering locale changes, chapter selection
and the actual PDF response. All nine errors and ten record variants rendered
and retained their nodes across locale switches in 57 feedback checks.
Plain, malformed and unknown record fallbacks were exercised
with isolated inbound fixtures. A live local room verified that partial
submissions stayed private and that restart and repeated rejoin preserved
the expected history without duplicate records. The two edge cases above
were reproduced with inbound records in the existing dev scenario. The
independent live run stopped at restart and rejoin. The reviewer checked
final sale resolution through source and existing tests.

The wording reviewer inspected the catalogs and existing rendered screenshots.
The coordinator confirmed the round and refund behavior in the engine and
ran 37 focused tests across six files. Browser evidence lives in
`.browser-check/for-sale-combined-review/omissions/`.

## User decisions and applied fixes

The user kept the next-round wording in item 1 and approved items 2–5.
The revised Traditional Chinese introduction clarifies that players choose
the property secretly. Menu and in-game readers use the same text. Real
Chrome captures at 300px and 390px show no increase in lines. At those widths
the menu needs three and two lines, and the in-game reader needs three and
two lines. Before/after captures live in `.browser-check/for-sale-combined-review/`.
Both Chinese refund entries now say `收回`.

For Sale fallback system records display the server's text literally. Other
games retain their existing inline glyph interpretation. The check deck and
public-record validator share `CHECK_VALUES`, which rejects impossible face
values in reveal and sale rows while keeping valid cash amounts. The local
inbound review fixture now shows the exact nickname and plain fallback for
the invalid check. Evidence is in the `fixes-browser` subdirectory.

The full suite passed 2,932 tests across 191 files. Frontend lint, production
build and the rules and feedback browser runs passed. The user requested the
worked example for lesson 052. The shared contract test now rejects a $1,000
sale-row check while accepting a $1,000 cash refund. The focused tests passed.
