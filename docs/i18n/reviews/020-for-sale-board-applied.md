# For Sale board copy applied

The reviewed board copy is applied in `D:/OnlineGames/.worktrees/bilingual-i18n`
on `codex/bilingual-i18n`. The prior stage is committed as:

- `865a990` — system typography and persistent menu hints.
- `7bab702` — seating status and shortcut wording.
- `d8b0668` — reproducible review tools and the approved For Sale draft.

## Scope and architecture

The production dictionaries are
`platform/web/src/i18n/locales/{en,zh-CN,zh-TW}/for-sale.json`.
`resources.js` registers them under the `for-sale` namespace. Board components
read the existing LocaleContext through `useCopy('for-sale')`, using semantic
groups for cards, players, offers, controls, assets, rankings and fallback state.
Parameters are named, for example `{{value}}`, `{{amount}}`, `{{name}}` and
`{{count}}`. English noun counts use standard i18next `_one` / `_other` forms.
The browser owns language selection, and the server/action contracts are unchanged.

Initially, the 68 approved entries became 67 stored values per language after
removing the empty visual bidder prefix. A normalized comparison verified all
201 initial values against `i18n-review/for-sale/copy-draft.json`, which remains
historical review provenance, not a production import. The subsequent approved
review fixes add one submitted-player heading, for 68 values per language and
204 total. Only approved entries changed from the initial implementation.
The old candidate transformer and generator are retired. Actual browser checks
read production resources.

Applied surfaces include card and hidden-card labels, player counts/statuses,
offer headings and deck counts, complete accessible bid descriptions, secret
submission labels, bid controls and pending/disabled explanations, personal
assets, tied rankings, spectator state and the missing-data fallback.

The approved follow-ups are also applied: the self badge is centered on its
avatar-ring anchor, Bidding is removed from buying statuses, deck count uses
`Deck · N / 牌库 · N / 牌庫 · N`, and the visible bidder prefix is removed.
The bidder remains 16px / 750 and amount remains 16px / 900. Chinese shortcut
references now name the actual 加价/加價 and 退出 controls.

No phase constants, machine IDs, action payloads, selection/bid state, keyboard
actions, resolution animation or privacy projection were changed. Hidden card
labels never include a value. Literal nicknames continue to be escaped by React.

## Verification

- All **2,908 tests across 185 files** pass after the approved review fixes.
  The Board test file has 54 cases,
  including the delegated Traditional Chinese hidden-value exercise in
  [lesson 049](D:/OnlineGames/docs/learn/lessons/049-for-sale-hidden-card-copy.md).
- Frontend lint has zero warnings and build passes with the previously accepted
  chunk-size advisory. The test run uses one worker and a bounded Node heap
  after sandbox resource failures interrupted earlier checks.
- The production browser runner produces 39 screenshots across thirteen states
  and three languages, plus nine 300px / 320px / desktop layouts.
- Twelve checks retain bid amount, selected property and pending state through
  Settings language changes, and retain the open ranking dialog through real
  same-origin cross-tab locale synchronization.
- The gallery indexes every production string from the current JSON syntax tree
  with the exact key, file and line, and supplies links for every scenario.

Pending and missing-data views are explicit review-only state fixtures supported
by the isolated 5194 server. `boardReviewState=pending` triggers a bid in the
frozen preview and retains its pending UI, while `boardReviewState=loading`
forces the defensive missing-data branch. Neither fixture changes strings,
server rules or the production build. Both links can be resized interactively.
Normal URLs keep normal behavior. Room fixtures remain isolated as before.

Verification uses Windows Chrome and Edge, synthetic viewports and existing
development scenarios. The complete For Sale keyboard script includes local
Live Socket.IO actions with development bots. The shared rankings script passes
all 30 cases across five games, three viewports, players and spectators.
Physical devices, external networks and screen-reader speech were not tested.
Existing backend/privacy tests still pass. Unrelated
`ChatPanel.jsx`, the local untracked `disabled` file and main-checkout learning
changes remain outside these feature commits.

## Review and next step

Open [the applied board gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-applied/index.html).
The user approved the applied visual review on 2026-11-19 and then authorized
the two independent reviewers. The omission reviewer uses Astra medium and the
copy reviewer uses Astra low. Both reviews are complete. See
[the findings and applied fixes](021-for-sale-board-review.md). The user approved
items 1, 2, 4 and 5 plus the optional Traditional Chinese wording. These are
applied and verified. The English currency-label suggestion was declined as
unnecessary in the asset-summary context. Current screenshots, source positions
and resizable scenario links are refreshed. The user accepted the final result
and authorized local atomic commits for this stage.

The next copy review covers nine player-facing rule errors and nine categories
of game-generated records. Full six-chapter rules, examples, credits and PDF
context follow. Those areas still use their existing source wording and are
not implied to be translated by the board screenshots.
