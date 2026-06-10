# Catan Keyboard Shortcuts

**Date:** 2026-06-11

## Summary

Add `r` (roll dice) and `e` (end turn) keyboard shortcuts to the Catan game, with a hint visible in the turn banner for all players.

## Keyboard Handler — `BottomDock.jsx`

A single `useEffect` registers a `keydown` listener on `document` and removes it on unmount.

**Guard:** skip if `document.activeElement.tagName` is `INPUT`, `TEXTAREA`, or the element has `contenteditable` set — covers the chat box and any future text inputs.

**Key bindings:**
- `r` → `sendAction(ACTIONS.ROLL_DICE)` when `canRoll` is true; silent no-op otherwise
- `e` → `sendAction(ACTIONS.END_TURN)` when `canMainPhase` is true; silent no-op otherwise

**Effect dependencies:** `[canRoll, canMainPhase, sendAction]` — ensures closures stay fresh across re-renders.

No toast, no error feedback on invalid keypresses — silent ignore.

## Hint Text — `TurnBanner.jsx`

Appended to the existing banner text whenever the phase has a relevant shortcut. No `isYou` gate — all players and spectators see the hint.

| Phase | Banner text |
|---|---|
| `TURN_START` | `"Alice (red) · 准备掷骰 (按 R 掷骰)"` |
| `MAIN_PHASE` | `"Alice (red) · 主回合 (按 E 结束回合)"` |
| Setup, WAIT_DISCARD, MOVE_ROBBER, ROAD_BUILDING, END_GAME | No hint appended |

Implementation: add a `KEY_HINT` map in `TurnBanner.jsx` keyed by phase, looked up after the existing `PHASE_LABEL` map. Append `" (按 R 掷骰)"` / `" (按 E 结束回合)"` to the text string when a hint exists for the current phase.

## Files Changed

- `games/catan/frontend/components/hud/BottomDock.jsx` — add `useEffect` keyboard handler
- `games/catan/frontend/components/hud/TurnBanner.jsx` — append phase-keyed hint to banner text

## Out of Scope

- No shortcuts for building, trading, or dev cards
- No on-screen key legend beyond the banner text
- No configurable key bindings
- No visual feedback for invalid keypresses
