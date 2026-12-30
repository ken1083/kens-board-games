# Marrakech dev notes

Scenarios live in `games/marrakech/frontend/devScenarios.js`; the list is at `/dev?game=marrakech`.
General rules: [Dev scenarios guide](../dev-scenarios.md).

## Start here

| Task | URL |
|---|---|
| Direction choice | `/dev/marrakech/opening?mode=view&seat=0` |
| Roll | `/dev/marrakech/ready-to-roll` |
| Tax / payment | `/dev/marrakech/payment-phase` |
| Rug placement with a bankrupt player | `/dev/marrakech/mid-game-bankrupt` |
| Finished game | `/dev/marrakech/game-over` (also `game-over-winner-bankrupt`) |
| Dice animation | `/dev/marrakech/dice-roll-animation` |
| Player Intel layout | `/dev/marrakech/player-intel-2p-bankrupt`, `player-intel-3p-bankrupt`, `player-intel-4p-bankrupt` |
| Spectator | add `mode=view&seat=spectator` to any scenario |
| Other languages | add `locale=en`, `zh-TW` or `zh-CN` |

## What to check

**Spectator** (`opening`, `ready-to-roll`, `payment-phase`, `mid-game-bankrupt`, `game-over` with `seat=spectator`)
- A centred status message sits inside the existing action dock. No game-action buttons and no selectable cells. The ranking trigger stays in the finished dock.
- Sizes 320x568, 568x320, 1440x900. Compare with seat 0: participant controls remain.
- The server projection strips every player's `rugInventory`; public counts stay visible.

**Host identity** (`opening?mode=view`, seats 0 / 1 / spectator, same three sizes)
- No HOST badge on the game page; YOU stays. Host-only actions are in More; the host tag is in Members.
- The RoomPanel uses the sand / wood / terracotta palette (surface `#fff8e7`). The shared `platform/web/src/components/game/more-menu.browser-check.mjs` checks the computed theme tokens (Treasure Hunt uses its parchment palette).

**Rules reader and copy** (GameMenu and in-game reader)
- Five rule chapters with notes and examples; the settings text describes 2-4 players; ten keyboard rows; the publisher PDF link shows in both the menu and the in-game reader.
- The payment chapter uses `callouts`: two notes and two examples, in note / example / note / example order. The unimplemented-variant notice must not appear in player rules.
- `/dev-ui/rules/formats` demonstrates the shared rule formats, including repeated and interleaved notes and examples.

**Keyboard**
- Focus and selection are separate. Directions and full rugs confirm, roll and pay work, local previews cancel, selection survives a panel closing. Modified Enter, animation and other players' actions are blocked.

## Browser checks

| Script | Covers | Run |
|---|---|---|
| `games/marrakech/frontend/copy-keyboard.browser-check.mjs` | Copy, rules, keyboard on `opening`, `ready-to-roll`, `payment-phase`, `mid-game-bankrupt`, `game-over` at 300x650, 568x320, 1440x900, participant and spectator. Frontend payloads are applied to the real engine with a deterministic roll. | `node games/marrakech/frontend/copy-keyboard.browser-check.mjs`; `MARRAKECH_DEV_URL` (default `http://127.0.0.1:5191`) |
| `platform/web/src/components/game/more-menu.browser-check.mjs` | More menu across all enabled games; theme tokens | `CATAN_DEV_URL` (default `http://localhost:5173`) |

## Gotchas and limits

- Roster: 2-4 players. Bankruptcy comparisons (`game-over-winner-bankrupt`, `mid-game-bankrupt`) need 3-4. Each numbered `player-intel-Np-bankrupt` keeps its count.
- View frames do not test real Socket delivery or physical mobile keyboards. Physical devices and Safari are separate acceptance.
