# For Sale Production Frontend Design

## Goal

Ship the first production React frontend for For Sale as a complete playable game: Buying, Selling, and Game Over. The server remains authoritative and every player renders only the redacted state already provided by the engine.

This design supersedes the production-integration notes in the earlier standalone layout spec. The standalone HTML remains a visual reference, not runtime code.

## Scope

The first production slice includes:

- Registration in the shared game registry.
- A responsive React game board using the approved light physical-tabletop direction.
- Real `BID`, `PASS`, and `PLAY_PROPERTY` socket actions.
- Duplicate-action locking until the server returns an updated state or error.
- Buying, Selling, and Game Over presentation.
- A closeable and reopenable final-ranking modal.
- Development scenarios for the three phases.

Deferred until the playable flow is verified:

- The remaining 27 unique property illustrations.
- Final wood texture, color, typography, and animation polish.
- A new design system, shared frontend abstraction, or dependency.

## Platform Integration

For Sale uses a custom game shell, following the precedent set by Catan and other games that do not follow `GameLayout` rigidly.

Reuse:

- `GameTopNav` for room and host controls.
- `GameHub` for chat and rules.
- `GameErrorBanner` for server errors.
- `useGameState` for authoritative state, chat, rejoin, and standard socket listeners.
- `useIdentity` to identify the local player.
- `CLIENT_EVENTS` and the For Sale `ACTIONS` constants; application event names and action names are not repeated as string literals.

Custom:

- The light wooden table surface.
- Player status strip.
- Central offer area.
- Local hand and phase-specific action dock.
- Ranking modal and its reopen control.

The shared registry entry imports the existing game spec and rules, points the backend to `games/for-sale/backend/engine.js`, and lazily loads `games/for-sale/frontend/index.js`.

## Responsive Layout

### Computer

- The platform top navigation spans the game canvas.
- The main canvas is one continuous light beige and wooden table.
- Player summaries run along the upper edge.
- The current properties or checks occupy the visual center.
- The local hand and controls form a dock along the bottom.
- `GameHub` is a collapsible right rail.

### Mobile

- The top navigation remains visible.
- Player summaries become a horizontal scroll strip.
- The central offer remains above the local hand.
- The hand becomes a horizontal scroll strip with a clearly raised selected card.
- The active action dock stays at the bottom.
- Chat and rules use `GameHub`'s floating mobile entry and modal.

## Visual Assets

The production board carries forward the approved draft styling without its preview toolbar.

- Properties 1–10 use `property-3.png`.
- Properties 11–20 use `property-18.png`.
- Properties 21–30 use `property-30.png`.
- The actual property number is overlaid on every card, so repeated tier art never changes game meaning.
- Checks are CSS-rendered pale-sage cards with the approved perimeter ornament and central medallion. The `$` sits inside the medallion immediately before the value. Zero renders as `$0`; 2–15 render a large major value and smaller `,000` suffix.
- The hidden property back is a simple CSS-rendered card back.

## Authoritative State Mapping

The component reads the current player from `gameState.players` using the stable identity player ID. It never reconstructs hidden opponent data or mutates game resources optimistically.

Public and self-visible fields are used as provided by `getStateForPlayer()`:

- Buying: `phase`, `propertiesInPlay`, `highestBid`, `currentPlayerIndex`, `passedSeatIndexes`, and visible player fields.
- Selling: `checksInPlay`, the local player's `properties` and `playedProperty`, and opponents' `propertyCount`, `checkCount`, and `hasPlayedProperty`.
- Resolution: `lastSale` is a public property-to-check mapping and remains visible beside the next checks.
- Game Over: `finalScores` and `winnerIds` are authoritative; the frontend does not recalculate ranking.

## Buying Interaction

Only the player at `currentPlayerIndex` can act.

