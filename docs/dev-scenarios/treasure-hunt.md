# Treasure Hunt dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| Treasure Hunt | `opening` |

## Three-language checks

The per-batch review servers and scripts that used to live in
`platform/web/i18n-review/` were removed on 2026-12-09 after every batch was
approved, together with their review-only URL parameters. Results are recorded in
the [batch inventory](../i18n/inventory.md) and [review records](../i18n/reviews/).
The checks below run on the regular dev server; add `locale=en`, `locale=zh-TW`
or `locale=zh-CN` to switch language.

A Socket.IO integration test covers the real setup error and the spectator's
confirmation record. Review records: [board](../i18n/reviews/026-treasure-hunt-board-applied.md),
[errors and records](../i18n/reviews/027-treasure-hunt-feedback-applied.md),
[rules](../i18n/reviews/028-treasure-hunt-rules-applied.md),
[rules wording](../i18n/reviews/029-treasure-hunt-rules-style-draft.md).

## Rules and keyboard checks

Treasure Hunt rules/keyboard checks use
`node games/treasure-hunt/frontend/copy-keyboard.browser-check.mjs`, with optional
`TREASURE_HUNT_DEV_URL` (default `http://127.0.0.1:5191`). The existing `opening`,
`partial-setup`, `playing`, `moving` and `game-over` View scenarios cover 300×650,
568×320 and 1440×900 in participant/spectator views. It checks RoomPanel settings,
the eight-row keyboard guide, Rules chapters/notes/examples and GameMenu rules.
Both submitted preparation examples must appear as separate boxes in the
in-game reader and the visible GameMenu reader at all three viewport sizes;
the mobile GameMenu first switches from Join/Create to its Rules tab.
Keyboard interaction checks distinguish focus, preview, confirmation and Escape,
including O/dialog guards. Captured client payloads are applied to the real
engine initialized/replayed from the same fixture, then its filtered state is
injected through the existing dev channel. This verifies engine acceptance and
UI updates. A separate injected public terminal view checks the leaderboard's
15-step path around a wall against the engine and places the 8-step player
ahead; this isolates display calculation rather than replaying an endgame.
Frozen View scenes do not verify real Socket delivery. Screenshots
are saved in the OS temp directory. Physical devices remain separate acceptance.

## Spectator and host identity checks

Treasure Hunt spectator checks use `opening`, `playing`, `moving` and
`game-over` with `mode=view&seat=spectator`. The new play/results scenarios
complete setup and turns through real engine actions. Verify the centered
"You are spectating" action-area panel, disabled board cells, public player
information and the final ranking trigger at 320×568, 568×320 and 1440×900.
Before game over, targets and pending setup choices remain server-redacted;
the final reveal is public. Participant action controls retain their layout.
Use `partial-setup?mode=view&seat=0` to check that the completed configurer
still sees the confirmed next-player start in the waiting instruction; seat 1
has not yet configured its choices. During setup, confirmed starts remain
visible only to their configurer in the server projection; all perspectives
hide board pawns until setup completes. Check `partial-setup` as seat 1 and
spectator too: no pawns or setup actions for spectators. In `playing`, both
starts and pawns become public while targets remain private.

Treasure Hunt host identity (2026-10-10): `opening` / `playing` at 320×568,
568×320 and 1440×900, with seats 0 / 1 / spectator. The game page has no HOST
badge; existing YOU markers remain. More retains host-only management entries,
and Members identifies the real host. Run
`node games/treasure-hunt/frontend/host-identity.browser-check.mjs`
(`TREASURE_HUNT_DEV_URL` defaults to localhost:5174). These preview checks
verify UI permissions; they do not simulate management actions on a live server.
