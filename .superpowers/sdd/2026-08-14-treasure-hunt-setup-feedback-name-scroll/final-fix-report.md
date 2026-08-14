# Treasure Hunt final accessibility fix report

Date: 2026-08-14

## Status

Implemented the single final frontend/docs fix wave from `final-fix-brief.md`. The human-authoritative exceptions remain unchanged:

- setup/play selection: no ring, deep `#5D4037` border;
- setup/play CTA: `bg-emerald-500` with white text, accepted measured contrast 2.54:1;
- complete 11×11 board visible on 320px and 390px widths, with the accepted board-cell touch-size exception;
- sentence setup copy, one coordinate-bearing play confirm button, no Cancel/chip;
- `[r,c]`, rules, events, payloads, redaction, server authority, routes, and desktop geometry unchanged.

## Itemized TDD evidence

### 1. Mobile non-board targets

RED:

```text
npx.cmd vitest run platform/web/src/components/game/GameTopNav.test.js platform/web/src/components/game/GameHub.test.js --reporter=verbose
Test Files 2 failed (2)
Tests 3 failed | 7 passed
```

The new branch-specific assertions found the 34px Top Nav triggers/summary and sub-44px Hub tab/close actions.

GREEN:

```text
Test Files 2 passed (2)
Tests 10 passed (10)
```

Implementation added `min-h-11 min-w-11` to mobile Top Nav triggers, overflow summary/actions, Hub tabs/close, and retained the existing 56px Hub FAB. `min-w-0 flex-1` plus `shrink-0` preserves collision-free mobile layout without touching desktop markup.

The real-room browser pass then found the rendered Chat send action at 38×38px. A second focused cycle covered the complete Hub action surface:

```text
RED:   ChatPanel.test.js — 1 failed (missing accessible 44px contract)
GREEN: ChatPanel.test.js — 1 passed
```

The send action now has `min-h-11 min-w-11` and `aria-label="发送消息"`.

### 2. Cell accessible names and selected semantics

RED:

```text
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
Test Files 1 failed (1)
Tests 3 failed | 16 passed
```

The letter, occupied/visible-treasure, and selected-state assertions failed against the coordinate-only name. The empty/redacted non-leak assertion already passed.

GREEN:

```text
Test Files 1 passed (1)
Tests 19 passed (19)
```

Cell names now compose only from already-rendered/redacted values: `[r,c]`, visible `value` letter, visible occupant names, `visibleTreasures`, and temporary selected state. Interactive cells expose `aria-pressed`; no player target outside the pre-existing `visibleTargetId` filter is consulted.

### 3. Hub dialog and focus lifecycle

RED:

```text
npx.cmd vitest run platform/web/src/components/game/GameHub.test.js --reporter=verbose
Test Files 1 failed (1)
Tests 4 failed | 5 passed
```

The board-first/default semantics plus focus-in, Escape, and focus-return assertions failed because the panel had no dialog lifecycle.

GREEN:

```text
Test Files 1 passed (1)
Tests 9 passed (9)
```

The mobile Hub now uses a labelled focusable `role="dialog"`. The bounded board-first branch omits `aria-modal`; the existing full-screen branch uses `aria-modal="true"`. Opening captures the active trigger and focuses the dialog, Escape closes it, and cleanup restores focus only when the trigger remains connected. No focus trap or inert page state was added.

### 4. Obsolete cancel wiring and play-action contract

Caller audit:

```text
rg -n "onCancelInGameAction" .
Production references: Board.jsx and PlayerAction.jsx only
Historical 2026-08-09 plan references retained unchanged
```

RED after correcting the new test's JSX direct-text helper:

```text
npx.cmd vitest run games/treasure-hunt/frontend/Board.lifecycle.test.js games/treasure-hunt/frontend/ui.test.js --reporter=verbose
Test Files 1 failed | 1 passed
Tests 1 failed | 21 passed
```

The failure proved `Board` still wired `onCancelInGameAction`. GREEN after removing the prop from `Board.jsx` and `PlayerAction.jsx`:

```text
Test Files 2 passed (2)
Tests 22 passed (22)
```

The strengthened play regression proves the sole button directly owns `[4,4]`, no `取消` text/button exists, and no other direct-text element owns the coordinate. Existing authoritative phase/turn selection-clearing tests remain green.

## Final automated verification

All commands were rerun after the browser-discovered Chat send fix.

