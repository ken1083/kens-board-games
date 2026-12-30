# High Society dev notes

Scenarios live in `games/high-society/frontend/devScenarios.js`; the list is at `/dev?game=high-society`.
General rules: [Dev scenarios guide](../dev-scenarios.md). Design and wiring: [UI_DESIGN.md](../../games/high-society/UI_DESIGN.md).

## Start here

| Task | URL |
|---|---|
| Five-player table, playable | `/dev/high-society/five-player-tableau?mode=live&seat=0` |
| Same table, spectator | `/dev/high-society/five-player-tableau?mode=view&seat=spectator` |
| Mixed public states (normal / reverse) | `/dev/high-society/mixed-normal`, `mixed-reverse` (view, animate, live) |
| Crowded table (5 cards, 7 bid chips, one player) | `/dev/high-society/crowded-tableau` |
| Live auto-popup of rankings | `/dev/high-society/three-green?mode=live&seat=0` (bid chip 4; bots cast out; fourth green card ends the game) |
| Final rankings | `/dev/high-society/ended-five-player?mode=view&seat=0` (or `seat=spectator`) |
| Other languages | add `locale=en`, `zh-TW` or `zh-CN` to any URL |

## What to check

**Table layout** (320-2560px)
- `opening` shows all 11 chips. The dock stacks chips over actions until the wallet (524px) and actions (320px) both fit side by side, around 950px. Check 949/950 and 1279/1280/1281; expanding the Hub at 1280px puts the dock back to stacked.
- Chip grid: 44px targets, 4px gap, 35px artwork. Action area max 520px. Table max 1120px, centred after the Hub. Small public cards grow continuously from 24px to 38px.
- Identity cards use a `3fr / 2fr` split (60/40) next to public bid chips: always side by side, each wraps, no overlap, no local scroll in the player area. Player names are the one exception (horizontal thin scrollbar, keyboard focusable).
- The lot area reserves a proportional card column and centres its content. Cards are never pinned to the left edge.
- No breakpoint-only size jumps: check 359/360, 479/480 and heights 699/700/701px. `mixed-normal` rows are about 72-76px at 320-479px. Content that does not fit wraps naturally.
- Use `mixed-normal` at 320/600/950/1440/2560px to check content centring. Also 480x844, 600x844, 667x375, 767x390 with `faux-pas-lowest` and `three-green`.
- `empty-wallet` and `committed-empty-wallet` (can take back a $3,000 bid) keep a chip row of at least 44px.
- Dock keeps disabled buttons when it is not your turn, after cast-out and when others discard; no extra waiting text. Spectators have no player actions.

**Copy**
- Header "cards left N"; wallet "You have $N"; amounts like `$18,000` (engine value 3 means $3,000). Bid button: choose-chips prompt when nothing is selected, bid with amount when selected. Cast-out shows the refund (`$0` or the round refund).
- Long names in `mixed-normal` wrap with no local scroll. Check 320 and 359px, landscape, desktop.

**Rules and edge cases**
- `faux-pas-one`, `faux-pas-many`, `faux-pas-last-green` (1 / 6 / 7 cards): auto-discard the lowest, keep other status cards, end the game immediately after settlement. Also `faux-pas-pending`, `faux-pas-voided`, `faux-pas-lowest`, `reverse-faux-pas`, `reverse-passe`, `reverse-scandale`.
- Endings: `ended-winner`, `ended-poorest-tie`, `ended-tied-winners`, `ended-all-cast-out`, `ended-tie-cash` (same worth, $81,000 beats $58,000), `ended-tie-highest-luxury` (worth 6, cash $74,000 equal, highest single card 3 beats 2), `ended-tie-no-luxury` (shows `No Luxury cards` for the player without one). Rankings and winner must agree; cast-out players are not compared. "Highest single card" appears only under names in the highest-luxury tie. Check 320px, short landscape, desktop, spectator, dark mode and long names.
- Rankings open automatically at game end. Close with the button, Esc or backdrop; reopen from "view rankings"; focus returns to that entry. Check short landscape scrolling.

**Safari and WebKit assets**
- Cards have a 5:7 outer ratio. Public bid chips are 22x22px with an 18x18px inner ring; wallet chips 35x35px. Check the inner ring is a circle (older WebKit stretched percentage-height rings into ovals). The central lot has explicit width and height matching the size variables and never shrinks to a sliver.
- Use `long-bid-combinations` (3p) and `mixed-normal?mode=view&seat=spectator` (5p) in WebKit and Chrome at 320, 390, 844 landscape and desktop. WebKit desktop emulation is not a real iPhone Safari check.

**Rules reader and languages**
- Rules: `/high-society?locale=zh-TW` (menu) or `/dev/high-society/opening?mode=view&seat=0&locale=en` (in-game). Both use the same seven chapters and link to Osprey's own PDF. In the menu, select a chapter, press `S` for settings and switch language; first Esc closes settings and keeps the chapter, second Esc after returning to rules clears the selection.
- `committed-bid?mode=view&seat=0&locale=en`: select a chip, switch language, check chip selection and amount. `mixed-normal?mode=view&seat=spectator&locale=zh-TW`: spectator sees only the public table. The three reverse-auction scenarios show card faces and effects.

## Browser checks

| Script | Covers | Run |
|---|---|---|
| `games/high-society/frontend/keyboard.browser-check.mjs` | Bid and cast-out, Space select, Enter not casting out, Esc not taking back a bid, input, dialog, submit and offline guards, waiting, spectator and ranking entry; at 320x568 and 1440x900 | `node games/high-society/frontend/keyboard.browser-check.mjs`; `HIGH_SOCIETY_DEV_URL` (default `http://localhost:5173`) |

Live is also supported by `committed-bid`, `reverse-faux-pas` and `committed-empty-wallet`; passive bots only cast out.

## Gotchas and limits

- Seats: 3-5 players. Exact card-sequence and five-player display replays keep 3 or 5.
- The manual-discard variant and its C preview are removed (archive: [DISCARD_CHOICE_ARCHIVE.md](../../games/high-society/DISCARD_CHOICE_ARCHIVE.md)).
