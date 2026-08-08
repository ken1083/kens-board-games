# For Sale

This implementation follows the classic IELLO 2020 rules in
`For-Sale_Rulebook_EN_IELLO_2020.pdf`.

## Classic mode (implemented)

- 3/4/5/6 players receive 28/21/16/14 identical $1,000 Bills.
- Shuffle Houses 1-30 and Checks 0,0,2,2,...15,15.
- With four players only, remove two unseen cards from each deck.
- Revealing: each turn reveals N houses/checks, where N is the number of players.
- Buying: raise the total bid or pass. Passing takes the lowest House and
  returns half the bid rounded down. The final bidder takes the last House and
  spends the full bid.
- Selling: everyone secretly submits one House. Highest House receives the
  highest Check, second highest receives the second highest, and so on.
- Score Checks plus unspent Bills. Break ties by unspent Bills; share victory
  if still tied.

## “There won’t be enough for everyone” variant (not implemented)

The rulebook also defines a scarcity variant with different card removal,
fewer Houses per buying round, and player elimination during selling. It is
intentionally documentation-only until a separate design is approved.
