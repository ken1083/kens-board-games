# For Sale dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Review-script notes by task

For applied full For Sale rules, use the port5194 review server below. Run
`node platform/web/i18n-review/for-sale-rules/browser-check.mjs`,
`node platform/web/i18n-review/for-sale-rules/browser-state.mjs`, then
`node platform/web/i18n-review/for-sale-rules/gallery.mjs` from the repository root.
The gallery is `/@fs/D:/OnlineGames/.browser-check/for-sale-rules-applied/index.html`.
It uses four columns: one before screenshot, then zh-CN / zh-TW / en, splitting
long sections into overlapping screenshots. For the 2026-11-20 follow-up,
set `FOR_SALE_RULES_BEFORE_DIR=.browser-check/for-sale-rules-review-20261120/previous-applied`
when generating the gallery to use this round's saved current baseline.
The default remains the initial shared Chinese baseline.
Each link adds `rulesChapter=<intro|cards|setup|buying|selling|scoring|visibility|source>`
to `/for-sale?locale=en` or `/dev/for-sale/full-hand?mode=view&seat=0&locale=en`.
The review-only helper opens the existing reader and selects that chapter. It
does not replace text or CSS. Resize those links to inspect the real layout.
Checks cover six chapters, PDF response, directory/selection retention, scroll
not resetting to the top, hand selection, and 300px / 1440px widths. Before
screenshots live in `.browser-check/for-sale-rules-before`. `--before` is only
for capturing the original checkout before implementation, not reconstructing it.
Scope and limits: `docs/i18n/reviews/024-for-sale-rules-applied.md`.

For applied For Sale errors and public records, use the existing isolated
port5194 review server and run
`node platform/web/i18n-review/for-sale-feedback/browser-applied.mjs`, then
`node platform/web/i18n-review/for-sale-feedback/browser-live.mjs`.
The current gallery is `/@fs/D:/OnlineGames/.browser-check/for-sale-feedback-applied/index.html`.
Links add `feedbackScene=<id>` to existing frozen view scenarios. Errors come
from the real engine and records use validated descriptors, with production
copy and components. These inbound fixtures do not claim actual background
actions. The Live check separately verifies real rejection/bid/history delivery
and uses an explicit dev seed before testing final-submission resolution.
Before screenshots remain under `.browser-check/for-sale-feedback-draft`.
The old draft renderer is retired. Scope and verification:
`docs/i18n/reviews/023-for-sale-feedback-applied.md`.

For the applied For Sale board copy, use the port5194 server below and run
`node platform/web/i18n-review/for-sale/browser-check.mjs` from the root.
The gallery is `/@fs/D:/OnlineGames/.browser-check/for-sale-applied/index.html`.
It uses production game dictionaries in thirteen existing states, checks locale
retention and ranks, and includes source lines and normal scenario links.
Pending and missing-data links use the isolated server's explicit
`boardReviewState=pending` / `boardReviewState=loading` fixtures. They force
those states without replacing copy and can be resized directly. Normal routes
and the production build do not include these overrides. The old candidate-only
board transformer/generator is retired.

## Browser verification workflow

For Sale layout checks use `/dev/for-sale/full-hand?mode=view&seat=0` for a
ten-card hand and `six-player-selling` for six checks, six submission slots
and long player names. `4-player-buying`, `5-player-buying` and
`6-player-buying` cover opening auctions at each capacity. These fixtures
initialize/replay the real engine and are covered by the For Sale drift tests.
Player intel uses an auto-fit grid in every viewport: it wraps when the next
100px player column does not fit, without scrolling the whole player strip.
At widths up to 768px, both portrait and landscape use compact player
names/spacing/line height and count labels with 48px rings. The public card tray
uses the user-adjusted 95% width and 14/12/16px top/side/bottom padding. Verify the
768/769px boundary, both orientations, horizontal scroll and unchanged card
and selling-slot styles. Selling slots and empty-hand states retain their
existing layout and breakpoints.
At 769–1279px, player names and spacing grow gradually. At all widths from
769px, counts use P/C when the individual player's content width is below
144px, otherwise full labels. At 1280px, verify six players with chat expanded
(P/C) and collapsed (full labels), then full labels at 1440px and wider.
Compare three and six players at 769px and six players at 900/1024/1279px;
check the 768/769 and 1279/1280 boundaries. Rings remain 48px, and the dock
keeps its 1024px stacked/side-by-side breakpoint.
At widths from 1280px, the public area grows with available height up to
520px; the dock follows the content and extra height remains as wood below.
Compare `buying-turn` at 1440x900/1400/2000 and `six-player-selling` at normal,
short and tall heights. Selling slots and card sizes remain unchanged;
content may still scroll vertically when it does not fit.
`opening-bid?mode=live&seat=0` lets you change the bid control from `$1,000` to
`$2,000` and submit, then verify that the server deducts two Bills ($2,000);
bots pause for inspection. Hand Bills, bid controls and labels use dollar
amounts; the action still sends `amount: 2`. `full-hand`
also supports live property submission. See
[For Sale current layout scope and dated verification](../../games/for-sale/RESPONSIVE_UI.md) for tested
sizes, menu/chat checks and the small-screen scroll fallback.

For Sale's `/dev/for-sale/manual-pass?mode=live&seat=0` replays a legal all-in
auction, leaving you as the penniless starter of the next round. Confirm that
Bid is disabled and Pass remains enabled, and that nothing advances until
you click Pass. Bots pause so you can inspect the normal `Passed` status and
property award; system chat must not disclose why you passed. `view` shows the
seeded state and `animate` replays the auction. Check desktop and mobile.
This scenario is covered by the existing For Sale anti-drift registration.

For Sale keyboard verification: in `opening-bid?mode=live&seat=0`, use `+`/`-`
to edit the amount and Enter from game content, +/- or Pass to submit Bid;
verify the authoritative balance and chat. In `manual-pass`, Enter while
focused on Pass must do nothing because Bid is disabled; Space on Pass and
`P` explicitly pass. In `full-hand?mode=live&seat=0`, arrows move hand focus
without selection, Space on a card selects, Esc clears only the unsubmitted
selection, and Enter submits exactly once. Select one card, focus another,
then confirm Enter submits the selected card, not the focused card.
Submitted hands remain disabled. More → 快捷键 opens the shipped guide on
desktop/mobile; verify Tab/Shift+Tab containment, Esc return focus and local
scrolling at 320×568, 390×844, 844×390 and 1440×900. Apply the same focus checks
to `game-over` rankings. For both `seat=0` and `seat=spectator`, close rankings,
blur the button, then press Enter to reopen directly. Focused View Rankings
must also work with Enter and Space. Test at 300×650, 844×390 and 1440×900;
Enter in chat or on More must retain its own behavior. Typing in chat or opening a menu/dialog must suspend
gameplay shortcuts. Run `node games/for-sale/frontend/keyboard.browser-check.mjs`
against the dev server (optionally set `FOR_SALE_DEV_URL`) for real socket
checks at 390×844, 844×390 and 1440×900, plus a 300px guide/spectator/rankings
check. See [the player/developer guide](../../games/for-sale/README.md#keyboard-controls-implemented).

## Existing scenarios (inventory reviewed 2026-09-24)

| Game | Scenarios |
|---|---|
| For Sale | `opening-bid` · `full-hand` · `six-player-selling` · `4-player-buying` · `5-player-buying` · `6-player-buying` · `manual-pass` · `resolution-motion` · `buying-turn` · `selling-partial` · `game-over` |
