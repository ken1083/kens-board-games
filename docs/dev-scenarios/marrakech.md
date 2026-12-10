# Marrakech dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| Marrakech | `opening` · `game-over` · `player-intel-2p-bankrupt` · `player-intel-3p-bankrupt` · `player-intel-4p-bankrupt` · `dice-roll-animation` · `game-over-winner-bankrupt` · `mid-game-bankrupt` · `payment-phase` |

## Three-language checks

The per-batch review servers and scripts that used to live in
`platform/web/i18n-review/` were removed on 2026-12-09 after every batch was
approved, together with their review-only URL parameters. Results are recorded in
the [batch inventory](../i18n/inventory.md) and [review records](../i18n/reviews/).
The checks below run on the regular dev server; add `locale=en`, `locale=zh-TW`
or `locale=zh-CN` to switch language.

Marrakech board, errors, public records and rules were reviewed in three
languages; see the batch inventory above for scope and dates.

## Marrakech copy and keyboard checks (2026-10-11)

Run `node games/marrakech/frontend/copy-keyboard.browser-check.mjs` against the
existing dev server (default 5191; override with `MARRAKECH_DEV_URL`). It uses
`opening`, `ready-to-roll`, `payment-phase`, `mid-game-bankrupt` and `game-over`
at 300×650, 568×320 and 1440×900, as a participant and spectator. Check the five
rule chapters, notes/examples, settings' 2–4-player description, ten keyboard
rows and the publisher PDF link in both GameMenu and the in-game reader.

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

## Spectator and host identity checks

Marrakech spectator checks use `opening` (direction), `ready-to-roll` (roll),
`payment-phase` (tax), `mid-game-bankrupt` (rug placement) and `game-over`
with `mode=view&seat=spectator`. Check the centered status inside the existing
action dock, no game-action buttons or selectable cells, and the original
ranking trigger inside the finished dock. Use 320×568, 568×320 and 1440×900;
compare seat 0 to ensure participant controls remain available. The server
projection strips every player's `rugInventory`; public counts remain visible.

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
