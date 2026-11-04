# Game keyboard controls — shipped controls and deferred framework

[Documentation index](README.md) · [UI/UX requirements](ui-ux.md) · [Game development](game-development.md)

Status: the shared cross-game gameplay framework remains deferred. The shipped
room-panel navigation shortcut and controls for all seven games are listed below;
the later candidate model is not an implemented promise.
Decision: 2026-09-14. Treat this as a cross-game interaction project, not a
collection of global keydown handlers. No shared keyboard framework is approved yet.

Status checked 2026-11-03: the approved per-game rules → variants → keybindings
review is complete. A deferred framework does not mean the seven individual
implementations are unfinished. Future additions still need the phase checks below.

## Shipped scope: personal settings S

Since 2026-11-03, unmodified `S` opens personal Settings on Lobby, GameMenu,
waiting Room and all seven in-game pages. One App-level listener activates
the existing visible gear or in-game More entry; it never sends a game action.
Input target/focus (including selects/contenteditable), IME/keyCode 229,
modifiers, repeat/defaultPrevented events and other visible dialogs/popovers
block it. `O` retains its separate RoomPanel behavior. Escape closes Settings;
focus returns to the visible gear/More anchor. Entry tooltips and
`aria-keyshortcuts="S"` expose the binding. The panel footer shows the action
on the left and a shared `S` keycap on the right, outside the two-row box.

Verification: 2,831 tests / 175 files pass, zero-warning lint and successful
build (existing chunk advisory). Browser checks cover S on Lobby and all seven
game scenarios, one-modal behavior, input/menu guards, focus return, and the
existing 36 lobby + 21 game viewport cases. Physical IME/device checks remain
unverified.

## Shipped scope: shared room-panel O

Since 2026-10-11, unmodified `O` opens RoomPanel on Members for every game using
GameTopNav, including spectators. It reuses the existing panel/tab state. Input
focus or targets, contenteditable, IME composition/keyCode 229, modifiers,
repeat/handled events, an open room panel and other visible dialogs/popovers
block the shortcut. Escape closes through the existing dialog behavior and
restores a usable trigger; body/documentElement fall back to the visible More
button. The Members entry exposes `aria-keyshortcuts="O"` and a tooltip;
All seven games include O in their guides.

`P` was not available: For Sale already maps it to Pass in Buying. That binding
and handler are preserved. The shared navigation listener does not reserve P.
All seven guides reuse `KeyBindingsNotes` for a “快捷键何时暂停” section: shared
input/IME/overlay/modifier/repeat explanations followed by game-specific limits.
Native panel controls retain their own behavior. Bullet lists use justify and
a left-aligned last line, with one separator above the section. Catan keeps its
close rules as a plain list with single row dividers and moves map gestures to
their own section; the former boxed footer is removed.

## Shipped scope: terminal rankings

