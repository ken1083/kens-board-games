# Catan Phase 3 — Setup Placement Design

**Date:** 2026-05-22
**Scope:** Phase 3 of `games/catan/plan.md` — opening placement (`SETUP_ROUND_1` + `SETUP_ROUND_2`), end-to-end (backend engine + frontend UX).
**Status:** Approved design; ready for implementation plan.

---

## 1. Goal

Make Catan's opening placement fully playable in-browser. By the end of this phase, a 2–4 player room must be able to:

1. Click through the snake-order placement of two settlements + two roads per player.
2. Receive the round-2 resource bootstrap automatically.
3. End up in `TURN_START` with the random starting player active, ready for Phase 4 (roll/produce/robber, not in scope here).

No dice, no building from resources, no dev cards, no trade — those are Phase 4+.

---

## 2. State machine & turn order

### 2.1 Random starting player

`initializeGame` picks `startPlayerIndex = Math.floor(rng() * N)` and stores it on `gameState.startPlayerIndex`. `currentPlayerIndex` is initialized to `startPlayerIndex`.

`rng` is injectable via an options object for tests: `initializeGame(players, roomData, { rng = Math.random } = {})`.

### 2.2 Snake order

Phase 1 (forward): advance via `nextIdx = (currentPlayerIndex + 1) % N` after each player finishes their pair (settlement + road).

- When the player whose turn just ended is `(startPlayerIndex - 1 + N) % N` (the "last" player in round 1), do **not** advance the index. Instead, switch `phase` to `SETUP_ROUND_2`, leaving `currentPlayerIndex` on the same player — they take the first round-2 turn (standard Catan snake).

Phase 2 (reverse): advance via `prevIdx = (currentPlayerIndex - 1 + N) % N` after each pair.

- When the player whose turn just ended is `startPlayerIndex` (the "last" player in round 2), switch `phase` to `TURN_START`. `currentPlayerIndex` stays on `startPlayerIndex` — the random starter rolls first.

### 2.3 Intra-turn sub-state: `pendingSetupRoad`

A new field on `gameState`:

```js
pendingSetupRoad: null | { q: number, r: number, vertex: number }
```

- `null` → player must place a settlement (`PLACE_SETTLEMENT`); `PLACE_ROAD` is rejected.
- `{q, r, vertex}` → player must place a road touching that settlement (`PLACE_ROAD`); `PLACE_SETTLEMENT` is rejected.

Set on accepted `PLACE_SETTLEMENT`. Cleared on accepted `PLACE_ROAD`, at which point the turn advances per §2.2.

No additional phase is required — `pendingSetupRoad` is the only intra-turn state.

### 2.4 Worked example (N=4, startPlayerIndex=2)

- Round 1 order: 2 → 3 → 0 → 1
- Round 2 order: 1 → 0 → 3 → 2
- Main phase starts: player 2 rolls first

---

## 3. Actions & validation

### 3.1 New action types

Add to `ACTIONS` in `games/catan/shared/constants.js`:

```js
PLACE_SETTLEMENT: 'PLACE_SETTLEMENT',
PLACE_ROAD:       'PLACE_ROAD',
```

`PHASE_ACTIONS[SETUP_ROUND_1]` and `PHASE_ACTIONS[SETUP_ROUND_2]` already whitelist these — no change there.

Action payload shapes:

```js
PLACE_SETTLEMENT  { q, r, vertex }   // 0..5
PLACE_ROAD        { q, r, edge }     // 0..5
```

### 3.2 `processAction` pre-gate

Every action enters a common pre-gate, in order:

1. **Phase whitelist** — reject `WRONG_PHASE` if `action.type` not in `PHASE_ACTIONS[gameState.phase]`.
2. **Turn ownership** — reject `NOT_YOUR_TURN` if `playerId !== players[currentPlayerIndex].id`.
3. **Sub-state** — for setup:
   - `PLACE_SETTLEMENT` requires `pendingSetupRoad === null`, else `MUST_PLACE_ROAD`.
   - `PLACE_ROAD` requires `pendingSetupRoad !== null`, else `MUST_PLACE_SETTLEMENT`.
4. **Placement legality** — delegate to validators in `games/catan/shared/placementRules.js`:
   - `canPlaceSettlement(state, color, q, r, vertex, { ignoreRoadRule: true })` → else `INVALID_SETTLEMENT_SPOT`.
   - `canPlaceSetupRoad(state, color, q, r, edge, pendingSetupRoad)` → else `INVALID_ROAD_SPOT`.

Validators already exist and are unchanged.

### 3.3 Mutations on accepted `PLACE_SETTLEMENT`

1. Push `{ q, r, vertex, color }` onto `gameState.settlements`.
2. Increment `players[currentPlayerIndex].score` by 1.
3. **If `phase === SETUP_ROUND_2`**, perform the round-2 resource bootstrap (§4).
4. Set `pendingSetupRoad = { q, r, vertex }`.
5. Emit system chat message (§5).

