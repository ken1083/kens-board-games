# Dev Preview System

A **dev-only** Lobby panel that lets you inspect any game's UI in a static mid-game state without spinning up a real multiplayer session. Server is never involved.

> Gated by `import.meta.env.DEV` — entirely tree-shaken from production builds.

---

## How it works

```
Lobby
 └─ <DevPreviewPanel />          (platform/web/src/components/DevPreviewPanel.jsx)
     └─ getAllPreviewScenarios()  (platform/web/src/lib/previewRegistry.js)
         └─ Vite eager glob → games/*/frontend/previewState.js
                                  (one file per game, optional)
```

1. **Auto-discovery**: `previewRegistry.js` uses `import.meta.glob` to find every `games/*/frontend/previewState.js` at build time. No registration required — just add the file.
2. **Scenario definition**: Each file exports `getPreviewScenarios({ A, B })` that returns an array of scenario objects with a `gameState` and `room` snapshot.
3. **Navigation**: Clicking a scenario navigates to `/{gameId}/PREVIEW/play` via React Router with `location.state = { gameState, room, preview: true }`.
4. **Socket no-op**: `Game.jsx` detects `location.state.preview` and calls `setPreviewMode(true)` (in `platform/web/src/core/services/socket.js`), which makes all `socket.emit` calls silently no-ops for the lifetime of that page visit.
5. **Perspective toggle**: The panel has an `A · B` toggle (persisted to `localStorage`) that swaps which abstract seat gets the viewer's real `playerId`. Useful for checking both sides of hidden-information games.

---

## File roles

| File | Role |
|---|---|
| `platform/web/src/lib/previewRegistry.js` | Vite glob discovery + `getAllPreviewScenarios()` |
| `platform/web/src/components/DevPreviewPanel.jsx` | Panel UI, perspective toggle, card list |
| `platform/web/src/pages/Game.jsx` | Reads `location.state.preview`, calls `setPreviewMode()` |
| `platform/web/src/core/services/socket.js` | `setPreviewMode()` / `isPreviewMode()` exports |
| `games/[id]/frontend/previewState.js` | Per-game scenario definitions (optional) |

---

## Adding preview scenarios to a game

Create `games/[game-id]/frontend/previewState.js`:

```js
// games/my-game/frontend/previewState.js

export function getPreviewScenarios({ A, B }) {
    return [
        {
            id: 'mid-game',                          // unique within this game
            label: '中局 · 某个状态',
            description: '简短的 tooltip 说明',
            seats: { A: '红方 (P1)', B: '蓝方 (P2)' }, // optional seat labels
            gameState: {
                // full game state — same shape as what the backend produces
                phase: 'PLAYING',
                players: [
                    { id: A, name: '红方 You', /* ... */ },
                    { id: B, name: '蓝方 Opp', /* ... */ },
                ],
                // ...
            },
            room: {
                id: 'PREVIEW',
                hostId: A,
                gameId: 'my_game',          // must match game-registry id
                status: 'playing',
                settings: {},
                players: [
                    { playerId: A, name: '红方 You', seated: true },
                    { playerId: B, name: '蓝方 Opp', seated: true },
                ],
            },
        },
    ];
}
```

### Rules
- `A` and `B` are real player UUIDs injected by the registry — use them as `id` / `playerId` wherever the game state expects a player identifier.
- The viewer's real `playerId` is bound to whichever seat (`A` or `B`) the perspective toggle selects. The other seat gets a stable placeholder ID (`'preview-opp'`).
- `gameState` shape must match what the game's frontend component expects to receive as the `gameState` prop.
- `room` shape must match what the platform passes as the `room` prop (or whatever the game's page reads from `location.state`).
- The file is **entirely optional** — omitting it just means the game won't appear in the panel.

---

## Enable / disable controls

### Global (all games)

| Goal | Action |
|---|---|
| Production — no panel at all | Automatic (Vite tree-shakes it) |
| Dev — hide panel temporarily | Comment out `<DevPreviewPanel />` in `Lobby.jsx` |

### Per game

| Goal | Action |
|---|---|
| Remove game from panel | Delete `games/[id]/frontend/previewState.js` |
| Temporarily hide all scenarios | Return `[]` from `getPreviewScenarios` |
| Keep file but respect `enabled` flag | Already enforced — registry entries with `enabled: false` are skipped by `previewRegistry.js` |

### Per scenario

Comment out the scenario from the returned array in `previewState.js`:

```js
export function getPreviewScenarios({ A, B }) {
    return [
        midGame({ A, B }),
        // edgeCase({ A, B }),   ← hidden
        endGame({ A, B }),
    ];
}
```

---

## Vite glob caveat

`import.meta.glob` does **not** resolve Vite path aliases (`@games`, `@shared`, etc.). The pattern in `previewRegistry.js` uses a literal relative path from `platform/web/src/lib/`:

```js
import.meta.glob('../../../../games/*/frontend/previewState.js', { eager: true })
```

If the repo layout ever changes, update this path accordingly.

---

## Existing scenarios (as of 2026-05)

| Game | Scenarios |
|---|---|
| Battle Line | `mid-tactics` · `scout-9-cards` · `endgame-winner` |
| Treasure Hunt | `mid-place-x` · `mid-move` · `endgame-winner` |
| Marrakech | `mid-turn-assam` · `mid-pay-tax` · `endgame-winner` |
