# Treasure Hunt Responsive In-Game UI Design

## Goal

Make Treasure Hunt's in-game UI usable and visually stable on phones, tablets,
short landscape screens, and desktops. The board remains the primary surface,
basic player information remains visible without opening a drawer, and the
existing game protocol and coordinate representation remain unchanged.

## Design Read

This is a preserve-style redesign of a real-time social board game for phone and
tablet players. It keeps the existing playful treasure-map language and React,
Tailwind, and shared game-chrome stack.

The design dials are:

- `DESIGN_VARIANCE: 4`: stable and predictable around a fixed board.
- `MOTION_INTENSITY: 3`: interaction feedback only.
- `VISUAL_DENSITY: 6`: compact player status without hiding key information.

No new design system, icon family, animation library, or theme is introduced.

## Current Problems

Browser verification of a real two-player room found the following issues:

- At 1024 x 768, `GameLayout` activates two fixed 370px sidebars. The center
  column is only 284px and the board shrinks to 236px.
- At 1180 x 820, the center column is still only 440px. Top-nav controls overflow
  and stretch vertically at both widths.
- At 390 x 844, the four mobile nav controls leave almost no room beside the
  title. Player Intel is available only through a separate button and drawer.
- During setup, that drawer repeats the same instruction already displayed
  below the board rather than adding useful information.
- At 844 x 390, the board remains 540px tall. The instruction begins around
  y=680 and the confirmation button around y=739, well below the viewport.
- The action area appears or grows after selection, causing layout shift and
  separating the selected cell from its confirmation control.
- Play-phase cells can look interactive even when they are not valid candidates.
- Clickable cells use non-semantic `div` elements and lack complete keyboard and
  focus behavior.
- Permanent obstacles and player-placed obstacles have nearly identical visual
  treatment.
- Simultaneous bounce, pulse, and ping effects compete with the board state.

## Scope and Safety Boundary

This is a frontend-only change.

In scope:

- `games/treasure-hunt/frontend/*`
- Minimal opt-in frontend changes to shared game chrome when Treasure Hunt
  cannot supply the responsive layout through its existing slots
- Frontend tests and Playwright viewport verification

Read-only for this work:

- `games/treasure-hunt/backend/*`
- Game engine and authoritative rules
- `shared/events.js` and other shared contracts
- Socket event names and action payloads
- The board data structure and coordinate semantics

Lobby, Menu, Room, and other games are out of scope. Any shared game-chrome
behavior added for this design must be opt-in so those screens and games retain
their current layouts.

If an approved frontend behavior later proves to require a backend or contract
change, implementation stops and requests explicit approval instead of changing
the backend.

## Responsive Layout

The layout uses width, orientation, and available height rather than treating
1024px as sufficient for two fixed sidebars.

| Viewport | Layout |
| --- | --- |
| Narrow portrait below 768px | Compact top nav, horizontal Player Intel, maximum-width board, then action area. Vertical scrolling is intentional. |
| Short landscape below 1280px wide and at 600px height or less | Compact Player Intel on the left, height-bounded board in the center, compact action area on the right. Chat and Rules open as overlays. |
| Tablet portrait from 768px to 1279px | Horizontal Player Intel, centered board, then action area. |
| Tablet landscape from 768px to 1279px | Approximately 200-240px Player Intel rail plus the board area. Chat and Rules do not consume a fixed column. |
| Desktop from 1280px | Player Intel, board, and Hub use fluid columns. |
| Desktop from 1280px to 1439px | Hub starts collapsed so the board keeps priority. |
| Desktop from 1440px | All three fluid columns may start expanded. |

The board remains square and keeps its existing maximum size. Its rendered size
is bounded by both available width and available height in short landscape
layouts. Portrait layouts favor board width and may scroll vertically, as
approved by the user.

The short-landscape rule takes precedence over the phone and tablet width rules.
Desktop layout takes precedence at 1280px and above.

No target viewport may produce horizontal page overflow. Top navigation remains
one line and no taller than 80px.

## Player Intel

Basic player state is always visible on phones and tablets.

Each compact player entry shows only information already present in the
player-redacted game state:

- player color and name;
- active-turn state;
- current position;
- start and treasure information only when the current client is authorized to
  see it;
- setup completion state during position setup.

Two-player games use two wider entries. Three-player games use three denser
entries while keeping every player's name, turn state, and current position
visible. A player entry may open existing detailed information, but this is an
optional detail path rather than the only way to understand the current round.

The setup view removes duplicated instructional copy. The action area owns the
current task, while Player Intel owns per-player progress.

## Top Navigation and Hub

Phone and tablet navigation keeps the game title, room identifier, back action,
and a single overflow action. The dedicated Player Intel button is removed
because basic intel is already visible. Rare host actions such as restart and
end game move into the overflow menu and retain confirmation.

