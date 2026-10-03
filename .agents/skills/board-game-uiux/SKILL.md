---
name: board-game-uiux
description: Use for frontend UI/UX changes in this multiplayer board-game repository, including Lobby, GameMenu, Room, boards, HUD, overlays, responsive layouts, accessibility, and interaction states. Routes existing design skills according to the affected surface and task scope.
---

# Board-game UI/UX

Coordinate the repository's UI/UX skills without changing game rules, Socket.IO behavior, server authority, or existing routes. Treat the board as a playable surface and optimize clarity of turns, legal actions, hidden information, chat, rules, and mobile play.

## Workflow

1. Inspect the affected flow and existing components before editing. Check the relevant frontend, shared contracts, game frontend, and tests.
2. Select skills from the routing table below. Load only those needed for the task; the combination is a toolbox, not a mandatory sequence.
3. Preserve the existing design system for fixes. Consult `ui-ux-pro-max` for unresolved design or UX decisions; generate a new design system only when the task actually calls for one.
4. For gameplay, retain the existing 2D DOM board and use `game-ui-frontend` for playfield, turn/action feedback, HUD and mobile constraints. Canvas/WebGL, pointer lock, camera controls and 3D HUD budgets apply only to an actual 3D game.
5. A supplied Figma design, screenshot or agreed design specification is the visual source. Do not replace it with newly generated concepts. Use the relevant design-to-code skill when needed.
6. Reuse existing shared components and per-game themes before adding new ones. Keep changes targeted.
7. Verify frontend changes with the repository's required lint, tests, and browser scenario.

## Routing

| Task | Skills to consult | Scope |
| --- | --- | --- |
| Small layout, label, focus or state fix | This coordinator; `game-ui-frontend` if gameplay constraints are involved | Inspect the affected flow, preserve theme, fix and verify. No whole-page redesign or image generation. |
| Audit or redesign of existing UI | `redesign-existing-projects`; `ui-ux-pro-max` for decisions the audit exposes | Audit only the affected surfaces. Existing themes, semantic game colors and real content take precedence over generic style preferences. |
| Board, HUD, turn controls or overlays | `game-ui-frontend`; `ui-ux-pro-max` for unresolved interaction/accessibility decisions | Protect playable space and relevant game states. |
| Lobby, game selection or GameMenu visual direction | `design-taste-frontend`; audit skill when redesigning existing UI | Apply marketing patterns only where they fit these entry surfaces. Preserve React/Vite/Tailwind; Next.js directives and new design-system packages are not defaults here. |
| Implement supplied design | Relevant Figma/design-to-code skill; gameplay skill when needed | Match the supplied design while retaining accessibility and game contracts. |

For example, fix a Room button overflowing at 320px within the current theme, then run lint, tests and the relevant browser scenario. Do not generate a landing-page concept for this repair.

`image-to-code` is outside the default combination. It is for generated visual references on image-led marketing work, not gameplay fixes or supplied-design implementation. Follow the add/replace rule below before introducing it into this project's workflow.

## Skill Coordination

The current UI/UX combination is:

- `redesign-existing-projects`: audit and safe evolution of existing UI.
- `ui-ux-pro-max`: design-system and UX decisions.
- `game-ui-frontend`: browser-game interaction and playfield constraints.
- `design-taste-frontend`: optional visual direction for entry surfaces only.

If the user mentions a new frontend, UI, UX, or design skill, first remind them of this combination. Explain the new skill's overlap, gaps, and whether it should replace or supplement an existing skill. Do not silently accumulate skills or use the new skill until the user chooses.

## Non-negotiables

- Preserve React/Vite/Tailwind, routes, game rules, Socket.IO behavior, server authority, hidden-information redaction, and game-specific themes.
- Keep critical playfield, turn, action, and error information visible; move secondary rules and chat into clear drawers or panels when needed.
- Design desktop and mobile states together. Include loading, empty, error, disabled, waiting, active-turn, game-over, and disconnected states when relevant.
- Prefer semantic DOM controls, visible focus states, keyboard support, readable contrast, touch targets of at least 44px, and reduced-motion behavior.
- Do not add dependencies, new abstractions, or visual effects unless the existing stack and the task justify them.
