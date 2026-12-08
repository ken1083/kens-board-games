# Applied typography and menu hints

The user approved both candidate changes on 2026-11-18. Implementation is in
`D:/OnlineGames/.worktrees/bilingual-i18n`, branch `codex/bilingual-i18n`.
The [implementation plan](../../superpowers/plans/2026-11-18-approved-typography.md)
records scope and task ownership.

## Applied scope

- Native system font stacks and shared role tokens in `platform/web/src/typography.css`,
  imported by `main.jsx`, with Tailwind `font-sans` using the same variable.
- Language-specific system-font fallbacks follow the existing document `lang`.
  No font downloads or dependencies were added.
- Approved roles in Lobby, GameMenu, waiting Room, Settings, members, keybindings,
  More-menu labels, chat input, For Sale and High Society.
- Preserve rules body 15px / 1.75 and section heading 18px / 700, large page titles,
  No Thanks theme faces, card numerals and game-specific emphasis. For Sale's
  bidder remains 16px / 750 and bid amount 16px / 900.
- Menu examples stay in `menu.json`'s `placeholder` keys. The previous instructions
  moved verbatim into sibling `hint` keys. React renders persistent wrapping
  hints below each field. Each desktop/mobile input references a unique hint ID
  through `aria-describedby`. No runtime DOM injection is used in the app.

For Sale board copy, records, errors and the full rulebook are still in the
subsequent game language steps. Their font styles are applied, but screenshots
do not imply that these game strings are already translated.

## Verification

- `npm test -- --maxWorkers=2`: 2,888 tests passed across 185 files.
- Web lint passes with zero warnings. Build passes with the previously accepted
  chunk-size advisory.
- `node platform/web/i18n-review/typography/browser-applied.mjs`: 72 screenshots
  across twelve existing scenes, three languages and two main viewports, plus
  21 narrow and dark-mode screenshots. Browser page errors are empty.
- Menu placeholders fit their actual content width at 300px, 320px, 390px and
  1440px. Checks confirm unique described-by targets and six cases of retained
  nickname/room-code inputs across locale changes, with rule-tab return on mobile.
- Browser measurements verify role sizes and For Sale emphasis in both phases,
  and preserve No Thanks' themed font. The applied server loads production assets,
  with only existing Room data fixtures and panel-opening automation added.
- The worked example in [lesson 048](D:/OnlineGames/docs/learn/lessons/048-menu-hint-association.md)
  follows the Traditional Chinese room-code input's ID to its actual hint in
  both responsive forms. This is an agent-completed exercise.

The first full run exposed an obsolete CSS-weight assertion and the old copy
review mapping. The palette test retains its color checks, while actual font
values are checked in the browser. Historical approved instruction entries now
map to the new `hint` keys. The final full run passes.

Verification was on Windows Chrome. Other systems and physical mobile font
rendering have not been checked. Existing unrelated `ChatPanel.jsx` edits are
preserved. The user subsequently authorized the reviews recorded in
[019](019-typography-review.md). No commit was requested.

## User review

Open [the applied gallery](http://127.0.0.1:5194/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/typography-applied/index.html).
Each scene has normal route links with locale parameters, screenshot dimensions
and computed sample values. Menu copy has exact source file and line references.
The historical comparison gallery remains a snapshot of the original choices.

The user accepted the applied screens and authorized both Astra reviewers.
One CSS omission was corrected and independently rechecked. The inline English
seating requirement also omits the final period as requested. Two existing copy
issues and three optional refinements were accepted and applied on 2026-11-19,
with `·` retained in room count summaries. See [019](019-typography-review.md).
