# For Sale board independent review

The user approved the applied screens and explicitly authorized the two reviewers
on 2026-11-19. Astra medium reviewed omissions, integration and real browser
states. Astra low reviewed all 201 production strings and changed shortcut
references. This is the board stage after d8b0668, not a repeat of the preceding
typography review.

## Reviewed findings

1. The buying heading says “Your turn to bid” when no valid bid remains and the
   player must pass. The same issue affects the other seats' “is bidding” text.
   This condition predates localization. Prefer a neutral “Your turn / 轮到你了 /
   輪到你了” and “{{name}}’s turn / 轮到 {{name}} / 輪到 {{name}}”.
   Sources: `Board.jsx:657`, locale `for-sale.json:36–37`.
2. After submitting, the selling heading still asks the player to choose a card,
   although another submission is illegal. This condition also predates
   localization. Only the submitted player's heading should become “Waiting for
   the other players / 等待其他玩家 / 等待其他玩家”. Keep the choice instruction
   for those who have not submitted. Source: `Board.jsx:658`, dictionary line 38.
3. The English dollar totals use “$2,000 bills”, which can suggest the face value
   of each bill. Suggest “$2,000 in bills · $10,000 in checks”. The Chinese labels
   already identify the two categories. Sources: `Board.jsx:717–721`, English
   dictionary lines 74 and 77–78. This is a clarity improvement to inherited copy.
4. Five English complete status/accessible sentences lack their closing period.
   Both Chinese locales already use 。. Add periods to `offer.playedProperty`,
   `offer.hiddenSubmission`, `offer.notSubmitted`, `controls.submittedProperty`
   and `hand.spectating`, English dictionary lines 33–35, 52 and 76. Do not change
   inline fragments, button labels or the approved room seat-count exception.
5. Two maintained browser scripts mix Chinese navigation selectors and English
   For Sale rankings selectors. No single locale now satisfies both. This is an
   introduced verification regression, not a demonstrated ranking UI failure.
   Pin the test locale and align expected navigation, ranking and help labels.
   Sources: `games/for-sale/frontend/keyboard.browser-check.mjs:127,135` and
   `platform/web/src/components/game/rankings.browser-check.mjs:21,64,75`.

Optional Traditional Chinese polish: `cards.hiddenProperty` could read
“已蓋放的房產牌” and `offer.hiddenSubmission` could read
“{{name}} 已蓋放一張房產牌。” instead of the existing 蓋牌房產 phrasing. Current
wording remains understandable. Sources are zh-TW `for-sale.json:3,34`.

All production source locations above are relative to
`D:/OnlineGames/.worktrees/bilingual-i18n`. The linked preview lists exact source
files and lines for every proposed text, including all three locales.

## Evidence and limits

No additional untranslated board strings or locale-change state loss surfaced.
Independent Chrome checks at 300×650 covered all three locales, selected-card
retention, pending-state retention, simulated missing data, spectator hidden-card
labels and the two contradictory headings. English ranking locators matched no
controls in Chinese, while the localized controls existed. No captured browser
exceptions or measured document overflow occurred.

This pass did not rerun the full suite, the two complete maintained browser
scripts, physical-device checks, real multiplayer sessions or screen-reader
speech. The prior implementation checks remain 2,902 passing tests, zero-warning
lint, build and the 48-screenshot browser run. Engine errors, generated records
and the full rulebook remain deferred as planned.

The coordinator prepared 30 before/candidate screenshots. Candidate images change
specified DOM text only, without changing production resources or implementing
new heading conditions. The English submitted view also previews the period in
its acknowledgment. Accessible-only punctuation and optional face-down labels
are listed beside their source locations because they have no visible text.

- [Three-language comparison and source locations](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-board-review/index.html)
- Raw omission report: `.browser-check/for-sale-board-review/omissions/review.md`.
- Raw wording report: `.browser-check/for-sale-board-review/copy/review.md`.

## User decision and application

The user approved items 1, 2, 4 and 5 and the optional Traditional Chinese
wording. Item 3 remains unchanged: in the asset-summary context, `$N bills` and
`$N checks` adequately communicate the category totals. The theoretical
denomination ambiguity does not justify extra text here.

The approved text is applied through production resources. The neutral other
player heading now uses the semantic key `offer.playerTurn`. The new
`offer.waitingForPlayers` branch checks the viewer's submitted property, while
unsubmitted players and spectators retain their respective existing headings.
There are now 68 stored strings per locale. Hidden-card labels still contain no
value. English punctuation changes are limited to the five approved entries.

Both browser scripts now explicitly request zh-CN. Ranking controls match that
locale, and help-row titles match the existing shared “查看排名” wording,
including the Treasure Hunt and No Thanks cases in the shared script. No game
mechanics, socket payload or privacy projection changed.

Verification passes: all 2,908 tests across 185 files, including 54 Board cases,
zero-warning frontend lint and the production build. The six new three-language
branch checks first failed against the old headings. The complete For Sale
keyboard check and all 30 shared rankings cases pass. The refreshed production
browser run passes 48 screenshots, 12 retained-state checks and 204 indexed
source strings, with no captured browser errors.

The Live keyboard run initially exposed an environmental setup gap: the isolated
backend lacked `--enable-development-sessions`. Its task-owned process was
restarted with the documented flag and snapshots still disabled. No production
server code or permissions changed.

The earlier candidate gallery is historical. The
[applied before/after gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/for-sale-board-review/approved/index.html)
contains nine three-language screenshot pairs, current file/line positions and
twelve real scenario links. The complete applied gallery lists every production
wording source. A browser check decoded the comparison images and verified all
scenario links. A separate comparison against recovery copies confirms that only
approved dictionary entries changed, including the key rename and new branch.

The user accepted the fixes and authorized local atomic commits for this stage.
Runtime changes and their regression checks form one unit. The reproducible
preview tools and retired draft-tool cleanup form the other. Unrelated
ChatPanel.jsx and the local disabled file retain their baseline SHA256 hashes
and remain outside these changes.
