

# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg"><img src="docs/images/logo.svg" width="46" alt="Ken's Board Games logo"></picture> Ken's Board Games

**[English](README.md)** · [简体中文](README.zh-CN.md)

**Real-time multiplayer board games for game night — share a link, join a room, play from any phone or laptop.**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg"><img src="docs/images/logo.svg" height="14" alt=""></picture> **[Play now: kens-board-game.onrender.com](https://kens-board-game.onrender.com)**<br>
<sub>Free hosting sleeps when idle, so the first visit can take up to a minute to wake the server.</sub>

![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white) ![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio) ![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white) ![Tests](https://img.shields.io/badge/tests-Vitest_%2B_Playwright-6e9f18?logo=vitest&logoColor=white) ![i18n](https://img.shields.io/badge/i18n-EN_·_简中_·_繁中-blue)

<details open>
<summary><b>Gameplay preview</b> — Battle Line</summary>
<br>
<img src="docs/images/battle-line.webp" alt="Battle Line mid-game: nine flags with troop cards stacked on both sides and the player's hand at the bottom">
</details>

## Highlights

- **7 games, one platform** — each game is a self-contained module (engine + UI), plugged in through one registry entry and lazy-loaded on the client.
- **Server-authoritative** — the server validates every action; clients never hold the truth.
- **No peeking** — every outgoing state passes through a per-player privacy projection, so opponents' hands are redacted for players and spectators alike. A missing projection blocks the message instead of leaking raw state.
- **Reconnect-friendly** — sessions are keyed by a stable player ID, so a refresh or dropped connection keeps your seat. You can even hold seats in several rooms and switch between them.
- **Phone-first** — every game passes responsive checks from phone to desktop, supports keyboard controls, and ships in three UI languages.
- **Tested** — Vitest unit/integration suites, Playwright end-to-end runs against a production build, and CI with lint, build and dependency audit.

## Screenshots

<details open>
<summary>Lobby, game menu, room and phone views</summary>
<br>
<table>
  <tr><th>Lobby</th><th>Game menu</th></tr>
  <tr>
    <td><img src="docs/images/lobby.webp" alt="Lobby listing all seven games"></td>
    <td><img src="docs/images/menu.webp" alt="Marrakech game menu with nickname, room code and the rules reader"></td>
  </tr>
  <tr><th>Room (dark theme)</th><th>Catan on a phone</th></tr>
  <tr>
    <td align="center"><img src="docs/images/room.webp" width="270" alt="Catan waiting room KEN3 with three seated players and room settings"></td>
    <td align="center"><img src="docs/images/catan-phone.webp" width="194" alt="Catan on a phone: player panels above the hex board, build actions below"></td>
  </tr>
</table>
</details>

## Games

| Game | Players | Module |
| --- | --- | --- |
| Treasure Hunt | 2–3 | [`treasure-hunt`](games/treasure-hunt/) |
| Marrakech | 2–4 | [`marrakech`](games/marrakech/) |
| Battle Line | 2 | [`battle-line`](games/battle-line/) |
| Catan | 2–4 | [`catan`](games/catan/) |
| No Thanks! | 3–7 | [`no-thanks`](games/no-thanks/) |
| High Society | 3–5 | [`high-society`](games/high-society/) |
| For Sale | 3–6 | [`for-sale`](games/for-sale/) |

## Architecture

```mermaid
flowchart LR
    subgraph client["Browser · React + Vite"]
        ui["Lobby · Room · Board<br/>lazy-loaded game UI"]
    end
    subgraph server["Server · Express + Socket.IO"]
        engine["validate → game engine"]
        view["getStateForPlayer()<br/>redacts hidden info per player"]
        engine --> view
    end
    ui -- actions --> engine
    view -- private view --> ui
```

| Path | Role |
| --- | --- |
| `platform/web` | React client: routing, lobby, rooms, shared game UI |
| `platform/server` | Express / Socket.IO: sessions, rooms, dispatch, persistence |
| `games/<id>` | One game: engine, rules, frontend, dev scenarios |
| `shared` | Game registry, event names, cross-client/server contracts |

## Quick start

Requires Node.js `>=22.23.5 <23`. Run commands from the repository root.

```bash
npm install
npm run dev        # web http://localhost:5173 · server http://localhost:3000
```

| Task | Command |
| --- | --- |
| Test on a phone over LAN | `npm run dev:lan` |
| Unit / integration tests (watch) | `npm test` (`npm run test:watch`) |
| End-to-end tests | `npm run test:e2e` |
| Lint (zero warnings) | `npm run lint --workspace platform/web` |
| Production build / start | `npm run build` / `npm start` |

Open `/dev` for reproducible game positions ([dev scenarios](docs/dev-scenarios.md)).

Production runs as a single Render web service ([guide](docs/deploy-render.md)). Room snapshots are off, so rooms do not survive a sleep, restart or redeploy.

## Docs

[Docs index](docs/README.md) · [Adding a game](docs/game-development.md) · [UI/UX rules](docs/ui-ux.md) · [Localization](docs/i18n/README.md) · [Contributor & agent rules](AGENTS.md)

## Disclaimer

Ken's Board Games is an unofficial, non-commercial fan project. It is not affiliated with or endorsed by any game publisher or designer. Catan, For Sale, No Thanks!, Marrakech, Battle Line and High Society are trademarks of their respective owners. Rule text on this site is the project's own summary; in-game rulebook links point to the publishers' own files where one exists.
