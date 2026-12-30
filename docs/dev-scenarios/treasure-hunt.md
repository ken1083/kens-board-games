# Treasure Hunt dev notes

Scenarios live in `games/treasure-hunt/frontend/devScenarios.js`; the list is at `/dev?game=treasure-hunt`.
General rules: [Dev scenarios guide](../dev-scenarios.md).

## Start here

| Task | URL |
|---|---|
| Setup, nobody done | `/dev/treasure-hunt/opening?mode=view&seat=0` |
| Setup, one player done | `/dev/treasure-hunt/partial-setup?mode=view&seat=0` (also `seat=1`, `seat=spectator`) |
| Place an obstacle | `/dev/treasure-hunt/playing` |
| Move after an obstacle | `/dev/treasure-hunt/moving` |
| Treasure reveal and rankings | `/dev/treasure-hunt/game-over` |
| Spectator | add `mode=view&seat=spectator` to any scenario |
| Other languages | add `locale=en`, `zh-TW` or `zh-CN` |

## What to check

**Spectator** (`opening`, `playing`, `moving`, `game-over` with `seat=spectator`; `playing`, `moving`, `game-over` complete setup and turns through real engine actions)
- A centred "You are spectating" panel in the action area, disabled board cells, public player info, and the ranking trigger at game over.
- Sizes 320x568, 568x320, 1440x900. Participant controls keep their layout.

**Privacy by phase**
- During setup, a confirmed start is visible only to its configurer in the server projection. All perspectives hide board pawns until setup completes.
- `partial-setup` as seat 0: the finished configurer still sees the confirmed next-player start in the waiting instruction. As seat 1 (not yet configured) and as spectator: no pawns, and spectators get no setup actions.
- `playing`: both starts and pawns are public; targets stay private. Before game over, targets and pending setup choices stay server-redacted; the final reveal is public.

**Host identity** (`opening`, `playing`; seats 0 / 1 / spectator; same three sizes)
- No HOST badge on the game page; YOU markers stay. More keeps host-only entries; Members shows the real host.
- The RoomPanel uses the board's parchment / wood palette (surface `#f4ebd8`), checked by `platform/web/src/components/game/more-menu.browser-check.mjs`.

**Rules reader and keyboard**
- RoomPanel settings, the eight-row keyboard guide, Rules chapters with notes and examples, and GameMenu rules.
- Both submitted preparation examples show as separate boxes in the in-game reader and the visible GameMenu reader at all three sizes. On mobile, GameMenu first switches from Join/Create to its Rules tab.
- Keyboard separates focus, preview, confirmation and Escape, including `O` and dialog guards.
- Leaderboard: a separate injected public terminal view checks the 15-step path around a wall against the engine and places the 8-step player ahead. This isolates the display calculation; it does not replay an endgame.
- Review records: [board](../i18n/reviews/026-treasure-hunt-board-applied.md), [errors and records](../i18n/reviews/027-treasure-hunt-feedback-applied.md), [rules](../i18n/reviews/028-treasure-hunt-rules-applied.md), [rules wording](../i18n/reviews/029-treasure-hunt-rules-style-draft.md). A Socket.IO integration test covers the real setup error and the spectator's confirmation record.

## Browser checks

| Script | Covers | Run |
|---|---|---|
| `games/treasure-hunt/frontend/copy-keyboard.browser-check.mjs` | Rules, keyboard and settings on `opening`, `partial-setup`, `playing`, `moving`, `game-over` at 300x650, 568x320, 1440x900, participant and spectator. Client payloads are applied to the real engine and its filtered state is injected through the dev channel. | `node games/treasure-hunt/frontend/copy-keyboard.browser-check.mjs`; `TREASURE_HUNT_DEV_URL` (default `http://127.0.0.1:5191`). Screenshots go to the OS temp directory. |
| `games/treasure-hunt/frontend/host-identity.browser-check.mjs` | Host badge, YOU marker, More and Members | `node games/treasure-hunt/frontend/host-identity.browser-check.mjs`; `TREASURE_HUNT_DEV_URL` (default `http://localhost:5174`) |

## Gotchas and limits

- Roster: 2-3 players, default 2. `game-over` stays at exactly 2 (that winning path reaches You's treasure). The third player's setup is added only when three play.
- View frames do not test real Socket delivery. The identity checks verify UI permissions only; they do not run management actions on a live server. Physical devices are separate acceptance.
