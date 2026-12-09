# Marrakech dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Review-script notes by task

For the Marrakech board copy, start the existing review backend on 3192.
Set `I18N_REVIEW_PORT=5197` when running
`node platform/web/i18n-review/typography/start.mjs`, then run
`node platform/web/i18n-review/marrakech/browser-check.mjs` from the repository root.
The gallery lives at `.browser-check/marrakech-board-applied/index.html` and
links to each locale and scene. Capture the baseline on the previous revision
with `--before` and the same review scripts. The loading and invalid-data
cases simulate the board's existing fallback paths in the review server.
Direction checks cover 300px through 1440px, including the 1279px / 1280px
boundary, and verify that the die sits left of the hint, the compact buttons
span their own row, and all three localized labels fit on one line.
The same gallery covers the 15-character nickname at 300px, 320px, and
640px, per-color inventory at mobile and desktop widths, bankruptcy scores
on mobile, and single-unit score breakdowns. The grid and inventory cards
list the accessible names read from the rendered UI.
The turn label fits short text and has a 128px maximum. The long-name check
verifies the ellipsis and the full rug and compass widths.
The ranking check verifies a separate line for scoring
and bankruptcy at every captured width.

For Marrakech errors and public records, use the same review server and run
`node platform/web/i18n-review/marrakech/browser-feedback.mjs --before` followed by
`node platform/web/i18n-review/marrakech/browser-feedback.mjs`. The first run
reads the engine from commit `1fda22e` for the previous text. The gallery at
`.browser-check/marrakech-feedback-applied/index.html` links to the 25 scenarios
and the translation file lines. It includes 300px checks for a bankruptcy
record and a tied result, with live language switching on both.

For the final-turn bankruptcy and empty inventory regressions, run the same
script with `--bankruptcy-fix --before`, followed by `--bankruptcy-fix`.
The first run reads the pre-fix engine at `bbe50d9`. The gallery at
`.browser-check/marrakech-bankruptcy-fix-applied/index.html` compares the old
turn handoff with immediate scoring and shows the localized rejection when the
player has no rug to place. The final record includes the partial payment.

For the full Marrakech rules, use the same 5197 review server and run
`node platform/web/i18n-review/for-sale-rules/browser-check.mjs --marrakech`
then `node platform/web/i18n-review/for-sale-rules/gallery.mjs --marrakech`.
Capture the prior Simplified Chinese baseline with `--before` on the previous
revision. The gallery at `.browser-check/marrakech-rules-applied/index.html`
links to the menu and in-game `opening` View scene by chapter. It checks the
PDF in each locale, keeps the selected chapter when switching languages,
and includes 300px and 1440px views.

## Browser verification workflow

Marrakech host identity (2026-10-10): `opening?mode=view` at 320×568, 568×320
and 1440×900 with seats 0 / 1 / spectator. Confirm no HOST badge on the game
page, retained YOU, host-only More actions, and the host tag in Members.
The formal Marrakech RoomPanel uses its sand / wood / terracotta palette
(`#fff8e7` surface); Treasure Hunt uses its board's parchment / wood palette
(`#f4ebd8` surface). Both match the game-palette mockup. The shared
`more-menu.browser-check.mjs` checks all five computed theme tokens on both tabs.
2026-10-10 palette correction: the seven-game phone / landscape / desktop More
matrix passed, and both games' formal backgrounds and five tokens matched their
game-palette mockups at 320×568 / 1440×900. Both formal phone and desktop
screenshots were inspected. Full tests: 1,795 / 119 files; zero-warning web lint
and production build passed. Physical devices and Safari were not checked.

Marrakech spectator checks use `opening` (direction), `ready-to-roll` (roll),
`payment-phase` (tax), `mid-game-bankrupt` (rug placement) and `game-over`
with `mode=view&seat=spectator`. Check the centered status inside the existing
action dock, no game-action buttons or selectable cells, and the original
ranking trigger inside the finished dock. Use 320×568, 568×320 and 1440×900;
compare seat 0 to ensure participant controls remain available. The server
projection strips every player's `rugInventory`; public counts remain visible.

## Marrakech copy and keyboard checks (2026-10-11)

Run `node games/marrakech/frontend/copy-keyboard.browser-check.mjs` against the
existing dev server (default 5191; override with `MARRAKECH_DEV_URL`). It uses
`opening`, `ready-to-roll`, `payment-phase`, `mid-game-bankrupt` and `game-over`
at 300×650, 568×320 and 1440×900, as a participant and spectator. Check the five
rule chapters, notes/examples, settings' 2–4-player description, ten keyboard
rows and the local PDF in both GameMenu and the in-game reader.

The script separates focus from selection, confirms directions and complete
rugs, rolls/pays, cancels local previews, preserves selection after a panel
closes, and blocks modified Enter, animation and other-player actions. Captured
frontend payloads are accepted by the real engine using a deterministic roll.
Frozen previews do not verify actual multiplayer Socket delivery or physical
mobile keyboards.

Shared callout follow-up: the payment chapter uses `callouts` for two notes and
two examples, in note/example/note/example order. Its maintained check asserts
all four blocks in both readers and confirms the unimplemented variant notice
is absent from the player rules. `/dev-ui/rules/formats` now demonstrates 14
formats, including repeated/interleaved notes and examples; the existing format
and shared seven-game reader checks cover old-data compatibility.

## Existing scenarios (inventory reviewed 2026-09-24)

| Game | Scenarios |
|---|---|
| Marrakech | `opening` · `game-over` · `player-intel-2p-bankrupt` · `player-intel-3p-bankrupt` · `player-intel-4p-bankrupt` · `dice-roll-animation` · `game-over-winner-bankrupt` · `mid-game-bankrupt` · `payment-phase` |
