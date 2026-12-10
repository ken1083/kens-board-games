# For Sale

This backend follows the classic rules in the
[IELLO 2020 English rulebook](https://iellogames.com/wp-content/uploads/2020/07/For-Sale_Rulebook_EN_V2.pdf).
Every Bill is worth $1,000; the engine stores money in Bill units, so `3`
means $3,000.

The Hand, bid stepper, valid bid range, highest bid and player bid status display
money as dollar amounts (3 means $3,000), alongside the Check total. Each step
changes the bid by $1,000; actions still use integer Bill units. For example,
a displayed $3,000 bid sends `amount: 3`. See [UI scope and verification](RESPONSIVE_UI.md).

System chat uses the same dollar format for bids, refunds, bank payments and
Checks. For example, a 3-Bill bid is announced as `Alice bid $3,000.` and a
zero refund as `Refunded $0`. House numbers remain ranks, such as `House 18`.

## Spectators

An unseated room member sees the public table, player status, face-down selling
submissions and final rankings. The Your Hand dock contains only a centered
"You are spectating" status; private hand details and Bid / Pass / Play Card are hidden.
At game over, the status remains centered and View Rankings uses the same
in-dock action area as the participant view.
Game shortcuts cannot submit actions. An unseated host can still restart or end
the game, and chat / rules remain available. The server rejects spectator game
actions before calling the engine. Preview with
`/dev/for-sale/selling-partial?mode=view&seat=spectator`.

Filtering happens on the server before sending game or room payloads. During
play, spectator payloads omit decks, Bills, property/check hands and unrevealed
submissions. Partial secret submissions produce no public log or system chat;
resolved sales, public auction history and final results remain visible.
2026-10-06 regression checks include real Socket updates, reconnect payloads
(including nested room state), and system chat through a complete selling round.

## Keyboard controls (implemented)

Open **More → 快捷键** for the in-game guide, on desktop or mobile.
The guide uses the shared `KeyBindingsList` / `KeyCaps`: action labels on the
left with conditions below them, and individual keycaps in a consistent right
column of 112–192px. Chords use `+`; alternative bindings use `/`.
For example, Shift + Tab has two keycaps, whereas Space / Enter offers two
choices. The For Sale paper palette is retained. See the [shared UI standard](../../docs/ui-ux.md#7-键盘与输入).

| Context | Key | Behavior |
| --- | --- | --- |
| Ordinary game content | `O` | Open the shared RoomPanel on Members; typing, modifiers and visible overlays block it |
| Buying, your turn | `=` / `+` | Increase the bid by $1,000 within the button limits; on US keyboards, `=` and Shift + `=` both work |
| Buying, your turn | `-` / `_` | Decrease the bid by $1,000 within the button limits; on US keyboards, `-` and Shift + `-` (underscore) both work |
| Buying, game content or action controls | `Enter` | Submit the current enabled Bid, including with focus on +/- or Pass; never substitute Pass when Bid is disabled |
| Buying, your turn | `P` | Explicitly Pass using the existing action |
| Selling, hand or ordinary game content | `←` / `→` | Move focus along the hand, revealing the target card without selecting it |
| Focused property button | `Space` | Select the property without submitting it |
| Selling, game content or action controls | `Enter` | Submit the selected property when Play Card is enabled, even with focus on a different property |
| Selling, before submission | `Esc` | Clear the local property selection |
| Game over, ordinary game content | `Enter` | Open rankings directly for players and spectators; focusing View Rankings first is unnecessary |
| Controls | `Tab` / `Shift+Tab` | Move focus; Space activates gameplay controls, while navigation and dialogs retain native Enter/Space |
| Rankings / shortcut guide | `Esc` | Close the current dialog and restore focus; Tab stays inside the dialog |

For example, focus Property 18 with the arrow keys, press Space to select it,
then press Enter to submit directly. Moving focus to Property 20 before Enter
still submits Property 18. Arrow navigation follows hand
order even when cards wrap into several visual rows. Game shortcuts pause while
typing, composing with an IME, opening a menu/dialog, holding Ctrl/Alt/Meta,
waiting for the server, or presenting resolution animations. Modified Shift
keys other than `+` / `_` and repeated keydowns do not activate shortcuts. Submitted
properties cannot be withdrawn. Keyboard use with physical mobile/tablet
keyboards still needs device testing.

Implementation: `frontend/keyboard-controls.js` activates the enabled DOM
buttons instead of duplicating bid or phase rules. `Board.jsx` registers and
removes one named keydown listener, reads busy refs before acting, and retains
the existing action payloads (`amount: 3`, `property: 18`). Native Space
activation owns selection; Enter prevents native gameplay-button activation
even when the main action is disabled, so it cannot accidentally select a card
or Pass. At game over, Enter from ordinary game content opens rankings before
the spectator gameplay lock is checked. View Rankings is a navigation control,
so its focused Enter/Space remains native. Inputs, other navigation controls
and visible dialogs still block the background shortcut. Shared `RankingDialog`
owns native focus, Escape and backdrop dismissal; content clicks and drags
across the backdrop boundary cannot close it. The More shortcut guide supplies `KeyBindingsContent`
to the shared `RoomPanel` alongside Members and the shared player-count Settings.
The common “快捷键何时暂停” section comes from `KeyBindingsNotes`, followed by
For Sale's Shift exceptions, phase/busy limits and selection example. Both dialogs use
native `showModal()` for background inertness, contain Tab navigation,
protects IME Escape, and restores visible focus on close. Engine validation
and hidden-state projection remain authoritative. Regression tests check
legal engine actions, budget/turn limits, input and overlay guards, selection
versus submission, and busy/submitted states. Browser checks use `opening-bid`,
`manual-pass`, `full-hand` and `game-over`; see [verification](RESPONSIVE_UI.md).
Run `node games/for-sale/frontend/keyboard.browser-check.mjs` against the dev
server (optionally set `FOR_SALE_DEV_URL`). It checks real socket actions,
selection versus focus, disabled Bid, native navigation, dialogs and inputs.

## Property artwork (implemented)

Property cards use `property-low-512.webp`, `property-mid-512.webp` and
`property-high-512.webp`: 512×683 derivatives of the original 1086×1448 PNGs,
resampled with Lanczos and encoded at WebP quality 90 / method 6. The three
files total 364,560 bytes versus 8,856,855 bytes for the PNGs (about 96% smaller).
This is an asset-size comparison, not a measured download-time improvement.

All original PNGs and pre-existing high-resolution WebPs remain intact in
`frontend/assets`; future asset maintenance must preserve them. Check and
card-back artwork retain their existing WebPs. Card layout, artwork placement,
number footers and resolution animations use the same components and styles.

## Classic mode (implemented)

Shuffle the 30 Houses numbered 1-30 (one of each) and the 30 Checks valued
$0 and $2,000 through $15,000 in $1,000 increments (two of each value).
There is no $1,000 Check. A House number determines its rank when selling;
it is not a dollar amount. A $0 Check adds nothing to the final score.

| Players | Bills each | Cards removed from each deck | Houses/Checks revealed per round | Rounds per phase |
| ---: | ---: | ---: | ---: | ---: |
| 3 | 28 | 0 | 3 | 10 |
| 4 | 21 | 2 | 4 | 7 |
| 5 | 16 | 0 | 5 | 6 |
| 6 | 14 | 0 | 6 | 5 |

Only a four-player classic game removes cards: after shuffling, remove two
unseen Houses and two unseen Checks. Three-, five- and six-player games use
all 30 cards in each deck.
The first player is chosen randomly. During play, each player's remaining
Bills, House hand, received Checks and pending sale card are private. Bids,
House awards and resolved sales are public; all player money and cards are
revealed at game over.

### Phase 1: buying Houses

At the start of every round, reveal one House per player. Players act clockwise
and either raise the current total bid or pass. A player who passes takes the
lowest remaining House, recovers half of their bid rounded down, and spends the
rest. For example, a bid of 5 Bills returns 2 Bills and costs 3 Bills. The last
bidder takes the highest House and spends their full bid, then starts the next
round. Buying ends when every House in the deck has been taken.

The opening bid is at least 1 Bill. Bids must be whole numbers of Bills, exceed
the current highest bid and fit within the bidder's remaining Bills plus their
existing bid. A new bid is the round's total, so raising from 2 to 5 Bills costs
only 3 more Bills. A player who cannot afford a legal raise must manually pass
on their turn, including a penniless winner starting the next round. The server
waits for their action; public status and chat do not disclose why they passed.
Passing removes a player from the rest of that round; passing without a bid
takes a House for free. If the last remaining player has not bid, their House
is also free.

### Phase 2: selling Houses

At the start of every round, reveal one Check per player. Everyone secretly
chooses one House, then all Houses are revealed together. Pair the lowest House
with the lowest Check, the next-lowest House with the next-lowest Check, and so
on; equivalently, the highest House receives the highest Check. Sold Houses
leave the game. Selling ends after every Check has been awarded.
Submitting a House is final for that round. For example, Houses 8, 20 and 28
receive Checks worth $0, $12,000 and $13,000 respectively when those are the
revealed Checks. Received Checks cannot be used as Bills, and a sold House
cannot be played again.

### End of the game

Add each player's Checks and unspent Bills. The highest total wins. Break a
total tie by the number of unspent Bills; if that is also tied, all tied players
share the victory.

## “There won’t be enough for everyone” variant (not implemented)

This IELLO rulebook variant is documentation-only. None of these changes are
implemented:

- Setup: remove 10 Houses and 10 Checks with 3 players, or 2 Houses and
  2 Checks with 5 players. Use all cards with 4 or 6 players.
- Buying: reveal one fewer House than the number of players. The first player
  to pass recovers their whole bid but receives no House.
- Selling: reveal one Check for every player who still has a House. Players
  leave play when they sell their final House; the last player with Houses
  immediately takes all remaining Checks.