- The bid control defaults to `highestBid + 1`.
- The minimum is `highestBid + 1`.
- The maximum is the local player's `bills + bid`.
- `Bid` emits `{ type: ACTIONS.BID, payload: { amount } }`.
- `Pass` emits `{ type: ACTIONS.PASS, payload: {} }`.
- Either action immediately locks the bid control, Bid, and Pass.
- Other players see a waiting message instead of interactive controls.

Example: when the highest bid is 5, the local player has already bid 3 and has 8 Bills left, the valid client range is 6–11. A forged amount of 12 remains rejected by the server.

## Selling Interaction

All players who have not submitted may act concurrently.

- The local player selects exactly one owned property.
- `Play Card` remains disabled until a property is selected.
- Clicking it emits `{ type: ACTIONS.PLAY_PROPERTY, payload: { property: 18 } }` and locks the hand and action button.
- After an acknowledged submission, the owner sees their selected property from `playedProperty`.
- Opponents see only the simple card back and `Submitted`, derived from `hasPlayedProperty`.
- When the final player submits, the server resolves immediately. The next state displays `lastSale` with the newly revealed checks, or the final-ranking modal when the game has ended. The frontend does not insert an artificial reveal phase or delay.

## Pending, Error, and Reconnect Behavior

Pending is local duplicate-submit protection only.

- Set pending immediately after emitting an action.
- Clear pending on `SERVER_EVENTS.GAME_STATE_UPDATED`, `SERVER_EVENTS.GAME_STARTED` (the authoritative rejoin/restart state), or `SERVER_EVENTS.GAME_ERROR` using named callbacks that are removed with the same callback references.
- Do not change Bills, properties, checks, bids, or phase locally while pending.
- A server error unlocks the controls, preserves the current bid or selected property, and is rendered by `GameErrorBanner`.
- A disconnect leaves the action locked. The authoritative rejoin state clears the stale pending state and restores the current phase.
- Local property selection is discarded when that property is no longer present in the local player's authoritative hand.

## Game Over Ranking

Entering `PHASES.GAME_OVER` opens a ranking modal automatically. The player may close it; a persistent `View Rankings` control reopens it.

Rows use the server-provided `finalScores` order from top to bottom and show:

- Rank.
- Winner indicator for every ID in `winnerIds`.
- Player name.
- Check total, formatted in dollars.
- Remaining Bills.
- Total points.

Tied winners share the top rank and all receive the winner indicator. For example, Ken with 52 Checks and 6 Bills and Mira with 54 Checks and 4 Bills both display total 58 and rank 1 when both IDs are in `winnerIds`.

## File Boundaries

- `shared/game-registry.js`: enable and lazy-load For Sale.
- `games/for-sale/frontend/index.js`: frontend entry export.
- `games/for-sale/frontend/Board.jsx`: state mapping, platform shell composition, phase rendering, local selection, pending handling, and ranking modal.
- `games/for-sale/frontend/for-sale.css`: tabletop, cards, responsive layout, focus, selected, pending, and modal styles.
- `games/for-sale/frontend/devScenarios.js`: Buying, partially submitted Selling, and Game Over fixtures generated through the existing development scenario system.

No production backend changes are expected. Existing engine validation and visibility remain the security boundary.

## Accessibility

- Use native buttons for cards and actions.
- Expose selected cards through `aria-pressed`.
- Provide readable labels for property and check values.
- Keep visible focus styles and sufficient disabled-state contrast.
- Mark changing pending/status copy as polite live content.
- Keep the ranking modal keyboard dismissible and return focus to its reopen control.

## Verification

- Development scenario: Buying on the local player's turn.
- Development scenario: Selling with some opponents already submitted.
- Development scenario: Game Over with the ranking modal.
- Live browser scenario: Bid, Pass, Play Card, server-response locking, and hidden opponent submissions.
- Browser verification at computer and mobile sizes.
- `npm test`.
- `npm run lint --workspace platform/web` with zero warnings.
- `npm run build`.
