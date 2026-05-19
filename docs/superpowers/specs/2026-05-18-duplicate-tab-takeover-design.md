# Duplicate-Tab Takeover — Design

**Date:** 2026-05-18
**Status:** Approved, pending implementation plan
**Related:** Problems.md M1 (duplicate-tab bullet), follows 2026-05-18-room-session-resilience-design.md

## Problem

After the session-resilience fix, a player who opens the same room in two browser tabs ends up with one "real" tab (the newer one, whose socket owns the session) and one "ghost" tab (the older one). The ghost tab can still emit actions and they may succeed server-side, but per-player broadcasts (`emitPerPlayer`) target only the active socketId — so the ghost tab's UI silently goes stale. There is no signal to the user that anything is wrong.

The desired behavior: enforce a single active socket per player. When a newer tab takes over, the older tab visibly enters an "inactive" state with a clear message and recovery actions.

## Goals

- Detect duplicate-tab takeover server-side and notify the superseded tab.
- The superseded tab shows a full-screen overlay explaining the situation and offering recovery actions.
- A user who refreshes the inactive tab makes that tab the new active one (the previously-active tab is then superseded, symmetrically).
- Refresh (single tab) is unchanged — no overlay flashes during normal refresh.

## Non-Goals

- Multi-socket-per-player sync (keeping both tabs live with mirrored state) — explicitly rejected as too complex.
- Cross-device coordination beyond what falls out for free (whichever device most recently emitted REJOIN_ROOM wins).
- Auth hardening (H1).
- Banner / modal alternatives — full-screen overlay was chosen.

## Design

### Server: emit `SESSION_TAKEOVER` to the superseded socket

A small helper invoked from `REJOIN_ROOM` and `JOIN_OR_CREATE_ROOM`, before each handler updates `playerSessions`:

```js
function notifyTakeover(playerId, currentSocket) {
    const prev = playerSessions.get(playerId);
    if (!prev) return;
    if (prev.socketId === currentSocket.id) return;
    const oldSocket = io.sockets.sockets.get(prev.socketId);
    if (oldSocket && oldSocket.connected) {
        oldSocket.emit('SESSION_TAKEOVER');
    }
}
```

Invariants:

- If no prior session existed → no-op.
- If the prior session is THIS socket (idempotent re-rejoin) → no-op.
- If the prior socket is gone (refresh case — already disconnected) → no-op. This is critical: it preserves the unchanged refresh experience.
- Otherwise the prior socket is alive and being superseded → emit `SESSION_TAKEOVER` on it.

The helper is called before `playerSessions.set(playerId, ...)` so it can read the old `socketId`. After the helper, the regular session update proceeds.

Call sites:

- `REJOIN_ROOM` handler — right before its `playerSessions.set`.
- `JOIN_OR_CREATE_ROOM` handler — in both the create-branch and the join-branch, right before each `playerSessions.set`.

The `JOIN_OR_CREATE_ROOM` cases are less common (a user explicitly re-creating or re-joining from the menu while another tab still holds the room) but worth covering for consistency.

### Client: detect TAKEOVER, gate auto-reconnect, render overlay

Three additions, all in or around `socket.js` and `pages/Room.jsx` + `pages/Game.jsx`.

**`platform/web/src/core/services/socket.js` — module-level inactive flag + subscriber list**

```js
let isInactiveTab = false;
const inactiveListeners = new Set();

export function isInactiveTabActive() {
    return isInactiveTab;
}

function setInactiveTab(value) {
    if (isInactiveTab === value) return;
    isInactiveTab = value;
    for (const l of inactiveListeners) l(value);
}

export function subscribeInactiveTab(listener) {
    inactiveListeners.add(listener);
    return () => inactiveListeners.delete(listener);
}

socket.on('SESSION_TAKEOVER', () => {
    setInactiveTab(true);
});
```

The existing `socket.on('connect', ...)` listener is modified:

```js
socket.on('connect', () => {
    if (isInactiveTab) return;          // ← new gate
    if (lastRoomContext) {
        socket.emit('REJOIN_ROOM', lastRoomContext);
    }
});
```

The gate is essential: an inactive tab's socket may auto-reconnect on a network blip. Without the gate, it would re-emit REJOIN_ROOM and take the session BACK from the active tab — endless ping-pong. With the gate, the inactive tab stays quiet until the user explicitly refreshes (which discards the flag along with the JS context).

**`platform/web/src/hooks/useTabActive.js` — new tiny hook**

```js
import { useEffect, useState } from 'react';
import { isInactiveTabActive, subscribeInactiveTab } from '@services/socket';

export function useTabActive() {
    const [active, setActive] = useState(() => !isInactiveTabActive());
    useEffect(() => subscribeInactiveTab((inactive) => setActive(!inactive)), []);
    return active;
}
```

**`platform/web/src/components/InactiveTabOverlay.jsx` — new full-screen overlay**

A full-screen, dim-background overlay with a centered card containing:
- Title: "此标签页已停用" (this tab is suspended)
- Message: "您在另一个标签页中打开了相同的房间。该标签页现在已成为活跃会话。"
- Hint: "刷新本标签页可让此标签页重新成为活跃会话；或关闭此标签页。"
- Two buttons:
  - 刷新本标签页 → `window.location.reload()`. Reload destroys JS context → `isInactiveTab` resets to `false` → fresh REJOIN_ROOM on mount → the previously-active tab becomes inactive.
  - 关闭标签页 → calls `window.close()`. Browsers will block `window.close()` unless the tab was script-opened, so the overlay's secondary text also includes "如未关闭，请手动关闭" so the user has a fallback.

