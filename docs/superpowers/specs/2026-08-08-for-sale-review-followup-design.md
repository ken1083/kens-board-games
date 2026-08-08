# For Sale Backend Review Follow-up Design

## Goal

Clarify the IELLO 2020 classic and optional variant documentation, tighten
House submission validation, correct human-readable money and sale logs, and
review the user's latest For Sale commit without expanding into frontend work.

## Scope

- Keep For Sale unregistered and make no frontend source changes.
- Continue implementing only the IELLO 2020 classic mode.
- Document the optional “There won’t be enough for everyone!” variant fully,
  but do not add settings, state, actions, or engine behavior for it.
- Preserve the committed `Park Bench` assets for the frontend phase; report
  their duplication rather than deleting user-owned artwork now.

## Documentation

`games/for-sale/README.md` will explain that every classic buying round reveals
one House per player and every selling round reveals one Check per player. It
will document the optional variant exactly:

- remove 10 Houses and 10 Checks with 3 players;
- remove 2 Houses and 2 Checks with 5 players;
- remove no cards with 4 or 6 players;
- reveal one fewer House than the number of players each buying round;
- the first player to pass recovers their entire bid and receives no House;
- reveal one Check per player who still has a House during selling;
- a player with no Houses leaves play, and the last player with Houses takes
  all remaining Checks.

`games/for-sale/shared/rules.js` remains a concise player-facing description of
the implemented classic mode. Its source will identify Stefan Dorra as the
designer, note the original 1997 release, and cite the local IELLO 2020 English
rulebook. Its buying and selling sections will state the per-player reveal
counts explicitly. The unimplemented variant stays out of this player-facing
rules object to avoid implying that it is selectable.

## Backend Behavior

House submissions will require a safe integer from 1 through 30 and a matching
card in the submitting player's authoritative `properties` array. The engine
will not store removed cards: in a valid game, ownership already proves that a
House was not removed during setup. For example, `{ property: 31 }` is rejected
by the range check, while `{ property: 28 }` is accepted only if House 28 is in
that player's hand.

Check logs will format each Check independently in dollars. For example,
`[0, 12, 13]` becomes `$0, $12000, $13000`, never `NaN`. Sale records retain
stable `playerId` values for programmatic use, while the human-readable log uses
player names, such as `Ken sold House 28 for $13000`. Buying logs will describe
money consistently in Bill units so a value of `1` is never displayed as `$1`.

## Scoring

Scoring behavior remains unchanged. Final score rows sort by total wealth,
then unspent Bills, then seat index only for deterministic display. Winner
selection compares total wealth and unspent Bills but not seat index, so exact
ties legitimately produce multiple IDs. For example, two players with total
18 and 3 Bills each both appear in `winnerIds`.

## Latest-commit Cleanup

- Remove redundant inline comments that merely restate the
  `INITIAL_BILLS` and `REMOVED_CARD_COUNTS` object entries.
- Restore the final newline in `gameSpec.json`.
- Keep the engine formatting simplification and the more informative buying
  events, while correcting their money units.
- Keep both `Park Bench` files untouched for now. The SVG embeds a full raster
  image and duplicates the PNG payload; choose one asset during frontend work.

## Testing

- Add a selling regression proving Check logs contain each dollar value and
  resolved-sale logs use player names while `lastSale` still uses IDs.
- Add a corrupted-state boundary regression proving an owned out-of-range
  House cannot be submitted.
- Add buying assertions proving refund/payment logs use Bill units.
- Run the focused For Sale backend tests, then the full repository test suite.

## Sources

- Local rulebook: `games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`
- IELLO product page: <https://iello.fr/jeux/for-sale/>
- IELLO English rulebook: <https://iellogames.com/wp-content/uploads/2020/07/For-Sale_Rulebook_EN_V2.pdf>
