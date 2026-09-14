# Battle Line Responsive Integration Implementation Plan

Historical implementation plan. See [RESPONSIVE_UI.md](../../../games/battle-line/RESPONSIVE_UI.md)
for the final breakpoint design and current limitations. Screenshot artifacts
were removed during the 2026-09-14 cleanup; reproduce views with dev scenarios.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the approved responsive Battle Line UI into the real game page in an isolated worktree.

**Architecture:** Extend the existing shared `GameLayout` board-first contract with an explicit opt-in, then make Battle Line use that contract without an intel slot. Keep gameplay markup and handlers intact; responsive behavior stays in one Battle Line-scoped CSS file.

**Tech Stack:** React, Vite, Tailwind CSS, plain scoped CSS, Vitest, Playwright browser verification

**Spec:** `docs/superpowers/specs/2026-09-02-battle-line-responsive-integration-design.md`

## Global Constraints

- Do not change Battle Line rules, payloads, Socket.IO events, routes, or server authority.
- Do not render Player Intel, a player ring, or the floating Chat Hub trigger on phone or tablet.
- Do not add dependencies.
- Preserve the current desktop visual theme and gameplay components.
- Keep all work on branch `battle-line-responsive-integration` in its isolated worktree.

---

### Task 1: Explicit Board-First Chrome Contract

**Files:**
- Modify: `platform/web/src/components/game/GameLayout.jsx`
- Test: `platform/web/src/components/game/GameLayout.test.js`

**Interfaces:**
- Consumes: existing `compactIntelSlot`, `hideIntel`, `hideHub`, `GameTopNav`, and `GameHub` behavior
- Produces: optional `boardFirst` boolean prop; board-first shell works with no compact-intel content

- [x] **Step 1: Write the failing tests**

Add behavior tests that render the real `GameLayout` tree with `boardFirst: true`, `hideIntel: true`, and no compact intel. Verify it uses board-first chrome, omits the compact-intel region, passes board-first navigation behavior, disables the floating Hub trigger, and uses a two-column desktop board/Hub grid.

- [x] **Step 2: Run tests to verify they fail**

Run: `npx vitest run platform/web/src/components/game/GameLayout.test.js`

Expected: FAIL because `boardFirst` is currently inferred only from `compactIntelSlot`.

- [x] **Step 3: Write the minimal implementation**

Add an optional `boardFirst` prop whose default preserves compact-intel inference, calculate desktop columns from `hideIntel` and `hideHub`, and render the compact-intel wrapper only when its slot exists.

- [x] **Step 4: Run tests to verify they pass**

Run: `npx vitest run platform/web/src/components/game/GameLayout.test.js`

Expected: PASS.

### Task 2: Battle Line Responsive Surface

**Files:**
- Create: `games/battle-line/frontend/battle-line.css`
- Modify: `games/battle-line/frontend/Board.jsx`

**Interfaces:**
- Consumes: `GameLayout boardFirst`, existing `.gl-game-stage`, `.gl-board-slot`, `.gl-action-slot`, `.action-slot-container`, `.bl-zone`, and `.bl-stack-*` hooks
- Produces: Battle Line-scoped phone portrait, phone landscape, tablet portrait, and tablet landscape layouts

- [x] **Step 1: Connect Battle Line to the shared contract**

Import `battle-line.css`; pass `boardFirst` and `theme="battle-line"` to `GameLayout`. Leave `hideIntel` true and do not supply `intelSlot` or `compactIntelSlot`.

- [x] **Step 2: Add the smallest scoped responsive CSS**

Use `[data-chrome="battle-line"][data-layout="board-first"]` selectors to remove the absent intel grid row, protect board/action overflow, size cards and stacks by viewport, preserve horizontal phone lanes, fit the ten-column tablet battlefield, and arrange the existing three action children as a dock.

- [x] **Step 3: Run focused and repository checks**

Run: `npx vitest run platform/web/src/components/game/GameLayout.test.js`

Run: `npm run lint --workspace platform/web`

Run: `npm test`

Expected: all pass with zero lint warnings.

- [x] **Step 4: Verify the real dev scenario in a browser**

Run the worktree dev server and open `/dev/battle_line/fresh-tactics?mode=view`. Verify 390x844, 844x390, 820x1180, 1180x820, and desktop sizes; exercise Chat, More, lane selection, hand selection, and the action controls. Capture screenshots from the real integrated page.
