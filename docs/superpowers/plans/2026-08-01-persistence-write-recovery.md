# Persistence Write Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let room snapshot persistence recover on the next write after one filesystem failure.

**Architecture:** Preserve the existing serialized atomic writer. Return each write attempt to its caller, but keep a caught promise as the internal queue tail so one rejection does not poison later work.

**Tech Stack:** Node.js 22, `fs`/`fs/promises`, Vitest

## Global Constraints

- Preserve `.tmp` plus rename atomic writes and strict serialization.
- Keep current failure logging; do not add retry or success-log machinery.
- Use the real temporary filesystem in the regression test.

---

### Task 1: Recover the persistence write queue

**Files:**
- Modify: `platform/server/src/core/RoomPersistence.js:125`
- Test: `platform/server/src/core/RoomPersistence.test.mjs`

**Interfaces:**
- Consumes: `RoomPersistence.saveNow(): Promise<void>`
- Produces: the same public interface, with a recoverable internal queue tail

- [ ] **Step 1: Write the failing test**

Add one test that makes the snapshot parent path a file, expects the first
`saveNow()` to reject, repairs the path, calls `saveNow()` again, and expects
the snapshot file to exist.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- platform/server/src/core/RoomPersistence.test.mjs`

Expected: the second `saveNow()` rejects with the first filesystem error.

- [ ] **Step 3: Write the minimal implementation**

```js
const write = this._writeChain.then(async () => {
    // existing atomic write body
});
this._writeChain = write.catch(() => {});
return write;
```

- [ ] **Step 4: Run focused and full verification**

Run:

```text
npm test -- platform/server/src/core/RoomPersistence.test.mjs
npm test
```

Expected: all tests pass with no unhandled rejection.

- [ ] **Step 5: Inspect the final diff**

Run: `git diff --check` and confirm only the planned persistence, test, and
documentation files changed.