### 3.4 Mutations on accepted `PLACE_ROAD`

1. Push `{ q, r, edge, color }` onto `gameState.roads`.
2. Clear `pendingSetupRoad = null`.
3. Advance turn / phase per §2.2.
4. Emit system chat message (§5). If the phase changed to `TURN_START`, emit an additional "setup complete, X 先掷骰" message.

---

## 4. Round-2 resource bootstrap

Triggered inline during the `PLACE_SETTLEMENT` mutation, only when `phase === SETUP_ROUND_2`.

For each of the (up to 3) hexes incident to the just-placed vertex:

1. Look up the hex in `gameState.map` by `(q, r)`.
2. Skip if the hex is missing (off-map), is `DESERT`, or has no terrain.
3. Map terrain → resource (`FOREST → WOOD`, `HILLS → BRICK`, `PASTURE → SHEEP`, `FIELDS → WHEAT`, `MOUNTAINS → ORE`).
4. If `gameState.bank[resource] >= 1`: deduct 1 from `bank`, add 1 to `players[currentPlayerIndex].resources[resource]`.
5. Else: skip this resource (consistent with the Phase 4 bank-exhaustion rule).

Resources granted are surfaced in the chat message (§5).

---

## 5. System chat messages

### 5.1 Platform change

Extend `platform/web/src/components/game/ChatPanel.jsx` so that **system messages only** (`msg.isSystem === true`) run their `text` through `parseInlineTokens` (already exported by `platform/web/src/components/game/InlineGlyph.jsx`). Player-to-player messages stay raw.

This is a one-time platform-side change that unlocks inline glyphs for system logs across all games, not just Catan.

### 5.2 Engine → dispatcher contract

`processAction` returns:

```js
{ success: true, chatMessages?: string[] }   // on success; 0..N messages
{ error: 'ERROR_CODE' }                       // on failure
```

For each entry in `chatMessages`, the dispatcher broadcasts a `NEW_CHAT_MESSAGE` event with `{ isSystem: true, sender: '系统', text: msg }` to all sockets in the room, alongside the usual `GAME_STATE_UPDATED`. The array form supports the round-2-final case where one accepted `PLACE_ROAD` produces two messages (the road placement + the "setup complete, X 先掷骰" transition).

The chat log is also appended on the server side so reconnecting clients see history (existing pattern).

### 5.3 Phase 3 message templates

Strings are Chinese, use `player.name` (the lobby-supplied display name), and embed inline tokens for glyphs:

- `PLACE_SETTLEMENT` (round 1):
  `{{settlement}} {playerName} 放置了村庄`
- `PLACE_SETTLEMENT` (round 2, with bootstrap):
  `{{settlement}} {playerName} 放置了村庄，获得 {{wood}}×1 {{wheat}}×1` (resource list omitted if empty)
- `PLACE_ROAD`:
  `{{road}} {playerName} 放置了道路`
- Phase transition to `TURN_START` (sent as a second message after the final road):
  `{{dice}} 开局摆放完成，{playerName} 先掷骰`

If no resources were actually granted in round 2 (e.g. all-desert neighbors, or bank exhausted), the message reads simply `{{settlement}} {playerName} 放置了村庄`.

---

## 6. Frontend wiring

### 6.1 `games/catan/frontend/Board.jsx`

Add derived flags (`youPlayer` is already computed in `Board.jsx:217`):

```js
const youSeatIndex = mergedState.players.findIndex(p => p.id === currentPlayerId);
const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
             || gameState.phase === PHASES.SETUP_ROUND_2;
const isYourTurn = mergedState.currentPlayerIndex === youSeatIndex;
```

Override `buildMode` during setup (the user cannot pick a mode — the engine dictates it):

```js
const effectiveBuildMode = isSetup && isYourTurn
    ? (gameState.pendingSetupRoad ? 'road-setup' : 'settlement-setup')
    : buildMode;
```

Hide `BottomDock`'s build menu during setup (it's irrelevant).

Action dispatch branches on the `-setup` suffix:

```js
const handlePlaceSettlement = (coords) => {
    sendAction(
        effectiveBuildMode === 'settlement-setup' ? ACTIONS.PLACE_SETTLEMENT : ACTIONS.BUILD_SETTLEMENT,
        coords
    );
    if (!isSetup) setBuildMode(null);
};
// same for handlePlaceRoad
```

### 6.2 `games/catan/frontend/components/InteractiveBoard.jsx`

Two new modes recognized in the highlight-computation block:

- `settlement-setup`: highlight every land vertex where `canPlaceSettlement(state, color, q, r, v, { ignoreRoadRule: true })` is true.
- `road-setup`: highlight every land edge where `canPlaceSetupRoad(state, color, q, r, e, state.pendingSetupRoad)` is true.

