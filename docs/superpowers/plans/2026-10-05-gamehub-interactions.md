# GameHub accepted interactions

Historical plan for the 2026-10-05 interaction rollout. Later approved chat layout, history and filtering are now implemented; on 2026-10-08 the user removed the duplicated return trigger and chose 75dvh with `top-2`. Current behavior and verification belong to `docs/ui-ux.md`, `platform/web/README.md` and `DEV_SCENARIOS.md`.

**Goal:** Apply the accepted HTML prototype's interactions to the existing game UI, then discuss the deferred chat layout.

**Design:** User-approved prototype and `PROBLEMS.md` UX-HUB-01. Drafts need no badge. Rules discovery and chat bubbles / avatars / timestamps remain deferred.

**Execution:** Implement in this checkout, preserving its existing game and documentation edits. The user explicitly requested application now; no new design or approval round. No dependencies, game-rule changes, commits or deployment are needed.

## Steps

- [x] Add failing regressions for controlled draft, scroll/read behavior and backdrop dismissal.
- [x] Move scroll decisions from `useGameState` to `ChatPanel`. Keep the existing message rendering; retain drafts and chat/rules scroll state in `GameHub` across closing, collapse and tab changes. Read status follows the visible chat at its latest position, excluding system notifications.
- [x] Add the modal backdrop and an accessible return trigger at the original button's position, inside the modal's focus boundary. Keep the background inert, Escape / X and focus restoration. Mark nav / FAB invokers consistently. Bound the panel to the visual viewport when the keyboard opens; keep 44px actions.
- [x] Reuse this Hub on No Thanks mobile, which previously had a separate chat implementation. Preserve per-game themes, desktop breakpoints and Catan's portrait exception. Keep one mounted Hub across No Thanks breakpoints and a default-theme shell marker; capture the actual touch invoker.
- [x] Run focused tests, `npm test`, zero-warning frontend lint and production build with Node 22.22.0. 101 files / 1488 tests passed; seven games passed mobile/landscape/desktop checks, plus Catan large portrait (22 cases). Separate real Socket.IO chat verified unread, old-message position and rules scroll retention. Real-device soft-keyboard acceptance remains outstanding.
- [x] Update the owning UI/API documents and UX-HUB-01 status with actual verification. Independent review found three edge cases; all fixed and re-reviewed without further findings. Preserve unrelated edits; next scope is the chat layout discussion.

## Review focus

- Hidden desktop content must not consume mobile unread messages or own the active scroll ref.
- New arrivals during rule reading / old-message reading must retain unread status and position.
- Backdrop dismissal must consume the pointer and never dispatch an underlying action.
- Reopen / tab changes and breakpoint changes must preserve the same draft without extra indicators.
- Focus restoration, IME composition and visual-viewport keyboard resizing must not cause duplicate game actions or hide the composer.
