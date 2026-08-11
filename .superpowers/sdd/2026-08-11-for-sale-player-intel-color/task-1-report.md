# Task 1 Report: Add the player-intel regression contract

## Implementation

Added the focused `uses the approved sage player-intel palette and heavier counts` test beside the existing `propertyCardStyles` CSS contract tests in `games/for-sale/frontend/Board.test.js`.

The test asserts the nine exact approved player-intel tokens and `font-weight: 650;` from the task brief. No production CSS, `Board.jsx`, backend, shared contract, or unrelated file was modified.

## Tests — RED evidence

Command:

```text
npx.cmd vitest run games/for-sale/frontend/Board.test.js -t "approved sage player-intel"
```

Result: expected RED.

```text
games/for-sale/frontend/Board.test.js (19 tests | 1 failed | 18 skipped)
FAIL uses the approved sage player-intel palette and heavier counts
AssertionError: expected ... to contain '--fs-player-ring: #7f9a83;'
```

The failure is caused by the missing production CSS contract, as intended for Task 1. The initial `npx` invocation was blocked by the host PowerShell execution policy before Vitest ran; the equivalent `npx.cmd` invocation produced the RED evidence above.

## Files changed

- `games/for-sale/frontend/Board.test.js`
- `.superpowers/sdd/2026-08-11-for-sale-player-intel-color/task-1-report.md`

## Self-review

- Confirmed the test reuses the existing `propertyCardStyles` fixture.
- Confirmed all brief values are copied verbatim.
- Confirmed the test is focused and placed beside the existing CSS contract tests.
- `git diff --check` reported no whitespace errors.
- Confirmed no production or unrelated files were staged for this task.

## Concerns

The focused test is intentionally red until Task 2 adds the approved CSS. A pre-existing untracked plan file remains untouched and is not part of this commit.
