---
name: board-game-uiux
description: Coordinate UI/UX work for this React/Vite/Tailwind multiplayer board-game repository. Use when reviewing, redesigning, or implementing Lobby, GameMenu, Room, shared game chrome, board UI, HUD, overlays, responsive layouts, or interaction states.
---

# Board-game UI/UX

Coordinate the repository's UI/UX skills without changing game rules, Socket.IO behavior, server authority, or existing routes. Treat the board as a playable surface and optimize clarity of turns, legal actions, hidden information, chat, rules, and mobile play.

## Workflow

1. Inspect the affected flow and existing components before editing. Check the relevant frontend, shared contracts, game frontend, and tests.
2. Use `redesign-existing-projects` for an existing-UI audit: hierarchy, states, responsive behavior, accessibility, and visual consistency.
3. Use `ui-ux-pro-max` for product-type, design-system, typography, color, interaction, responsive, and accessibility decisions. Detect the stack as React + Vite + Tailwind; do not silently migrate it.
4. Use `game-ui-frontend` for board surfaces, HUD, overlays, menus, playfield protection, game-state feedback, and mobile layout. Adapt its 3D assumptions to this repository's 2D turn-based games.
5. Use `design-taste-frontend` only for visual direction on Lobby, game selection, GameMenu, or other marketing-like entry surfaces. Do not apply landing-page patterns to gameplay.
6. Reuse existing shared components and per-game themes before adding new ones. Keep changes targeted.
7. Verify frontend changes with the repository's required lint, tests, and browser scenario.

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