Terminal ranking navigation (status checked 2026-11-03): Treasure Hunt, Marrakech,
No Thanks, Catan and High Society share `useRankingShortcut`. Treasure Hunt,
Marrakech, No Thanks, Catan and For Sale share `RankingDialog`; High Society
retains its own native `RankingModal` and the same entry/focus boundaries.
Unmodified Enter from ordinary
game content opens terminal rankings for players and spectators; native focus,
inputs, overlays, IME, modifiers and repeats keep their boundaries. The modal
makes the background inert, contains Tab focus and restores the entry on close.
Backdrop clicks close rankings, while content clicks and cross-boundary drags
do not. Game content/themes and game-action controls remain separate. For Sale
keeps its equivalent local Enter handler; Battle Line keeps its outcome banner.
See [ranking modal principles](ui-ux.md#62-终局排名与战绩弹窗).

## Shipped scope: High Society

High Society keeps native Tab/Shift+Tab and Space. Arrows move chip focus by
denomination without selecting. Enter confirms Bid from game controls even if
Pass has focus; unavailable Bid never falls back to Pass. P passes in both
auction types; Escape clears only unsubmitted chip selection. Input, overlays,
IME, modifiers, repeats, off-turn/spectator, disconnect and pending submission
block game actions. Terminal Enter uses `useRankingShortcut` for players and
spectators. The existing ranking component and shared O navigation remain.
The RoomPanel guide reuses `KeyBindingsList`/`KeyBindingsNotes`. See
`games/high-society/frontend/keyboard.browser-check.mjs` for live verification.

## Shipped scope: Battle Line Enter conflict fix

On ordinary game content, an unmodified Enter clicks the current main action
button only when enabled. Since 2026-10-14, Enter also confirms from hand, flag,
deck, discard and tactic-target choices; it suppresses their native activation
even when the main action is disabled. Space activates those choices. Navigation
controls retain their own native Enter behavior.
Editable content, visible dialogs/popovers, handled events, IME composition,
modified Enter and repeated keydown events do not trigger the background shortcut.
Example: Enter on the overview toggle toggles the overview, not card placement.
Native button behavior is retained; repeat suppression here applies to the global
shortcut, not a new repository-wide button policy.

Implementation: `games/battle-line/frontend/mainActionEnter.js`, wired by a button
ref in `Board.jsx`. It uses the existing click handler and disabled state; no new
socket event, rule, or authoritative client state. Shared confirmation dialogs
have dialog semantics so background shortcuts can recognize them.

Since 2026-10-10, Battle Line's More → Keyboard opens the shared RoomPanel guide.
Its guide lives in `frontend/KeyBindingsContent.jsx` in the game.

Since 2026-10-12, Battle Line also exposes native hand, flag, deck, discard and
tactic-target selection buttons. Tab/Shift+Tab crosses collections and controls;
one available choice per collection enters the Tab order. Arrows move focus
without choosing or wrapping. Field-target left/right moves between battlefields,
up/down within a stack, skipping unavailable choices. Space activates the focused
choice; Enter confirms the main action without moving focus to it. Scout Space
increments the deck's draw count like a click; Enter submits the chosen count.
Escape
clears local, unsubmitted choices, including a pending Scout draw combination;
it never reverses confirmed draws or tactical steps. Example: after confirming
Redeploy's source, Escape can clear the destination but cannot undo the source.

`frontend/keyboard-controls.js` owns local navigation, contained scrolling and
keyboard guards; Board wires it to the existing handlers and disabled state.
Step changes restore an owned game focus without stealing chat/dialog focus.
Inputs, IME/keyCode 229, modifiers, repeats and visible overlays pause game keys;
waiting participants, spectators and finished games have no active game controls.
O and panel navigation remain available. No engine rule, socket event or shared
cross-game framework is added. Phase fixtures and the browser runner live in
the game; verification scope is recorded in `DEV_SCENARIOS.md`.

## Shipped scope: Catan panels and For Sale actions

Catan's current bindings and modal behavior live in
[Catan responsive UI](../games/catan/RESPONSIVE_UI.md); its More menu includes
the in-game shortcut guide. Since 2026-10-09, Members, Settings and the guide
share `RoomPanel` tabs; only supplied content appears. For Sale supplies Members,
Settings and its guide; No Thanks now also supplies its own guide. Arrow keys / Home / End
switch tabs; native Tab navigation, Escape and focus restoration stay contained.
This shared help shell does not introduce common gameplay bindings.

Catan (2026-10-17) supports one Tab entry for legal map targets, spatial arrow
focus, Space preview/toggle, Enter confirmation through the visible button and
Esc cancellation of an unsubmitted preview. Pointer clicks also preview before
confirmation; robber dragging uses the same preview/confirmation state. Setup,
paid builds, city upgrades and both free roads use the existing server actions.
Esc never skips setup/free-road/robber obligations; repeating 1/2/3 exits ordinary
build mode. Focus and selection are separate, and focused targets are panned
into view. Confirmation controls stay screen-sized beside the selected position.
New authoritative state or a mode change invalidates the old preview; a submit
latch blocks duplicate actions until a state update or rejection. Inputs, visible
overlays, modifiers, IME and repeats preserve their existing boundaries, and
spectators/waiting players have no legal interaction targets. Panel navigation,
development-card activation and focusable unavailable-action explanations remain
unchanged. Run `games/catan/frontend/map-keyboard.browser-check.mjs` against the
existing mid-game view/live scenarios; real-device keyboards and Safari remain
separate acceptance checks.

No Thanks now implements N (No Thanks: refuse/pay one chip) and T (Take it: take
the card/pot), approved on 2026-10-15. The earlier T/P and Enter/P proposals were
not adopted. Enter/Space retain native focused-button activation, with repeated
keydown blocked on action buttons; during play Enter on the page background does nothing.
At game over, background Enter opens rankings for players and spectators.
N/T reuse existing controls and their turn/chip/busy limits. Editing, navigation,
visible overlays, IME, modifiers, repeats, waiting, spectator, terminal and
preview states do not trigger game shortcuts. The guide uses shared RoomPanel;
the shared O remains available. See [No Thanks keyboard controls](../games/no-thanks/README.md#快捷键)
for files, examples and browser checks; no shared gameplay framework was added.

For Sale (updated 2026-10-17) implements `+`/`-` bid changes, Enter submission,
explicit `P` passing, arrow-key hand focus and Esc cancellation before submission.
Space selects a focused property. Enter confirms Bid or Play Card throughout
the game area, including focused property, +/- and Pass controls; a disabled
main action never falls back to native selection or Pass. Navigation controls
retain native Enter/Space. At game over, Enter from ordinary game content
opens rankings directly for players and spectators; focused View Rankings
also retains native Enter/Space. Rankings and the More-menu
shortcut guide use native modal dialogs with contained focus. The complete
player guide, developer ownership and limits are in
[For Sale keyboard controls](../games/for-sale/README.md#keyboard-controls-implemented).
For example, pressing Enter when you cannot afford a raise does nothing;
`P` still passes explicitly. A shared framework is not required for these
approved, isolated game implementations.

## Shipped scope: Treasure Hunt grid controls

Treasure Hunt uses native focusable cells. Tab enters/leaves the grid; arrows
move focus along the grid axis, skipping disabled cells without selecting or
wrapping. Enter/Space selects a focused cell. Enter on the selected cell or
page background clicks the enabled confirmation button. Escape cancels only
an unconfirmed selection. For example, focus A, press Enter to preview, then
Enter again to confirm. Confirmed setup points cannot be undone.

Setup cancellation sends `CANCEL_SETUP_SELECTION` through the existing
`GAME_ACTION`; the engine clears only the sender's temporary preview. Play
previews remain local. The handler pauses for inputs, IME, modifiers, repeated
events and visible dialogs/popovers, and is absent for spectators, finished
games and waiting participants. The existing O shortcut remains available.
The guide uses shared `KeyBindingsList` / `KeyBindingsNotes` in RoomPanel.

## Shipped scope: Marrakech phase controls

Tab enters native direction buttons and selectable rug cells. Arrows move focus
within direction options or along a grid axis, skipping disabled cells without
wrapping or selecting. Enter/Space selects a direction or toggles a rug cell.
Enter on a selected direction, a complete rug selection, the page background or
the current action button confirms, rolls or pays through the existing button.
For example, Space selects two rug halves, then Enter confirms placement.
Escape clears only local unsubmitted direction/rug selections.

The handler pauses during dice animation and visible overlays, and for inputs,
IME, modifiers and repeats. It is absent while waiting, bankrupt, spectating or
finished. O and native panel navigation remain available. The guide is supplied
through the existing GameLayout / RoomPanel slot; there is no new socket action
or cross-game keyboard framework.

## Before adding or changing bindings

For future changes, inspect frontend focus/selection, shared action contracts,
engine phase/turn rules and tests for the affected game. Do not assume Enter means
the same thing everywhere. The list below is a change checklist, not a list of
missing operations; shipped behavior is documented in the sections above.

| Game | Operations and ambiguities to examine |
| --- | --- |
| Battle Line | Hand/flag selection, claiming, deck choice, Scout returns, source/destination tactics |
| For Sale | Bids, passing, sale-card selection and submission |
| Marrakech | Direction, movement/dice, rug placement and orientation, payments |
| Treasure Hunt | Setup treasure/start selection, obstacle and movement focus/confirmation; current controls documented above |
| No Thanks | Take/pass actions, chip constraints, irreversible choices |
| High Society | Bid editing, passing, different auction types and resolution |
| Catan | Map focus, building, dice, robber, trades, discards, multi-step choices |

For each phase, record legal actions, focus order, selection versus submission,
cancellation boundaries, disabled/waiting/finished states, and overlay priority.
Test chat, More, confirmations, dev controls, spectators and reconnects as applicable.

## Candidate interaction model (requires design approval)

- Tab/Shift+Tab navigate semantic controls; visible focus is distinct from selection.
- Arrow keys move within suitable collections, respecting their actual layout.
- Home/End may navigate collection endpoints; ensure overflow content is revealed
  by local scrolling without unexpectedly moving the whole page.
- Space selects a focused item; Enter follows the focused control or a clearly
  documented game action. Never silently submit merely because focus moved.
- Esc closes one layer or cancels only a reversible pending step. Example: it must
  not undo a committed Scout draw or bypass the required return of cards.
- Battle Line 1–9 flag selection is a candidate, not a universal numeric mapping.
- Deck letter shortcuts and shortcut-help activation remain undecided.

Protect typing, IME, browser/OS combinations, assistive technology and repeat keys.
Define focus restoration after dialogs and game-state updates. Keep ordinary mouse
and touch play equivalent. Reuse native DOM controls before custom key handling.

## Deliverables required for the future feature

1. Approved shared conventions plus a per-game, per-phase binding matrix.
2. **User guide:** only shipped bindings, how to focus/select/confirm/cancel,
   concrete turn examples, limitations, and discoverable in-game help.
3. **Developer guide:** event ownership/priority, focus and overlay lifecycle,
   IME/repeat handling, legal-action/disabled parity, registration/cleanup rules,
   per-game extension examples, server authority and testing requirements.
4. Automated regression checks and existing dev-scenario browser checks for each
   supported flow; add scenarios where coverage is missing.

Roll out one game at a time after shared conventions are reviewed. Include desktop
and external-keyboard mobile/tablet testing, bottom/side docks, overflow hands,
dialogs and chat. Do not call keyboard support complete while a required move
still depends exclusively on pointer interaction.
