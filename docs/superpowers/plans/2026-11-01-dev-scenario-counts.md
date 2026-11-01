# Dev scenario counts implementation plan

**Goal:** Let DEV controls set player and spectator counts and preserve them in the URL.

**Approved design:** Fixed fixtures keep fixed player counts. Variable fixtures explicitly
declare `playerCount: { min, max }` within game limits and provide seats up to max.
Counts resolve before player IDs, state seeding and room construction. Catan timer
fixtures initially support 2–4 players. Spectators use 0–(20 − players), with at least
one in spectator perspective. Live observers use real development sessions without seats
or action reactors. Production game rules stay unchanged.

**Architecture/stack:** Existing React/Vite controls and pure registry helpers; existing
Socket.IO development sessions. Share the server room-member limit with the client.

**Execution:** Implement inline in the current main checkout; preserve the dirty worktree.
No commit is requested. Save originals, use targeted patches, then compare user baselines.

- [x] Registry: test limits, URL normalization and resolved seat/member templates; implement.
- [x] Page/controls/Live: test changed counts, observer membership and teardown; implement.
- [x] Catan: test 2/3/4-player timer seeds, ownership and card supply; implement coherent seeds.
- [x] Document counts and fixed/variable contract; run full tests, lint and browser View/Live checks.

Review edges: invalid/fractional counts, removed perspective, full-room spectators,
partial Live-start failure/cancellation, fixture references to removed players.

User delegated lesson 029; its boundary test is implemented. Originals remain in
`.browser-check/recovery/2026-11-01-dev-scenario-counts/`; Catan user formatting and unrelated
dirty changes were preserved. Read-only independent review found no concrete regression;
its shell could not independently rerun Node tests. Root verification: 162 files / 2,626
tests pass, web lint has zero warnings. Browser checks: View count changes and refresh;
Live 2/3/4 players with observers, full 4+16 room, mode-change teardown; spectator minimum
and privacy; 320×568 and 800×360 DEV controls. Abort cleanup has a dedicated unit test.
No physical-device check or commit performed.
