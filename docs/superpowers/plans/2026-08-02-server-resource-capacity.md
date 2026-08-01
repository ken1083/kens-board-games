# Server Resource Capacity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce approved server-wide socket, per-game room, per-room member, persistence-restore, and reaction-key capacity limits.

**Architecture:** A server-only constants module supplies `500 / 50 / 20`. Enforcement lives at the shared resource owners: Engine.IO for sockets, RoomManager for rooms and members, RoomPersistence for restored state, and the existing fixed-window limiter for reactions.

**Tech Stack:** Node.js 22, Express, Socket.IO 4.8.3, Vitest 4.1.6.

## Global Constraints

- `MAX_LIVE_SOCKETS = 500` independently of rooms.
- `MAX_ROOMS_PER_GAME = 50`.
- `MAX_ROOM_MEMBERS = 20`, including players, spectators, and offline identities.
- Existing identities may reconnect to a full room; new identities may not.
- No new dependency, eviction policy, environment-variable parser, or frontend change.

---

### Task 1: Room and member capacity

**Files:**
- Create: `platform/server/src/resourceLimits.js`
- Modify: `platform/server/src/core/RoomManager.js`
- Modify: `platform/server/src/handlers/roomHandlers.js`
- Test: `platform/server/src/core/RoomManager.test.mjs`

**Interfaces:**
- Produces: named constants `MAX_LIVE_SOCKETS`, `MAX_ROOMS_PER_GAME`, `MAX_ROOM_MEMBERS`.
- Changes: `RoomManager.createRoom(...)` returns `null` at capacity.
- Changes: `RoomManager.joinRoom(...)` returns `{ error }` for room/member capacity.

- [ ] **Step 1: Write failing RoomManager tests** for room 51, per-game independence, member 21, and full-room reconnection.
- [ ] **Step 2: Run `npm.cmd test -- platform/server/src/core/RoomManager.test.mjs`** and confirm the new assertions fail because no capacity branches exist.
- [ ] **Step 3: Add the constants and minimal RoomManager guards**, counting only rooms with the requested `gameType` and checking an existing member before the member ceiling.
- [ ] **Step 4: Handle `createRoom() === null` in the socket handler** with a failed acknowledgement; reuse existing `result.error` handling for join.
- [ ] **Step 5: Re-run the focused RoomManager tests** and confirm they pass.

### Task 2: Persistence restore capacity

**Files:**
- Modify: `platform/server/src/core/RoomPersistence.js`
- Test: `platform/server/src/core/RoomPersistence.test.mjs`

**Interfaces:**
- Consumes: `MAX_ROOMS_PER_GAME`, `MAX_ROOM_MEMBERS`.
- Produces: `load()` restores at most 50 rooms per game and never restores an over-member room.

- [ ] **Step 1: Write failing load tests** using literal snapshots with 51 rooms and 21 members.
- [ ] **Step 2: Run `npm.cmd test -- platform/server/src/core/RoomPersistence.test.mjs`** and confirm the restored counts exceed the limits.
- [ ] **Step 3: Add load-time guards** before mutating timestamps or inserting rooms; skip and warn on excess state.
- [ ] **Step 4: Re-run the focused persistence tests** and confirm they pass.

### Task 3: Live socket capacity

**Files:**
- Modify: `platform/server/src/index.js`
- Test: `platform/server/src/index.integration.test.mjs`

**Interfaces:**
- Consumes: `MAX_LIVE_SOCKETS`.
- Produces: handshake rejection at the limit and immediate close for concurrent overflow.

- [ ] **Step 1: Mock only `MAX_LIVE_SOCKETS` to 8 in the integration test file** and add a real-server test that connects eight clients sequentially and observes rejection of the ninth.
- [ ] **Step 2: Run `npm.cmd test -- platform/server/src/index.integration.test.mjs`** and confirm the ninth connection currently succeeds.
- [ ] **Step 3: Add the Engine.IO count check to `allowRequest` and an overflow guard on Engine.IO connection.**
- [ ] **Step 4: Re-run the integration test** and confirm the capacity behavior passes without affecting existing socket flows.

### Task 4: Bounded reaction cooldown

**Files:**
- Modify: `platform/server/src/handlers/context.js`
- Modify: `platform/server/src/handlers/gameHandlers.js`
- Modify: `platform/server/src/index.js`
- Test: `platform/server/src/index.integration.test.mjs`

**Interfaces:**
- Produces: `ctx.reactionLimiter` with `allow(playerId)` and `clear()`.
- Removes: `ctx.reactionTimes` and its indefinitely retained timestamp map.

- [ ] **Step 1: Keep the existing reaction relay/cooldown integration assertions as the behavioral test**; the existing limiter unit tests already prove hard `maxKeys` behavior.
- [ ] **Step 2: Replace `reactionTimes` with `createFixedWindowLimiter({ limit: 1, windowMs: 1500, maxKeys: MAX_LIVE_SOCKETS })`.**
- [ ] **Step 3: Update the reaction handler to call `reactionLimiter.allow(playerId)` and clear it during server stop.**
- [ ] **Step 4: Run the focused integration tests** and confirm reaction throttling remains green.

### Task 5: Review and verification

**Files:**
- Modify: `CODEBASE_SECURITY_REVIEW.md`

**Interfaces:**
- Produces: Issue 10 marked resolved with exact enforced limits and test locations.

- [ ] **Step 1: Update finding 10** with the enforcement summary and concrete rejection examples.
- [ ] **Step 2: Run `npm.cmd test`** and require all files/tests to pass.
- [ ] **Step 3: Run `npm.cmd run build`** and require exit code 0.
- [ ] **Step 4: Inspect `git diff --check`, `git status --short`, and the final diff** to confirm no temporary or unrelated files are included.
- [ ] **Step 5: Commit the scoped implementation and documentation** on `agent/issue10-resource-limits`.

