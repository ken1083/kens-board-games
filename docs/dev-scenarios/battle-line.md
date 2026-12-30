# Battle Line dev notes

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

The scenario list lives at `/dev?game=battle-line` (source: `games/battle-line/frontend/devScenarios.js`).
It is a two-player game, so every scenario is fixed at 2 players. Use `seat=0`, `seat=1` or `seat=spectator`,
and add `locale=en`, `zh-CN` or `zh-TW` to switch language. Most fixtures are conserved-card static
states (70 unique cards), not full-match replays.

## Start here

| Task | URL |
|---|---|
| Classic keyboard turn and in-game rules panel | `/dev/battle-line/keyboard-classic?mode=view&seat=0&locale=en` |
| Dense Tactics board, palette, hand | `/dev/battle-line/dense-battlefield?mode=view&seat=0` |
| All seven guile cards, Live | `/dev/battle-line/tactics-lab?mode=live&seat=0` |
| Mud claim fails / succeeds, Live | `/dev/battle-line/mud-claim-blocked?mode=live&seat=0` / `mud-claim-valid` |
| Result dialog (winner) | `/dev/battle-line/endgame-winner?mode=view&seat=0` |
| Exhausted draw, spectator | `/dev/battle-line/endgame-draw?mode=view&seat=spectator` |
| Scout with a nine-card hand | `/dev/battle-line/scout-nine-cards?mode=view&seat=0&locale=en` |

The rules page opens from the lobby rules tab (`/battle-line?locale=zh-TW`) or the in-game rules panel.
Both show the same thirteen chapters. There is no rulebook link, because GMT hosts no
English PDF.

## What to check

**Keyboard.** Fixtures `keyboard-tactics`, `-classic`, `-claiming`, `-discard`, `-redeploy`, `-deserter`,
`-traitor`, `-scout-drawing` are single-phase states; Scout return/short-deck and endgame fixtures are reused.
- Space selects; Enter confirms the main action and focus stays on the chosen hand, flag, deck, discard
  or tactic target. A disabled confirm does not select or cancel the focused choice.
- Navigation and selection never submit; Escape clears previews but does not undo committed guile steps.
- Exactly one expected action is sent per confirm. Modifier, repeat and IME input is ignored; chat and
  panels take priority; waiting, spectator and finished views have no game controls.
- Mud Live confirms directly from the selected flag.

**Claims.** `mud-claim-blocked`: select flag 1 and confirm. Green 2/5/7/9 is flush 23; Black 1 can still
become flush 25 from unseen Black 6/8/10, so the claim fails, the flag stays open and chances go 3 to 2.
`mud-claim-valid`: Green 2/5/9/10 (flush 26) succeeds, chances stay 3. `morale-claim-proof`: Alexander
is deployed, Black 5 is publicly discarded; the opposing wedge Black 2/3/4 plus `Black 5（ALEXANDER）`
makes the flush-23 claim fail, and the chat message names only the printed morale card in parentheses.

**Tactics lab.** One Live midgame seed with Alexander, Fog, Mud, Scout, Redeploy, Deserter and Traitor in the
host's seven-card hand; each side owns one flag, two lanes are empty, the opponent pauses. Refresh makes a
new room, so each card can be tested alone. `redeploy-long-status` checks a long status line.

**Exhausted endings (Live).**
- `empty-hand-claim`: click End Turn; the bot plays a troop and ends; the empty host gets a private
  system notice and enters claiming (see the private chat record).
- `exhaustion-win`: discard the last card. Red has a complete Mud formation at flag 9, Blue three cards,
  so Red takes flag 9 and wins with five flags.
- `exhaustion-draw`: same discard with no complete formation; flag 9 stays open and the game is a draw.