The overlay has `pointer-events: auto` and `z-50`, blanketing all interactive UI. The underlying page's stale state remains rendered beneath, dimmed; the user cannot interact with it. Therefore no per-handler emit-gating is required — the overlay's pointer-events alone prevent further actions from this tab.

**`platform/web/src/pages/Room.jsx` and `platform/web/src/pages/Game.jsx` — mount the overlay conditionally**

Each page wraps its existing render with:

```jsx
const isActive = useTabActive();
return (
    <>
        {!isActive && <InactiveTabOverlay />}
        {/* existing JSX */}
    </>
);
```

Only these two pages render the overlay because only these two pages have a live session worth defending. GameMenu / Lobby do not need it.

### State flow (worked example, two tabs)

1. Tab A: in room. `playerSessions[X] = {..., socketId: A}`. Tab A's `isInactiveTab = false`.
2. Tab B: user opens same URL. socketB auto-connects → Room.jsx mounts → emits REJOIN_ROOM.
3. Server: `notifyTakeover` sees `prev.socketId = A`, `A` socket alive → emits `SESSION_TAKEOVER` to socketA. Then updates session to B.
4. Tab A: `socket.on('SESSION_TAKEOVER')` fires → `setInactiveTab(true)` → subscribers (Room.jsx via useTabActive) re-render with `isActive = false` → overlay mounts.
5. Tab A user clicks "刷新本标签页" → `window.location.reload()` → JS context reset → fresh Room.jsx mount → REJOIN_ROOM emitted → server: `notifyTakeover` now sees `prev.socketId = B`, socketB alive → emits `SESSION_TAKEOVER` to Tab B → Tab B's overlay mounts.
6. Symmetry achieved.

### Refresh-only case (verifies no regression)

1. Tab A: in room. `playerSessions[X] = {..., socketId: A}`.
2. User hits Ctrl-R on Tab A.
3. socketA disconnects → server's `disconnect` handler runs, marks offline, removes session entry (since `session.socketId === A`).
4. New page loads → socketA' auto-connects → REJOIN_ROOM emitted.
5. Server: `notifyTakeover` finds **no `prev` entry** (it was removed in step 3) → no-op. No spurious TAKEOVER. Good.

If timing is reversed (new socketA' connects + REJOIN_ROOM before the old socketA's disconnect fires):

1. socketA' connects, REJOIN_ROOM fires.
2. Server: `notifyTakeover` sees `prev.socketId = A`, but `io.sockets.sockets.get(A).connected` is true (in transit toward disconnected, but Socket.io still sees it as connected) → emits SESSION_TAKEOVER to socketA.
3. socketA receives the event, but the page is about to unload anyway. The handler may briefly set `isInactiveTab = true` on a dying JS context — no user-visible effect.
4. socketA's disconnect lands; stale-socket guard from Phase 1 ensures no online flip.

This edge case is benign: the dying tab receiving a TAKEOVER it can't act on does nothing harmful.

## Tests

### Server-side (vitest integration)

Add to `platform/server/src/index.integration.test.mjs`, in or near the existing "Session resilience" describe block:

1. **Duplicate-tab emits TAKEOVER to old socket.** Connect socketA with playerId X, join room. Without disconnecting socketA, connect socketB with same playerId X. Listen for `SESSION_TAKEOVER` on socketA. Emit REJOIN_ROOM from socketB. Expect socketA to receive `SESSION_TAKEOVER` within a short timeout.

2. **Refresh path does NOT emit TAKEOVER.** Connect socketA, join. Disconnect socketA (wait briefly to let the server process). Connect socketB with same playerId. Register a listener for `SESSION_TAKEOVER` on socketB and any in-flight listener bookkeeping. Emit REJOIN_ROOM from socketB. Expect NO `SESSION_TAKEOVER` event on either side; the test should not see one within a small timeout.

### Client-side

Manual browser smoke test (no jsdom socket harness in this repo). Verify:

- Open two tabs to the same room → newer tab is normal, older tab shows overlay.
- Click "刷新本标签页" on the older tab → it reloads, becomes active; the other tab now shows the overlay.
- Click "关闭标签页" on the inactive tab → either closes or shows the manual-close hint.
- Disconnect-then-reconnect network on the inactive tab (DevTools throttle) → no ping-pong; overlay stays.
- Refresh a single tab (no second tab open) → no overlay flash.

## Files Touched

- `platform/server/src/index.js` — extract `notifyTakeover(playerId, socket)` helper; call it from `REJOIN_ROOM` and both branches of `JOIN_OR_CREATE_ROOM`.
- `platform/server/src/index.integration.test.mjs` — 2 new tests inside the session-resilience describe.
- `platform/web/src/core/services/socket.js` — `isInactiveTab` module state, `setInactiveTab` (internal), `isInactiveTabActive` (exported), `subscribeInactiveTab` (exported), TAKEOVER listener, connect-listener gate.
- `platform/web/src/hooks/useTabActive.js` — new hook.
- `platform/web/src/components/InactiveTabOverlay.jsx` — new component.
- `platform/web/src/pages/Room.jsx` — render the overlay conditionally.
- `platform/web/src/pages/Game.jsx` — same.

## Risks

- **`window.close()` blocked by browser** — mitigated by inline hint in the overlay.
- **Subscriber leak** — `subscribeInactiveTab` returns an unsubscribe; React `useEffect` uses it for cleanup. Standard pattern.
- **Race between TAKEOVER arrival and overlay mount** — TAKEOVER sets the module flag synchronously and notifies subscribers; React schedules a re-render. Worst case: a few hundred ms of stale interactive UI before the overlay covers it. The user might click something during that window, but per-player redaction means even successful emits don't expose any data they shouldn't see; and the takeover state is brief.

## Open Questions

None. Approved 2026-05-18.
