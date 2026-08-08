# For Sale Backend Design

## Scope

Finish the server-authoritative backend for the classic IELLO 2020 edition of For Sale. This pass covers the engine, shared constants and rules metadata, state redaction, and automated tests. It does not register the game or add frontend code.

The optional “There won’t be enough for everyone” variant is documented in `games/for-sale/README.md` but is not represented by engine settings, constants, actions, or dormant branches.

## Rules Source

The implementation follows `games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`:

- Three, four, five, and six players begin with 28, 21, 16, and 14 identical $1,000 Bills respectively.
- Only a four-player game removes two unseen House cards and two unseen Check cards.
- Passing returns half the submitted Bills, rounded down; the other half is spent.
- The final active bidder spends their entire bid and takes the last House.
- Selling is simultaneous: ranked Houses receive equally ranked Checks.
- Final money is Check value plus unspent Bills. A tie is broken by unspent Bills; a remaining tie is shared.

`games/for-sale/shared/rules.js` will name the local PDF in rulebook metadata. The existing rules panels render only plain text and the production server serves only built frontend assets, so the clickable PDF link is deferred to the later frontend integration rather than exposing a broken URL.

## Structure

Backend responsibilities are split at real game-rule boundaries:

- `backend/engine.js`: initialize state, validate and route actions, and expose player-specific state.
- `backend/setup.js`: create players and deterministic shuffled House and Check decks.
- `backend/buying.js`: process bids and passes, advance turns, resolve auctions, and enter the selling phase.
- `backend/selling.js`: accept secret House submissions, resolve a complete selling round, and start scoring after the final round.
- `backend/scoring.js`: build final score rows and determine all winner IDs.
- `backend/visibility.js`: remove authoritative and opponent-private information from outbound state.
- `shared/constants.js`: phases, actions, IELLO setup values, and user-facing errors.
- `shared/rules.js`: concise classic rules and rulebook metadata.

The incomplete `backend/gameSetup.js`, `backend/gameFlow.js`, `backend/handler.js`, and redundant `shared/validators.js` are replaced. There is no generic handler, factory, variant layer, or separate coin-refund action.

## State Model

Money is stored in $1,000 Bill units. For example, `bills: 28`, `bid: 6`, and Check value `13` mean $28,000, $6,000, and $13,000.

Each player has:

- `id`, `name`, `seatIndex`, and `color` identity fields.
- `bills`: uncommitted Bills.
- `bid`: the total Bills currently committed in the buying round.
- `properties`: owned House numbers.
- `playedProperty`: the secretly submitted House for the current selling round, or `null`.
- `checks`: awarded Check values.

The game state has:

- `phase`: `BUYING`, `SELLING`, or `GAME_OVER`.
- `players`, `propertyDeck`, and `checkDeck`.
- `propertiesInPlay` and `checksInPlay` sorted from lowest to highest.
- `starterIndex`, `currentPlayerIndex`, `highestBid`, and `passedSeatIndexes` for buying.
- `lastSale`: the public result of the most recently resolved selling round.
- `finalScores` and `winnerIds` after scoring.
- `log` for public game events.

Removed setup cards are discarded rather than retained in authoritative state because no later rule consumes them.

## Actions and Data Flow

### Buying

`BID` accepts `{ amount }`, where `amount` is the player's new total bid in whole Bill units. It must be a positive safe integer, strictly greater than `highestBid`, and no greater than the player's current `bills + bid`. Raising a bid deducts only the difference from `bills`.

For example, a player with `bid: 1` who submits `{ type: 'BID', payload: { amount: 6 } }` commits five more Bills. A malicious `{ amount: 6.5 }` is rejected without changing state.

`PASS` awards the lowest available House. The player receives `Math.floor(bid / 2)` Bills back and their remaining committed Bills are spent. A player with a bid of 5 therefore recovers 2 Bills and spends 3. Passing with no bid is valid and takes the lowest House for free.

When one active bidder remains, that player takes the remaining highest House and receives no refund. They become the starter for the next buying round. A new group of Houses is revealed automatically. After the last buying round, the engine enters `SELLING` and reveals the first Check group.

### Selling

`PLAY_PROPERTY` accepts `{ property }`. Any player who has not submitted in the current selling round may submit one House they own; selling is not restricted by `currentPlayerIndex`. Duplicate submissions and unowned Houses are rejected without mutation.

After every player has submitted, the engine sorts submissions and available Checks from lowest to highest and pairs them by index. For example, Houses 8, 20, and 28 receive Checks 0, 12, and 13. Submitted Houses leave player hands, Checks enter the corresponding private hands, and `lastSale` records the public reveal and awards. The next Check group is revealed automatically.

After the final Check group is awarded, scoring runs immediately and the phase becomes `GAME_OVER`.

## Scoring

Each final score row contains the player ID/name, sorted Checks, Check total, remaining Bills, and total money. Rows sort from richest to poorest.

The highest total wins. If totals tie, the tied player with more remaining Bills wins. If both total and remaining Bills tie, all tied players appear in `winnerIds`.

## Visibility

`getStateForPlayer()` returns a new redacted view and never mutates authoritative state.

- `propertyDeck` and `checkDeck` are removed and replaced by remaining counts.
- A player sees their own `bills`, `properties`, `checks`, and submitted `playedProperty`.
- Opponents expose only Property and Check counts; their Bills and submitted House values are hidden.
- Public bids, passed seats, table cards, and `lastSale` remain visible.
- Spectators receive no player-private Bills, hands, or submitted House values.
- At `GAME_OVER`, all player money and score details are visible for result verification.

This prevents a payload or broadcast from exposing an opponent's secret submission. For example, after player B submits House 28, player A may see that B has submitted but cannot see `28` until the round resolves into `lastSale`.

## Error Handling

The engine returns `{ error: <user-facing message> }` for malformed actions, wrong-phase actions, out-of-turn buying actions, illegal bids, duplicate selling submissions, and unowned Houses. Rejected actions do not mutate game state. Completed games reject further actions.

Initialization throws for inputs outside three to six valid player records because a room cannot begin with an invalid setup.

## Tests

Vitest coverage is organized alongside each responsibility:

- `setup.test.js`: player counts, initial Bills, deck contents and lengths, four-player removal, and deterministic shuffling.
- `buying.test.js`: total-bid validation, incremental deduction, pass refunds, passed-seat skipping, auction resolution, next starter, and buying-to-selling transition.
- `selling.test.js`: secret submissions, duplicate/unowned rejection, rank pairing, next-round reveal, and final-round completion.
- `scoring.test.js`: totals, Bills tie-breaker, and shared victory.
- `visibility.test.js`: deck, hand, Bills, submission, spectator, and game-over visibility.
- `engine.test.js`: initialization, phase routing, turn enforcement, malformed actions, and game-over rejection.

Every behavioral change follows a red-green-refactor cycle. Final verification runs the focused For Sale tests and then `npm test`. No frontend lint or browser verification is required because this pass changes no frontend source.
