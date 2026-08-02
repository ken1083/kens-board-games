# Socket Capacity Alert Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show an immediate Chinese alert on every frontend route when the server rejects a Socket.IO handshake at its live-socket limit.

**Architecture:** Extend the existing `RoomProvider`, which already owns the shared socket lifecycle, with one capacity-error state. It recognizes only the exact Engine.IO response message, renders one global alert, and clears it on a successful connection.

**Tech Stack:** React 19, Socket.IO Client 4.8, Vitest 4.

## Global Constraints

- Do not add dependencies or page-specific socket listeners.
- Match only the server response message `server capacity reached`.
- Display `服务器当前连接人数已满，请稍后重试。` with `role="alert"`.
- Preserve Socket.IO's existing automatic reconnection behavior.
- Preserve the existing generic eight-second timeout for unrelated failures.

---

### Task 1: Shared socket-capacity alert

**Files:**
- Modify: `platform/web/src/core/contexts/RoomContext.test.js`
- Modify: `platform/web/src/core/contexts/RoomContext.jsx`

**Interfaces:**
- Consumes: Socket.IO reserved events `connect_error` and `connect`.
- Produces: A global `role="alert"` element containing `服务器当前连接人数已满，请稍后重试。` while capacity is exhausted.

- [ ] **Step 1: Write the failing tests**

Update the existing React-hook harness so provider state survives a manual rerender. Add one test that invokes the registered `connect_error` listener with:

```js
{
    context: {
        responseText: JSON.stringify({ code: 4, message: 'server capacity reached' }),
    },
}
```

Assert that rerendering `RoomProvider` returns one `role="alert"` containing `服务器当前连接人数已满，请稍后重试。`; invoke the registered `connect` listener and assert the alert disappears. Add a second test using `{"message":"forbidden origin"}` and assert that no capacity alert appears.

- [ ] **Step 2: Run the focused test to verify RED**

Run:

```powershell
npm.cmd test -- platform/web/src/core/contexts/RoomContext.test.js
```

Expected: FAIL because `RoomProvider` does not subscribe to connection events or render a capacity alert.

- [ ] **Step 3: Implement the minimal provider behavior**

In `RoomContext.jsx`, add a small exact matcher for `error.context.responseText`, a string state for the alert, named `connect_error` and `connect` callbacks inside the existing effect, and matching `socket.off` cleanup calls. Render this alert immediately before `children`:

```jsx
{connectionError && (
    <div role="alert" className="fixed inset-x-4 top-4 z-[10000] rounded-xl bg-red-600 px-4 py-3 text-center font-semibold text-white shadow-lg">
        {connectionError}
    </div>
)}
```

- [ ] **Step 4: Run focused tests to verify GREEN**

Run:

```powershell
npm.cmd test -- platform/web/src/core/contexts/RoomContext.test.js
```

Expected: PASS.

- [ ] **Step 5: Run complete verification**

Run:

```powershell
npm.cmd run lint --workspace platform/web
npm.cmd test
npm.cmd run build
```

Expected: lint exits with zero warnings, all tests pass, and the production build succeeds. Use the existing local frontend/server scenario to verify the alert is visible on `/catan` and `/catan/AAAA` and clears after a successful connection.

- [ ] **Step 6: Commit**

```powershell
git add platform/web/src/core/contexts/RoomContext.jsx platform/web/src/core/contexts/RoomContext.test.js
git commit -m "fix: show socket capacity to players"
```
