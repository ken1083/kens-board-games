# Treasure Hunt errors and public records

Applied in `bilingual-i18n` for user review in Simplified Chinese, Traditional
Chinese, and English. All 17 engine error messages and nine public record types
are in the `treasure-hunt` locale namespace. The full rules are a later batch.

- [Four-column comparison](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-feedback-applied/index.html)
  links each applied scene to the adjustable View route and its locale source line.
- [Feedback scenarios](https://github.com/ken1083/BoardGames/blob/e07f2cb/platform/web/i18n-review/treasure-hunt/feedback-scenes.mjs)
  use actual engine results, including a dead gate and a board with no legal
  obstacle placements. The browser uses the normal toast and chat components.
- [Socket.IO integration](../../../platform/server/src/index.integration.test.mjs)
  exercises the setup error and public confirmation. After Alice confirms Bob's
  treasure at A, observers receive both names in the record and no selected cell
  or letter. A final record exposes treasure information only once there is a winner.
- New records keep legacy text for clients and history with no descriptor.
  Nicknames render as text. The deadlock record translates singular or plural
  steps separately for each player.

## Verification

- 26 before screenshots and 78 applied screenshots at 390px. Six additional
  300px captures cover dead gate and deadlock in all three languages.
- Nine in-place locale switches verified on the turn error, dead gate record,
  and deadlock record.
- All 2,938 tests passed, including the wire test. Frontend lint passed with
  zero warnings. Production build passed with the existing bundle-size advisory.

## Wording follow-up

Six actionable messages start with `请`, `請`, or `Please`. The public setup
record states that each player chooses the next seated player's treasure cell
and then their starting cell. Run
`node platform/web/i18n-review/treasure-hunt/browser-feedback.mjs --wording`
against the review server using the saved English baseline in
`.browser-check/treasure-hunt-feedback-wording-before`.
[Review the seven updated scenes](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-feedback-wording-applied/index.html).

## Combined review follow-up

GPT-6.2 Astra Medium checked Treasure Hunt coverage using source and Chrome.
GPT-6.2 Astra Low checked the three languages, including the For Sale errors
and public records. The [copy guide](../../copy-style.md#操作反馈与公开记录)
records the conclusions about corrective instructions, public actions and
results, visibility, and zero amounts.

Treasure Hunt now names both obstacle types for screen readers. The person
who confirmed a treasure sees and hears its confirmed state while picking
the other player's starting point. Ranking copy explains how ties work.
The first-turn and obstacle records distinguish completed actions from
the next action. The review scenario uses the same projected fixture for
the board and the public log.

The For Sale record for a free property uses the $0 payment and refund case.
A $1,000 payment stays in the record even when the refund is $0. Chinese
sale rows identify the amount as the face value of a check card.

[Four-column review](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/game-feedback-review-followup/index.html)
includes source lines and adjustable links. Run
`node platform/web/i18n-review/treasure-hunt/browser-review-followup.mjs`
against the review server to reproduce the applied captures.
The gallery contains 16 baseline screenshots and 48 applied screenshots.
The 300px ranking check and the spectator's hidden-target check passed in
all three locales. The full suite passed 2,938 tests, and frontend lint and
the production build passed.
