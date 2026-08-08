# Task 2 Evidence Report: Compact Player Intel

## Workflow

The repository names `frontend-change-workflow`, but it is unavailable in this
environment. I used the repository's `.agents/rules/frontend-design.md`
fallback, preserving the existing treasure-map visual language with a compact,
static, accessible status treatment. No dependency or unrelated visual system
was introduced.

## TDD evidence

1. RED: `npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose`
   initially failed as intended. The legacy setup Intel omitted the configured
   player's name and per-player `count/2` progress. The exact assertion failure
   was `expected ... to contain 'Atlas'`.
2. GREEN: after adding the `compact` branch, the same focused command passed:
   1 test file, 2 tests passed.
3. Final focused verification after Board, board-hook, and scoped CSS
   integration also passed: 1 test file, 2 tests passed.

The tests protect the two requested observable behaviors:

- In setup, both players and their `2/2` / `1/2` progress are shown without
  repeating the board instruction.
- In play, positions preserve the `[r,c]` representation and an unauthorized
  target stays `???`.

## Implementation and scope audit

- `PlayerIntel` now has an opt-in compact render used by the existing Task 1
  board-first chrome slot. It keeps the viewer's configured-player visibility
  calculation local to the redacted state.
- The full setup Intel is reduced to the same per-player progress list, so the
  action area remains the one owner of the current setup instruction.
- `Board` opts only Treasure Hunt into `theme="treasure-hunt"` and passes the
  existing state to `compactIntelSlot`.
- `GridBoard` adds only `.th-board`; its direct `gameState.board.map`, `r`, `c`,
  cell keys, callback, and payload path are unchanged.
- CSS is scoped to `[data-chrome="treasure-hunt"]`, uses one static current-turn
  accent, and switches compact Intel to a single rail column at the specified
  landscape breakpoints.
- No backend, engine, shared contract, lobby, menu, room, socket event, or
  dependency was modified.

## Final verification

Commands run from `D:\OnlineGames\.worktrees\treasure-hunt-uiux`:

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
npm.cmd run lint --workspace platform/web
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux diff --check
```

Results:

- Focused Vitest: pass, 2/2 tests.
- Frontend lint: exit 0 with no warnings.
- `git diff --check`: exit 0 with no whitespace errors.

## Self-review and concerns

The diff is limited to the five Task 2 implementation/test files plus this
report. The specified Task 2 checks do not include browser viewport execution;
that remains for the later responsive UI task. No Task 3 work was started.
