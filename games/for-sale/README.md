# For Sale

This backend follows the classic rules in the
[IELLO 2020 English rulebook](./For-Sale_Rulebook_EN_IELLO_2020.pdf).
Every Bill is worth $1,000; the engine stores money in Bill units, so `3`
means $3,000.

## Classic mode (implemented)

Shuffle the 30 Houses numbered 1-30 and the 30 Checks valued
0,0,2,2,...15,15 thousand dollars.

| Players | Bills each | Cards removed from each deck | Houses/Checks revealed per round | Rounds per phase |
| ---: | ---: | ---: | ---: | ---: |
| 3 | 28 | 0 | 3 | 10 |
| 4 | 21 | 2 | 4 | 7 |
| 5 | 16 | 0 | 5 | 6 |
| 6 | 14 | 0 | 6 | 5 |

Only a four-player classic game removes cards: after shuffling, remove two
unseen Houses and two unseen Checks.

### Phase 1: buying Houses

At the start of every round, reveal one House per player. Players act clockwise
and either raise the current total bid or pass. A player who passes takes the
lowest remaining House, recovers half of their bid rounded down, and spends the
rest. For example, a bid of 5 Bills returns 2 Bills and costs 3 Bills. The last
bidder takes the highest House and spends their full bid, then starts the next
round. Buying ends when every House in the deck has been taken.

### Phase 2: selling Houses

At the start of every round, reveal one Check per player. Everyone secretly
chooses one House, then all Houses are revealed together. Pair the lowest House
with the lowest Check, the next-lowest House with the next-lowest Check, and so
on; equivalently, the highest House receives the highest Check. Sold Houses
leave the game. Selling ends after every Check has been awarded.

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
