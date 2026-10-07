# Game keyboard controls — deferred feature

[Documentation index](README.md) · [UI/UX requirements](ui-ux.md) · [Game development](game-development.md)

Status: the shared cross-game framework remains deferred. Shipped game-specific
controls are listed below; the later candidate model is not an implemented promise.
Decision: 2026-09-14. Treat this as a cross-game interaction project, not a
collection of global keydown handlers. No shared keyboard framework is approved yet.

## Shipped scope: Battle Line Enter conflict fix

On ordinary game content, an unmodified Enter clicks the current main action
button only when enabled. Focused controls retain their own native Enter behavior.
Editable content, visible dialogs/popovers, handled events, IME composition,
modified Enter and repeated keydown events do not trigger the background shortcut.
Example: Enter on the overview toggle toggles the overview, not card placement.
Native button behavior is retained; repeat suppression here applies to the global
shortcut, not a new repository-wide button policy.

Implementation: `games/battle-line/frontend/mainActionEnter.js`, wired by a button
ref in `Board.jsx`. It uses the existing click handler and disabled state; no new
socket event, rule, or authoritative client state. Shared confirmation dialogs
have dialog semantics so background shortcuts can recognize them.

## Shipped scope: Catan panels and For Sale actions

Catan's current bindings and modal behavior live in
[Catan responsive UI](../games/catan/RESPONSIVE_UI.md); its More menu includes
the in-game shortcut guide.

For Sale (2026-10-05) implements `+`/`-` bid changes, Enter submission, explicit
`P` passing, arrow-key hand focus and Esc cancellation before submission.
Focused property buttons retain native selection. Rankings and the More-menu
shortcut guide use native modal dialogs with contained focus. The complete
player guide, developer ownership and limits are in
[For Sale keyboard controls](../games/for-sale/README.md#keyboard-controls-implemented).
For example, pressing Enter when you cannot afford a raise does nothing;
`P` still passes explicitly. A shared framework is not required for these
approved, isolated game implementations.

## Required discovery before further implementation

Audit frontend focus/selection, shared action contracts, engine phase/turn rules,
and tests for every game. Do not assume Enter means the same thing everywhere.
The list below is an audit agenda, not a completed per-game specification.

| Game | Operations and ambiguities to examine |
| --- | --- |
| Battle Line | Hand/flag selection, claiming, deck choice, Scout returns, source/destination tactics |
| For Sale | Bids, passing, sale-card selection and submission |
| Marrakech | Direction, movement/dice, rug placement and orientation, payments |
| Treasure Hunt | Phase decisions, continue/return choices, resolution timing |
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
