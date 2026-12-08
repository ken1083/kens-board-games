# Treasure Hunt complete rules

The menu and in-game reader now share the brief, six rule chapters, and
source credit in Simplified Chinese, Traditional Chinese, and English.
The same chapter IDs, order, icons and ordered lists are used in each
language. The localized brief also supplies the game metadata.

The rules cover the board, secret setup, obstacle placement, movement,
reaching treasure, and deadlock scoring. The Simplified Chinese draft was
used as the source. The revisions make clear that another turn begins only
if play continues, overlapping treasure cells can still count for the player
whose treasure is there, and turn order breaks a tie for the fewest steps.
The setup examples keep the same player assignments and private markers.

The English source credit uses the show's English title from
[MangoTV](https://w.mgtv.com/b/648886/21521284.html?lang=en).

[Four-column comparison](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-rules-applied/index.html)
includes both readers, exact source lines, and live links for adjustable
viewports. Before captures show the existing Simplified Chinese reader.

Chrome captured 27 before screenshots and 97 applied screenshots. The
applied run covered 300px and 1440px layouts, with six in-place locale
switches retaining the selected chapter. The review links to 135 editable
locale entries. A separate check opened the deadlock chapter directly from
both readers at 300px, 390px, and 1440px.

All 2,940 tests passed, including the chapter identity exercise. Frontend
lint and the production build passed. The For Sale desktop chapter links
and PDF also passed a browser check after extending the shared helper.

The [menu heading follow-up](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/game-menu-heading/index.html)
shows Treasure Hunt and For Sale at mobile and desktop widths. GameMenu
now shows one localized heading. The mobile emoji has a small vertical
offset for visual alignment with the title.

## Rule clarity revision

The user approved the [Simplified Chinese draft](029-treasure-hunt-rules-style-draft.md).
The revised rules teach the turn before detailing its actions. The setup,
diagonal movement, and deadlock examples help readers decide what happens
in those situations. Notes can restate an important restriction or outcome.
The principle is recorded in the [copy guide](../../copy-style.md#游戏规则).

The revised brief, six chapters, and credits are in the three
`treasure-hunt.json` catalogs. The [four-column comparison](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/treasure-hunt-rules-style-applied/index.html)
shows the previous Simplified Chinese text and the three applied languages
in the actual menu and in-game readers.

Chrome captured 27 baseline and 85 applied screenshots. The readers
retained the selected chapter after a locale change. All 2,942 tests,
frontend lint, and production build passed.