**Result dialog (View).** `endgame-winner` (flag 4 empty), `endgame-fifth-flag` (flags 1-4 cover formation
rank, Fog totals, completion order and a morale card in a manual claim; flag 4's toggle shows three 7s;
flag 9 shows two four-card formations), `endgame-draw` (flag 9 open, three cards a side, flags 1-8 as in
fifth-flag), `endgame-claim-proof` (open flag 9 from Overview, switch the losing side between three played
cards and the four-card proof; only Green 4 has a dashed outline). Escape closes the dialog; the result
button or Enter on the board reopens it.

**Layout.**
- `dense-battlefield` (Tactics) and `endgame-winner` (Classic) at 320×568, 568×320 and 1440×900: light
  parchment palette, current-mode descriptions, no shell resize. Players and spectators both get
  Members / Settings / Keyboard.
- Hand tray: zero, one, seven and nine cards fill the same column at phone, tablet, landscape, dock and
  desktop sizes; an empty tray keeps one card row; arrow keys scroll to the ninth Scout card; no phantom
  card or keyboard stop.
- Classic single deck stays within 1 px of its section centre. In short viewports the playfield and side-dock
  hand scroll independently, and the main action and its guidance stay visible together. Try
  `scout-nine-cards` at 300×650 and 533×300.

**Spectators.** `dense-battlefield`, `scout-nine-cards`, `scout-eight-cards`, `endgame-winner` with
`seat=spectator`: a centred themed status in the action-slot area (decks left, text right; landscape
H<=600 px side dock: decks above text), no hand or controls, the winner banner kept. Hands and decks are
server-masked, including Scout returns and the finished view. Compare `seat=0` for the real hand tray.

## Browser checks

Start the dev server, set `BATTLE_LINE_DEV_URL` (default `http://127.0.0.1:5191`), then run
`node games/battle-line/frontend/<script>` from the repo root. Scripts use Playwright with Edge.

| Script | Covers | Notes |
|---|---|---|
| `keyboard.browser-check.mjs` | Classic and Tactics keyboard turns, deck, discard, claim, Scout, guile cards, input guards at 300×650, 568×320, 1440×900 | Applies captured actions to the real engine, injects only `getStateForPlayer` views |
| `mud-claim.browser-check.mjs` | Three Live claim fixtures, real chat message, 300/600/1440 px | Removes its own rooms |
| `tactics-lab.browser-check.mjs` | All seven card effects, draw/end-turn, refresh reset over real Socket.IO | `BATTLE_LINE_LOCALE` sets the locale |
| `winning-guile.browser-check.mjs` | A Redeploy or Traitor move that wins on flag 9 ends the game: result dialog shown, no controls left, for seats 0, 1 and spectator at 300×650, 1440×900 | Uses `tactics-lab` (zh-CN text) |
| `exhaustion.browser-check.mjs` | Recipient filtering, reconnect history, draw, private chat/dialogs at 300 and 1440 px | Removes its own rooms |
| `hand-tray.browser-check.mjs` | Hand tray fill and empty states at 20 sizes | Compares `endgame-draw` with an injected one-card view |
| `deck-centering.browser-check.mjs` | Deck centring and short-viewport scrolling | |
| `scout-action-label.browser-check.mjs` | Scout main action reads Return (nine/eight cards) or Draw (`scout-two-cards-left`), disabled until a choice | 390×844 |

More-menu coverage (Classic and Tactics in RoomPanel Settings) is in
`platform/web/src/components/game/more-menu.browser-check.mjs`; see [Catan](catan.md#browser-checks).

## Gotchas and limits

- Live fixtures need development bot sessions: `npm run dev` enables them; a manual server start needs
  `--enable-development-sessions`. Bots pause in these fixtures, and refresh resets the room.
- Frozen previews with engine injection do not verify real Socket.IO delivery; use the Live checks.
- All modes share the engine's exhaustion check; Classic boundary states are unit-tested, not normally reachable.
- Emulation does not replace physical-device or Safari checks.
- Review records: [feedback](../i18n/reviews/031-battle-line-feedback-applied.md),
  [deck exhaustion](../i18n/reviews/032-battle-line-exhaustion-review.md).

## Deferred

- Physical-device and Safari acceptance.
