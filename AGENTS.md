# Ken's Board Game Repository Guide

Read [docs/README.md](docs/README.md) for documentation navigation,
[docs/game-development.md](docs/game-development.md) for game integration, and
[docs/ui-ux.md](docs/ui-ux.md) for shared design requirements. Keep detailed
guides there; this file owns mandatory agent guardrails.

## Workflow And Skills

- Read the affected flow before choosing tools. Apply skills whose scope fits the
  task; keep plans and audits proportional to the change. An existing design or
  agreed plan is input, not a reason to restart discovery.
- Before choosing an approach, check established solutions: existing project
  patterns, official documentation and standards, maintained libraries, and
  relevant production engineering experience. Prefer proven methods that fit
  this project's constraints; justify custom infrastructure or deviations.
- Explain the chosen method to the user alongside implementation: how mature
  implementations work, the relevant sources, tradeoffs, and this project's
  concrete data flow. Distinguish verified practice from assumptions. Scale
  research to the decision; team size or revenue alone is not proof of fitness.
- Keep small changes inline. This project authorizes delegation of bounded,
  independent tasks with clear acceptance checks when it is worth the handoff.
  For approved plans with mostly independent tasks, use
  `subagent-driven-development` unless the user chose inline execution; do not
  write an inline execution choice merely to preserve a single-agent default.
- Assign explicit scope, file ownership and acceptance checks. Give delegated
  tasks isolated context (not a fork of the chat), necessary references
  and concise report requirements; avoid copied chat history, duplicate work and
  nested delegation. The coordinator integrates and verifies the result, and
  reserved learning exercises remain owned by the user.
- Explicitly select a supported model and reasoning effort for each delegated
  task: a low-cost model for mechanical work, a standard model for integration
  and review, and a stronger model for major unresolved decisions. See the
  current mapping in [agent workflow](docs/agent-workflow.md#模型与成本).
  Follow the selected skill's review requirements, including SDD's final review;
  do not silently omit gates or add a duplicate review workflow.
- Do not create a standing architect role. Keep architecture facts and accepted
  decisions in project documents; consult a stronger model only for substantial
  unresolved tradeoffs, not every multi-file change.
- Configure each agent tool (Codex, Claude Code) from its current tool schema and
  official documentation; plugin examples may target another version or harness.
  Do not add an MCP, dependency or agent role without a concrete use in the current task.
- This file holds only rules both tools follow. Tool-specific setup, model names and
  parameters belong in [docs/agent-workflow.md](docs/agent-workflow.md), together with
  configuration ownership, task examples, tool selection and maintenance.

## Learning Partnership

- Default to the mentoring workflow in the user's private learning notes
  (`docs/learn/`, kept outside the public repository) for development tasks
  unless the user explicitly pauses it. When those notes are available, read
  their progress file before choosing the next exercise.
- Use simple English with Chinese support, building on the user's C/C++ basics.
  Explain affected files, concepts, data flow, state changes and design reasons
  in small steps alongside the work; do not save all teaching for the end.
- Reserve one clearly scoped coding exercise for the user in each development
  task. Give acceptance checks, wait for their attempt, and offer graduated hints
  before a solution. Do not implement their reserved code in the meantime or
  claim the dependent feature is complete before integration and verification.

## Commands

Use Node.js `>=22.23.5 <23`. Run commands from the repository root.

- Install: `npm install`
- Production build: `npm run build`
- Production start: `npm start`
- Develop: `npm run dev`
- LAN development: `npm run dev:lan`
- Test: `npm test`
- End-to-end (real browsers, production build): `npm run test:e2e`
- Frontend lint: `npm run lint --workspace platform/web`

## Architecture

This is an npm-workspaces monolith. `platform/web` is the Vite/React client,
`platform/server` is Express + Socket.IO, `games/*` contains self-contained
game engines and UIs, and `shared/*` contains cross-client/server contracts.
Games register once in `shared/game-registry.js`. The frontend loads components
lazily; the backend loads enabled engines during startup. New game IDs use
lowercase kebab-case and match their directory names; do not extend legacy exemptions.

New or migrated UI copy belongs in
`platform/web/src/i18n/locales/<locale>/<namespace>.json`, using semantic keys
and the existing i18next/useCopy API. Preserve approved wording and cover hover,
ARIA and uncommon states. Read [localization](docs/i18n/README.md) for review gates,
unmigrated content and game-rule exceptions before changing copy sources.

The server is authoritative. Never trust client actions or send authoritative
state directly. All outbound game state must pass through
`GameDispatcher.getStateForPlayer()` or `viewRoomForPlayer()` so opponents'
hidden information stays redacted.
Every new engine must implement and test `getStateForPlayer`, including spectator
views. Missing or failed privacy projections must reject outgoing state; never
fall back to raw state. Only loaded engines may admit or restore rooms.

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
  verification through an existing dev scenario. See `docs/dev-scenarios.md` for
  scenario URLs, modes, and the verification workflow, and
  `docs/dev-scenarios/<game-id>.md` (or `platform.md`) for game-specific
  notes; if no relevant
  scenario exists, report the verification gap instead of claiming browser
  verification.
- When reviewing or changing behavior, inspect every relevant layer and file,
  including frontend, shared contracts/rules, backend, and tests. Do not skip
  frontend files because the server is authoritative. Example: a backend draw
  validator must be checked against the frontend payload and button limits.
- When explaining a rule, bug, fix, or tradeoff, include at least one concrete
  example alongside the theory. Example: show both the rejected malicious
  payload and a valid payload when describing input validation.
- Preserve UTF-8. Use the harness's targeted patch tool (`apply_patch` in
  Codex, Edit in Claude Code); do not rewrite source through PowerShell pipelines.
- Do not revert unrelated dirty-worktree changes.
- Preserve user edits across turns: reread current disk contents immediately
  before patching, save a recovery copy of user-edited files, and compare them
  after verification. Apply only authorized hunks; never reconstruct a source
  file from stale context. See [edit preservation](docs/agent-workflow.md#保留用户正在修改的文件).
- Update the owning document when a contract, command, layout or workflow changes.
  Distinguish implemented behavior, requirements and deferred work. Historical
  plans are context, not proof that a feature is implemented or still missing.

## UI/UX Skill Workflow

- For frontend/UI/design work, use the project-local
  `.agents/skills/board-game-uiux/SKILL.md`
  workflow. It coordinates the current combination: `redesign-existing-projects` for auditing
  existing UI, `ui-ux-pro-max` for design-system and UX decisions, and
  `game-ui-frontend` for browser-game surfaces, playfield protection, game
  state, and responsive layout.
  Select the relevant skills using its routing table; small fixes preserve the
  current design system and do not require a full redesign workflow.
- Use `design-taste-frontend` only for visual direction on the lobby, game
  selection, GameMenu, or other marketing-like entry surfaces; do not apply its
  landing-page patterns blindly to gameplay.
- If the user mentions a new frontend, UI, UX, or design skill, first remind
  them of the current combination, explain overlap and replacement options, and
  ask whether to add or replace a skill before using it. Do not silently
  accumulate design skills.
- Preserve the existing React/Vite/Tailwind stack, game rules, Socket.IO
  behavior, server authority, routes, and game-specific themes during UI work.

## Deployment

Production is one Render Web Service serving the Vite build and Socket.IO from
the same origin. `render.yaml` is the deployment source of truth. It currently
disables room snapshots; do not promise room survival across sleep, restart or redeploy.