Click handlers stay the same (`onPlaceSettlement` / `onPlaceRoad`); only the legality predicate changes.

### 6.3 `TurnBanner` copy

Three new strings, driven by `phase` + `pendingSetupRoad` + `isYourTurn`:

- Your turn, no pending road: `第 1 轮摆放 — 请放置你的村庄` / `第 2 轮摆放 — 请放置你的村庄`
- Your turn, road pending: `第 1 轮摆放 — 请放置一条道路` / `第 2 轮摆放 — 请放置一条道路`
- Other player's turn: `等待 {playerName} 摆放...`

---

## 7. Error feedback

Engine returns `{ error: CODE }`; dispatcher relays via `GAME_ERROR` to the originating socket only (existing behavior). `GameErrorBanner` in `Board.jsx` already renders these.

Phase 3 error codes:

| Code | When |
|---|---|
| `WRONG_PHASE` | action type not in `PHASE_ACTIONS[phase]` |
| `NOT_YOUR_TURN` | not the current player |
| `MUST_PLACE_ROAD` | sent `PLACE_SETTLEMENT` while `pendingSetupRoad` set |
| `MUST_PLACE_SETTLEMENT` | sent `PLACE_ROAD` while `pendingSetupRoad === null` |
| `INVALID_SETTLEMENT_SPOT` | failed `canPlaceSettlement` |
| `INVALID_ROAD_SPOT` | failed `canPlaceSetupRoad` |

Errors are not chat-broadcast — they're private to the offender. Under normal UI play they should be unreachable (the highlight layer already filters out illegal spots); they exist as a server-side guard against client tampering or races.

---

## 8. Testing

### 8.1 Unit tests — `games/catan/backend/engine.test.js` (new file)

- Seeded RNG: starting player is deterministic.
- Snake order traces for N=2, N=3, N=4 (full round 1 + round 2 + transition to `TURN_START`).
- Distance rule rejection (adjacent settlement).
- Road-must-touch-just-placed-settlement rejection.
- Round-2 resource bootstrap: correct resources granted, bank decremented, desert skipped.
- Bank exhaustion: pre-set bank to 0 for one resource; verify skip, no negative balance.
- VP increment per settlement.
- Each placement returns a `chatMessage`.
- `WRONG_PHASE` / `NOT_YOUR_TURN` / `MUST_PLACE_ROAD` / `MUST_PLACE_SETTLEMENT` / `INVALID_*_SPOT` rejections.

### 8.2 Integration tests — `platform/server/src/index.integration.test.mjs`

Synthetic-registry pattern with the real catan engine injected (consistent with existing tests):

- Full happy-path 3-player setup ending at `phase === TURN_START`.
- Assert `NEW_CHAT_MESSAGE` events fire with `isSystem: true` for each placement plus the final transition.
- Assert per-player state shape is what clients will receive (full state for now; Phase 9 will redact).

---

## 9. Files touched

**Modified:**

- `games/catan/shared/constants.js` — add `PLACE_SETTLEMENT` / `PLACE_ROAD` to `ACTIONS`.
- `games/catan/backend/engine.js` — `initializeGame` random starter + RNG seam + `pendingSetupRoad` field; implement `processAction` for setup.
- `games/catan/frontend/Board.jsx` — setup-aware `buildMode` override, dispatch branch, hide build menu during setup, banner copy wiring.
- `games/catan/frontend/components/InteractiveBoard.jsx` — `settlement-setup` / `road-setup` highlight modes.
- `games/catan/frontend/components/hud/TurnBanner.jsx` — setup-aware copy.
- `platform/web/src/components/game/ChatPanel.jsx` — `parseInlineTokens` for system messages.
- `platform/server/src/index.js` (or wherever the dispatcher lives) — relay `chatMessage` from engine result into `NEW_CHAT_MESSAGE`.
- `platform/server/src/index.integration.test.mjs` — Catan setup test cases.

**Added:**

- `games/catan/backend/engine.test.js` — unit tests for setup.

**Unchanged (referenced):**

- `games/catan/shared/placementRules.js` — validators already complete.
- `games/catan/shared/hexGeometry.js` — geometry already complete.
- `games/catan/backend/mapGenerator.js` — map generation already complete.

---

## 10. Out of scope (deferred)

- Disconnect/reconnect during setup: existing session-resilience guarantees handle it (the session is keyed by stable `playerId`, the engine state persists). No special handling.
- Undo / take-back of a misplaced settlement before placing the road. Not in MVP — players must place carefully.
- Animations for "settlement appearing" / "road drawing in". The pieces just appear. Phase 11 (art polish) may add this.
- Spectator view differences. Spectators see the same board + chat as players.
- 2-player variant special rules beyond `vpToWin = 15`. Snake order works identically.
