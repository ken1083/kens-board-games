# Ken's Board Game Repository Guide

## Commands

- Install: `npm install`
- Production build: `npm run build`
- Production start: `npm start`
- Develop: `npm run dev`
- LAN development: `npm run dev:lan`
- Test: `npm test`
- Frontend lint: `npm run lint --workspace platform/web`

## Architecture

This is an npm-workspaces monolith. `platform/web` is the Vite/React client,
`platform/server` is Express + Socket.IO, `games/*` contains self-contained
game engines and UIs, and `shared/*` contains cross-client/server contracts.
Games register once in `shared/game-registry.js` and load lazily.

The server is authoritative. Never trust client actions or send authoritative
state directly. All outbound game state must pass through
`GameDispatcher.getStateForPlayer()` or `viewRoomForPlayer()` so opponents'
hidden information stays redacted.

## Socket Rules

- Event names come from `shared/events.js`; source files do not use string
  literals for application events.
- Register handlers through `safeOn` or `onWithSession`.
- Remove listeners with the same named callback; never call `socket.off(event)`
  without a callback.
- Sessions are keyed by stable `playerId`; `socketId` is only the current
  transport and stale-socket guard.
- Any new session-removal path must verify `session.socketId === socket.id`.
- New state-changing paths must trigger persistence unless persistence is
  explicitly disabled by deployment configuration.

## Tests And Editing

- Run `npm test`; frontend changes also require zero-warning lint and browser
  verification through an existing dev scenario.
- Invoke `frontend-change-workflow` before frontend code changes.
- When reviewing or changing behavior, inspect every relevant layer and file,
  including frontend, shared contracts/rules, backend, and tests. Do not skip
  frontend files because the server is authoritative. Example: a backend draw
  validator must be checked against the frontend payload and button limits.
- When explaining a rule, bug, fix, or tradeoff, include at least one concrete
  example alongside the theory. Example: show both the rejected malicious
  payload and a valid payload when describing input validation.
- Preserve UTF-8. Use `apply_patch`; do not rewrite source through PowerShell
  pipelines.
- Do not revert unrelated dirty-worktree changes.

## Deployment

Production is one Render Web Service serving the Vite build and Socket.IO from
the same origin. `render.yaml` is the deployment source of truth. Free-tier
sleep/restart may discard all rooms.
