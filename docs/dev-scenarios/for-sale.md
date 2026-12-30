# For Sale dev notes

Scenarios live in `games/for-sale/frontend/devScenarios.js`; the list is at `/dev?game=for-sale`.
General rules: [Dev scenarios guide](../dev-scenarios.md).

## Start here

| Task | URL |
|---|---|
| Ten-card hand, live submit | `/dev/for-sale/full-hand?mode=live&seat=0` |
| Six players selling (6 checks, 6 slots, long names) | `/dev/for-sale/six-player-selling?mode=view&seat=0` |
| Buying at 4 / 5 / 6 players | `/dev/for-sale/4-player-buying`, `5-player-buying`, `6-player-buying` |
| Bid control, live | `/dev/for-sale/opening-bid?mode=live&seat=0` |
| Penniless starter must Pass | `/dev/for-sale/manual-pass?mode=live&seat=0` |
| Public view only | `/dev/for-sale/selling-partial?mode=view&seat=spectator` |
| Final rankings | `/dev/for-sale/game-over?mode=view&seat=0` |
| Other languages | add `locale=en`, `zh-TW` or `zh-CN` to any URL |

## What to check

**Layout** (all fixtures replay the real engine; the drift test covers them)
- Player intel uses an auto-fit grid with 100px columns. It wraps; the player strip never scrolls as a whole.
- Up to 768px (both orientations): compact names, spacing and line height; 48px count rings. The public card tray is 95% wide with 14/12/16px top/side/bottom padding. Check 768/769px.
- 769-1279px: names and spacing grow gradually. Counts show `P/C` when one player's content width is under 144px, otherwise full labels.
- At 1280px with six players, check chat expanded (`P/C`) and collapsed (full labels); 1440px and wider uses full labels. Rings stay 48px. The dock stacks or sits beside the table at 1024px.
- From 768px the hand is always one row of ten columns (58-62px cards, about 53px at 1280px with chat open). Public cards and card slots grow smoothly between 1000px and about 1400px of height. At every width, spare height is shared between the areas; none of them stretches. Drag the width and the height with `full-hand`; the only visible switches are 768, 1024 and 1280px. Repeat with `six-player-selling` and `6-player-buying`. Content may still scroll vertically.
- Layout scope and tested sizes: [RESPONSIVE_UI.md](../../games/for-sale/RESPONSIVE_UI.md).

**Bidding and passing**
- `opening-bid` (live): change the bid from `$1,000` to `$2,000` and submit. The server deducts two Bills ($2,000). The action still sends `amount: 2`. Bots pause.
- `manual-pass` (live): you start the next round with no money. Bid is disabled, Pass is enabled, nothing advances until you click Pass. System chat must not say why you passed. `view` shows the seeded state; `animate` replays the auction.
- `full-hand` (live) also supports property submission.

**Spectator**
- `seat=spectator` shows public checks and card backs, with no hand, bid or pass controls.

**Keyboard** (full list: [For Sale keyboard controls](../../games/for-sale/README.md#keyboard-controls-implemented))
- `opening-bid`: `+`/`-` edit the amount; Enter from game content, `+`/`-` or Pass submits Bid. Check balance and chat.
- `manual-pass`: Enter on Pass does nothing (Bid is disabled). Space on Pass and `P` pass.
- `full-hand`: arrows move focus without selecting; Space selects; Esc clears only the unsubmitted selection; Enter submits once. Select card A, focus card B, press Enter: A is submitted. Submitted hands stay disabled.
- `game-over`: close rankings, blur the button, press Enter to reopen. Enter and Space work on a focused View Rankings. Test with `seat=0` and `seat=spectator`.
- More -> shortcuts guide: Tab/Shift+Tab stay inside, Esc returns focus, scrolling is local. Sizes: 320x568, 390x844, 844x390, 1440x900.
- Enter in chat or on More keeps its own behaviour. Typing in chat or opening a menu or dialog suspends gameplay shortcuts.

**Rules and languages**
- Rules open from `/for-sale?locale=en` (menu) or `/dev/for-sale/full-hand?mode=view&seat=0&locale=en` (in-game).
- Review records: [board](../i18n/reviews/020-for-sale-board-applied.md), [errors and records](../i18n/reviews/023-for-sale-feedback-applied.md), [rules](../i18n/reviews/024-for-sale-rules-applied.md), [combined](../i18n/reviews/025-for-sale-combined-review.md); batch list in the [inventory](../i18n/inventory.md).

## Browser checks

| Script | Covers | Run |
|---|---|---|
| `games/for-sale/frontend/keyboard.browser-check.mjs` | Real-socket keyboard flows at 390x844, 844x390, 1440x900; 300px guide, spectator and rankings | `node games/for-sale/frontend/keyboard.browser-check.mjs`; `FOR_SALE_DEV_URL` (default `http://localhost:5173`), `FOR_SALE_KEY_OUTPUT` (default `.browser-check/for-sale-keyboard`) |
| `platform/web/src/lib/dev/scenario-rosters.browser-check.mjs` | Player-count ranges for all games | See the main guide; `ROSTER_GAMES=for-sale` |

## Gotchas and limits

- Hand Bills, bid controls and labels show dollars; the engine amount is in Bills.
- Roster: 3-6 players. `4-`, `5-` and `6-player-buying`, `six-player-selling` and `members-many` (20 members) keep their counts. Display boards are View-only.