```text
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js games/treasure-hunt/frontend/Board.lifecycle.test.js platform/web/src/components/game/ChatPanel.test.js platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.test.js platform/web/src/components/game/GameHub.test.js games/frontend-parse.test.mjs --reporter=verbose
Test Files 7 passed (7)
Tests 107 passed (107)

npm.cmd run lint --workspace platform/web
Exit 0; no warnings or errors

npm.cmd run build
Exit 0; Vite 8.1.5, 1943 modules transformed

npm.cmd test
Test Files 73 passed (73)
Tests 989 passed (989)
```

Final repository checks before commit:

```text
git diff --check
No output

git diff --name-only -- games/treasure-hunt/backend shared platform/server
No output
```

No dependency, backend, engine, shared, server, route, event, payload, rule, coordinate, or redaction file changed.

## Browser verification

Scenario gap: `DEV_SCENARIOS.md` still has no Treasure Hunt scenario. Verification used the existing real-room flow through the worktree Vite frontend on port 5174 and the local Socket.IO server, with a host and a second isolated browser context in room `CP7W`.

### 320×568

- Board: 121 direct grid children, 81 playable cells, bounding box `272.67×272.67` at `x=16..288.67`, `y=198.17..470.83`; the complete board was inside the viewport.
- Board cell: `21.51×21.51` (accepted board-only exception).
- Document horizontal overflow: `0px`.
- Mobile Top Nav Hub/overflow/home triggers: each `44×44`.
- Overflow restart/end actions: each `102.67×44`.
- Long 15-character compact names: `overflow-x: auto`, `white-space: nowrap`; rendered single-line height `27.5px`, with the 135px name scrolling inside an 88px viewport.

### 390×844

- Board: 121 direct grid children, 81 playable cells, bounding box `342.67×342.67` at `x=16..358.67`, `y=136.83..479.50`; the complete board was inside the viewport.
- Board cell: `27.88×27.88` (accepted board-only exception).
- Document horizontal overflow: `0px`.
- Long names retained `overflow-x: auto` and `white-space: nowrap`.

### Cell semantics and redaction

Observed accessible names from the real redacted host view:

```text
棋盘格 [1,9]，字母 C，123456789012345 的宝藏点
棋盘格 [9,9]，字母 H，玩家 123456789012345
棋盘格 [1,1]，字母 A
```

The host's hidden treasure at A was not inferred or named. Selected setup and play cells exposed `aria-pressed="true"` and appended `已选中`.

### Hub lifecycle and reachability

- Bounded panel: `role="dialog"`, label `聊天和规则`, no `aria-modal`.
- Focus moved into the Hub on open; Escape closed it; focus returned to the original connected Top Nav trigger.
- Hub rectangle ended at `y=404.79`; action region began at `y=506.83`, so the action region remained reachable and unobscured.
- Final rendered Hub actions: 通讯 `81.33×44`, 规则 `80×44`, close `44×44`, send `44×44`.
- No focus trap or inert page behavior observed.

### Preserved selection, CTA, and play behavior

- Setup C and H selections: computed border `rgb(93, 64, 55)` (`#5D4037`), no pale-gold shadow/ring.
- Setup confirm buttons: computed background `rgb(16, 185, 129)` (`emerald-500`), white text, 44px height.
- Copy remained `确认选择 C 为藏宝点` and `确认选择 H 为出发点`.
- Play selection exposed `棋盘格 [1,2]，已选中` and `aria-pressed="true"`.
- Action region had exactly one button, `确认放置障碍到 [1,2]`; no Cancel and no standalone coordinate owner/chip. Confirming cleared the pending button.
- Host and guest browser consoles had zero errors during the full real-room flow; the post-fix Hub recheck also had zero errors.

## Documentation

Both tracked Aug-14 documents received a clearly dated final human-decision addendum. Historical sections remain intact and the addenda explicitly resolve the earlier ring, palette/copy, play action, board visibility, touch-target, Cell semantics, and Hub lifecycle conflicts.

## Self-review

- Diff is limited to frontend components/tests, the two required tracked documents, and this evidence report.
- The Cell label reads only `value`, visible occupants, and the already-filtered `visibleTreasures`; it does not inspect target names/positions outside the visible marker path.
- Hub focus management adds one ref/effect and native DOM events; no dependency or abstraction was added.
- Desktop-specific classes/geometry were not changed.
- The only browser-found miss (38px Chat send) received its own RED→GREEN test and post-fix rendered measurement.

## Concerns and accepted exceptions

- Accepted by the human: emerald-500/white CTA contrast is 2.54:1.
- Accepted by the human: board cells are about 21–28px at the verified widths so the complete board stays visible.
- Coverage gap: Treasure Hunt still has no deterministic dev scenario; browser evidence therefore depends on the documented real-room flow.
- No remaining implementation concern found in the final self-review.