Chat and Rules remain available on phone and tablet as an overlay. Their trigger
must not overlap the action area or a confirmation control. Desktop retains the
existing Hub, with a collapsed default on narrower desktop widths.

## Board and Cell Interaction

The board's coordinate representation is immutable for this work:

- keep the existing 11 x 11 rendering;
- keep row and column labels in their current positions and format;
- keep `gameState.board` unchanged;
- keep existing `{ r, c }` meanings unchanged;
- keep all emitted action payload coordinates unchanged.

For example, selecting the existing cell at `r: 1, c: 1` still emits the same
`{ r: 1, c: 1 }` payload and presents the same coordinate label to the player.

Frontend-only improvements may add semantic buttons, keyboard activation,
visible focus, selection feedback, and more accurate candidate styling without
changing coordinates. Candidate styling is conservative and based only on the
redacted state already available to the client. The server remains the final
authority. If full legality cannot be represented safely without copying or
changing authoritative backend rules, the UI retains server validation and
does not pretend the local hint is authoritative.

Permanent obstacles, player-placed obstacles, players, visible treasure, and
the current selection receive distinct but theme-compatible treatments based on
existing frontend-visible values.

## Action Area

The action area remains adjacent to the board and reserves a stable region:

- before selection, it states the current task;
- after selection, it shows the selected coordinate, cancel, and confirm;
- while waiting, it identifies the active player;
- in short landscape, it occupies the region beside the board;
- in portrait, it follows the board and may require intentional vertical scroll.

Two-step confirmation remains. No socket behavior changes. For example, after
selecting the existing coordinate `[4,4]`, the stable action region shows
`[4,4]`, Cancel, and Confirm Move without inserting an unexpected block
elsewhere in the page.

Existing server errors remain visible through the game error presentation. When
space allows, the action area may also provide contextual wording using the same
existing frontend error state. It does not create new server responses.

## Visual System

The existing treasure-map palette and playful identity are preserved. The
redesign calibrates rather than replaces them:

- use spacing and dividers before adding more cards or shadows;
- use one consistent accent for actions, while player colors remain semantic;
- use 16px for primary panels, 10-12px for controls, and circles for player
  pieces;
- keep critical mobile text readable and keep CTA labels on one line;
- use contrast-compliant text, controls, focus rings, and error states;
- use static high-contrast treatment for the active turn;
- remove decorative bounce, pulse, and ping loops;
- restrict motion to short interaction and state-change feedback;
- honor `prefers-reduced-motion`.

No dark mode is added in this responsive pass. No new emoji, gradients,
glassmorphism, or decorative visual assets are required.

## State and Data Flow

Responsive composition is controlled entirely by CSS and existing frontend
state. Viewport or device details are never sent to the server.

Selection continues to live locally until confirmation. Confirmed actions use
the existing event and payload:

```js
{
  type: gameState.phase,
  payload: { r, c }
}
```

Player Intel renders only the state already returned through the server's
redacted player view. The design introduces no alternate source of game state,
no new socket event, and no extra network request.

## Testing and Acceptance

Browser verification covers these viewport sizes:

- 320 x 568
- 390 x 844
- 430 x 932
- 667 x 375 landscape
- 844 x 390 landscape
- 768 x 1024
- 820 x 1180
- 1024 x 768
- 1180 x 820
- 1366 x 768
- 1440 x 900

The scenario matrix includes two and three players, setup, own turn, waiting,
selected but unconfirmed, rejected action, game over, host and non-host views,
and open Chat, Rules, and detailed Player Intel.

Acceptance criteria:

- no tested viewport has horizontal overflow;
- 1024px and 1180px no longer use two fixed 370px sidebars;
- the tablet board is not compressed to the current 236px failure state;
- basic Player Intel is directly visible on phone and tablet;
- top navigation stays on one line without overlap or vertical deformation;
- Chat and Rules do not obscure confirmation controls;
- coordinates and action payloads are unchanged;
- keyboard focus, control contrast, and reduced-motion behavior are verified;
- the final diff contains no backend, engine, or shared-contract changes;
- focused frontend tests, the full test suite, zero-warning frontend lint, the
  production build, and Playwright viewport checks are run.

The worktree baseline has one unrelated full-suite failure: the production
configuration classification test in `platform/server/src/start.test.mjs`
timed out at 5000ms, while 943 other tests passed. Final verification must report
whether this baseline timeout remains unchanged and must not misrepresent it as
a Treasure Hunt frontend regression.

## Explicit Non-Goals

- No Lobby, Menu, or Room redesign.
- No changes to other games.
- No backend, engine, event, persistence, or contract changes.
- No coordinate-system or board-data redesign.
- No new dependencies or speculative shared layout framework.
- No dark mode or broad visual rebrand.
