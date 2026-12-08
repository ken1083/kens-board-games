# Treasure Hunt board copy applied

The first Treasure Hunt batch in `D:/OnlineGames/.worktrees/bilingual-i18n`
uses `treasure-hunt.json` in zh-CN, zh-TW and en. It covers the setup prompts
and confirmation buttons, placing obstacles and moving, waiting and spectator
states, player information, cell accessible names, hover labels, rankings, and
board fallbacks. The loading text and lobby button reuse shared keys.

The existing board passes the current translator to its child components.
Coordinates, player titles and names, actions, and secret targets remain data.
The setup prompt keeps the other player's name in their existing color, and
the badge is anchored to the ring for all three languages. On small screens,
the three-player information stacks start and treasure labels so they do not
overlap. The server projection stays unchanged.

[Four-column browser comparison](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-board-applied/index.html)
includes ten before screenshots, thirty applied screenshots and eighteen
300px / 1440px screenshots, with editable source lines and resizable links.
Browser checks used real rendered View scenarios, including the review-only
invalid-board fixture. Spectators had no controls or secret target markers,
and switching language retained the selected cell and open ranking. The
loading fallback was exercised in the component test. The latest full suite
passed 2,934 tests across 191 files after the lesson 053 case was added.
Frontend lint and the production build also passed for the board changes.

The user review follows this applied preview. The user requested the worked
example for lesson 053. The selected-cell test passed in both Chinese locales,
with stable coordinates and pressed state. Treasure Hunt's engine errors and
state messages still use their existing text. They form the next batch, followed
by the six complete rule chapters and source credit.

## Mobile follow-up

The compact status grid now sizes its two columns to the labels. On three-player
screens at 420px or below, the three left-aligned fields form a block centered
under the avatar ring. The ranking distance column is 92px with 8px side padding
and keeps the header on one line. The Simplified Chinese move prompt now asks
which cell to move to next.

[Four-column follow-up](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-board-followup/index.html)
shows the original and applied screens. The browser measured 30 applied cases
across the three locales, including 419px, 420px and 421px. The English 300px
ranking-header check is the worked example for lesson 054.
