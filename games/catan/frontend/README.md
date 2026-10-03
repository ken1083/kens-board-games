# Catan map — frontend integration

Drop-in replacement for the photo-stamp hex tiles in `games/catan/frontend/`.
Pure SVG, ~25 KB total payload, redundantly-encoded for color-blind viewers.

## File layout

Copy these into your codebase as follows:

```
games/catan/frontend/
├── Board.jsx                  ← replaces existing Board.jsx
├── components/
│   ├── theme.js
│   ├── TerrainTile.jsx
│   ├── SeaTile.jsx
│   ├── Pieces.jsx             ← Settlement, City, Road, Robber
│   └── Tokens.jsx             ← NumberToken, PortBadge
└── assets/                    ← (delete — no longer used)
```

After copying, delete the `assets/` directory and its 6 PNG files.

## What changes vs the old Board.jsx

- No image imports, no PNG round-trips. All visuals are inline SVG components.
- Full island layout — adds an outer ring of 18 sea hexes and 9 ports.
- Reads new optional fields from `gameState`:
  - `seaMap` — array of `{q, r}` for outer water (defaults to standard ring)
  - `ports` — array of `{q, r, edge, ratio, resource}`
  - `settlements`, `cities` — array of `{q, r, vertex, color}`
  - `roads` — array of `{q, r, edge, color}`
  - `robberHex` — `{q, r}` (defaults to the desert hex)
- The board renders even when `gameState` is empty — same fallback pattern as before.

## Game-state schema (for backend reference)

```js
{
  map: [{ q, r, terrain: 'FOREST', number: 6 }, …],
  seaMap: [{ q, r }, …],
  ports: [{ q, r, edge: 0–5, ratio: '3:1' | '2:1', resource: 'WHEAT' | null }, …],
  settlements: [{ q, r, vertex: 0–5, color: 'red' | 'blue' | 'orange' | 'purple' }, …],
  cities:      [{ q, r, vertex: 0–5, color }, …],
  roads:       [{ q, r, edge:   0–5, color }, …],
  robberHex:   { q, r },
  phase, message,
}
```

### Vertex & edge indices

For a pointy-top hex with vertex 0 at the top:

```
        0
      ╱   ╲
    5       1
    │       │
    4       2
      ╲   ╱
        3
```

Edges are between consecutive vertices, e.g. edge 0 connects vertex 0 → vertex 1.

## Player colors

| color    | L  | OKLCH                  | notes                                |
| -------- | -- | ---------------------- | ------------------------------------ |
| `orange` | 72 | `oklch(0.72 0.17 55)`  | warm, light                          |
| `red`    | 55 | `oklch(0.55 0.20 25)`  | warm, dark                           |
| `purple` | 50 | `oklch(0.50 0.18 305)` | violet, well separated from blue     |
| `blue`   | 48 | `oklch(0.48 0.15 250)` | cool, mid-dark                       |

All 4 colors sit on different L steps so they stay distinguishable under
deuteranopia, protanopia, and grayscale stress tests. Colors are assigned
in join-order: 1st player → red, 2nd → blue, 3rd → orange, 4th → purple.

## Tweaking

- Hex size — change `SIZE` in `theme.js` (default 55, matches old Board.jsx).
- Terrain colors — `TERRAIN_PALETTE` in `theme.js`.
- Player colors — `PLAYER_COLORS` in `theme.js`.
- Hex border — `HEX_BORDER` / `HEX_BORDER_WIDTH` in `theme.js`.

## Implemented responsive HUD

Resource/development cards, dice and interaction overlays are implemented. See
[responsive maintenance](RESPONSIVE_MAINTENANCE.md) for current frontend ownership,
shared navigation contracts and panel behavior, and [responsive UI status](../RESPONSIVE_UI.md)
for viewport ranges, acceptance decisions and remaining physical-device checks.
