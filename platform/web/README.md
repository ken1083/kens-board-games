# Web client

[Project quick start](../../README.md) · [Documentation index](../../docs/README.md) · [Game development](../../docs/game-development.md) · [UI/UX](../../docs/ui-ux.md)

Vite / React / Tailwind client for the shared lobby, rooms and game UIs. Install dependencies and run commands from the repository root; game modules outside this workspace reuse the same React runtime.

## Entry points

| Path | Responsibility |
| --- | --- |
| `src/main.jsx` | Fetch `/api/session`, initialize identity and mount the app |
| `src/pages` | Lobby, room, game and dev routes |
| `src/components/GameMount.jsx` | Shared lazy game mounting |
| `src/components/game` | GameLayout, GameTopNav, GameHub, game feedback and themes |
| `src/core/services/socket.js` | Shared connection, preview mode and reconnect context |
| `src/hooks/useGameState.js` | State/error/chat subscriptions and room recovery |
| `src/lib/dev` | Scenario discovery, replay, state injection and live bots |

Use [Dev Scenarios](../../DEV_SCENARIOS.md) to verify game changes with the real components. A static scenario does not exercise live network actions.

## Development environment

`npm run dev` starts both workspaces. Vite defaults to port 5173 and proxies **both** `/api` and `/socket.io` to port 3000. A fresh page needs the backend session endpoint even in view/animate mode.

The current [vite.config.js](vite.config.js) uses a literal proxy target; it does **not** read `VITE_API_PORT`. Server scripts do not automatically load a worktree's `.env.local`. Do not copy the former CLAUDE instructions assuming port isolation already exists. If running separate worktrees concurrently, inspect/configure both proxies and the server port explicitly, or stop the unused server with its owner's agreement.

Aliases are defined in Vite config; root `vitest.config.js` supplies test aliases. Preserve shared React resolution when adding dependencies. Do not add per-game package installations.

## Shared game navigation

`GameTopNav.actionsBeforeHub` supplies the board-first mobile slot; `desktopActions` supplies the desktop slot. Both visible entry points must share one mounted settings/help panel, avoiding duplicate IDs. `onOpenKeyBindings` supplies Catan's read-only keyboard help.

Every game uses shared More on desktop and mobile, independently of `boardFirst`. Room codes appear only in More, with copying and feedback; host restart/terminate and lobby actions retain their permissions and confirmations. `GameMount` supplies the session mode from initial state, room settings, then the registered default. The nav shows it only for games declaring multiple `gameModes`; games do not pass a mode label. More aligns to its actual trigger; browsers without CSS anchor support use the trigger coordinates when opened.

More always includes `成员 · N` before optional keyboard help. `GameMount` reuses `RoomContext.activeRooms` matched by game type and room code, falling back to initial room data (preview scenarios always use their virtual roster). `selectRoomMembers` whitelists ID, name, public player color, participant/spectator role, host and online status; engine participant identity determines the group, while the room roster determines the total, including retained offline members. `MembersDialog` uses a native modal dialog, filled color rings, a fixed header and scrolling list. Escape/backdrop/X close it and restore focus to the visible More trigger; host controls follow the current room host. Existing server projections and mid-game joining restrictions remain in force.

The member title area is draggable with the shared `hooks/useDraggable.js` (Catan's existing HUD hook now re-exports it). It clamps the panel to its overlay with an 8px margin, resets on window resize and ends on pointer cancellation/capture loss. Close/list interactions are separate from the handle. Offline avatars retain their player color at 55% opacity.

`GameHub.desktopMediaQuery` must match the CSS condition for a permanently visible Hub. Catan overrides it for desktop landscape; other games retain the default. For example, a desktop-width portrait layout still needs its Hub drawer, so width alone must not close it. Shared design requirements belong to [UI/UX](../../docs/ui-ux.md), not this API reference.

## Verification

From the repository root:

```bash
npm test
npm run lint --workspace platform/web
npm run build
```

Frontend behavior/style changes additionally require browser verification using the relevant scenario and viewport matrix. This README is workspace orientation, not a second design or integration guide.
