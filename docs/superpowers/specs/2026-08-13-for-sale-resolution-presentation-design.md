# For Sale Resolution Presentation Design

**Date:** 2026-08-13

## Goal

Let every property-award and check-award sequence finish against the round it resolves, even when the authoritative server has already advanced to the next round. Remove the duplicate submitted-property card from the hand header because the selling slot now owns that feedback.

## Decisions

- Keep the server authoritative and advancing immediately after a valid action.
- Do not add a server `RESOLVING` phase, animation acknowledgement, or table-wide wait.
- Freeze the local For Sale game presentation while a resolution animation plays.
- Keep receiving and storing authoritative states during the freeze.
- Release the freeze to the newest authoritative state when playback finishes.
- Keep each flight at 600 ms followed by the existing 90 ms inter-step gap.
- Preserve the user's current played-slot visual styling.
- Remove the duplicate submitted-property card from the hand heading.

This follows the notification-presentation pattern used by mature online board-game platforms: server results remain authoritative, while each client serializes visual explanations locally and locks only its own interface.

## State Model

`gameState` remains the latest authoritative state supplied by `useGameState`. It is never delayed, replaced, or written by animation code.

The board adds a local `presentedGameState`:

- When no resolution is playing, it follows `gameState`.
- When a new consecutive resolution arrives, it stays on the last rendered authoritative state.
- Player strip, offer area, selling slots, hand, controls, and game-over presentation render from `presentedGameState` during playback.
- Chat, connection handling, and incoming socket state continue independently.
- The incoming resolution record supplies the award values used to reveal cards and create flyers over the frozen presentation.
- For a sale, the frozen presentation is patched only for the viewing player: remove the just-submitted property from their visible hand and place it in their slot. This prevents the final actor from seeing one card in both places while the server's resolved state is held back.
- If later authoritative updates arrive during playback, retain only the newest one; do not enqueue another cosmetic presentation behind the active one.
- When playback completes, `presentedGameState` advances directly to the newest `gameState` held in a ref.

This separation prevents the next offer from replacing the cards underneath the current animation without making animation state authoritative.

## Resolution Admission Rules

A resolution is animated only when all of these are true:

- The document is visible.
- Reduced motion is not requested.
- The incoming `resolutionId` is exactly one greater than the last presented resolution ID.
- The client was already mounted and observing the preceding state, so it has a valid visual snapshot and offer-card anchors.
- No reconnect or restart reset invalidated the local presentation.

Otherwise the client skips cosmetic playback, cancels any local presentation timers, and immediately presents the newest authoritative state.

Examples:

- Client presents resolution 20 and receives 21 while visible: freeze and play 21.
- Client presents 20 and reconnects at 23: skip 21 and 22, show 23 immediately.
- Client loads a room whose current state already contains resolution 21: show the current board without replaying 21.
- Client becomes hidden during playback: cancel and catch up instead of waiting for throttled browser timers.

## Playback Lifecycle

For an admitted resolution:

1. Keep the current `presentedGameState` frozen; for a sale, move the viewing player's awarded property from their frozen hand to their slot.
2. Record the incoming resolution as the active presentation.
3. Build motion steps from the frozen offer anchors and current player anchors.
4. For a sale, reveal all submitted property faces in the frozen slots and sort awards from lowest property to highest.
5. For each step, emphasize the corresponding property when applicable and fly its awarded check or property to the player.
6. Wait 600 ms for the flight and 90 ms before starting the next step.
7. Clear flyers, revealed sale cards, and emphasis.
8. Advance `presentedGameState` directly to the latest authoritative state and restore interaction.

If no usable motion steps exist, release immediately rather than displaying a frozen board with no explanation.

## Local Interaction Lock

While a presentation is active:

- Disable bid, pass, property selection, and play-card actions locally.
- Keep the existing server validation unchanged as the final guard.
- Do not emit an animation acknowledgement.
- Do not prevent other connected players from advancing.

The local lock ends when playback finishes, is skipped, is cancelled, or hits its watchdog deadline.

## Completion And Watchdog

Normal completion follows the ordered playback sequence. Existing token-gated timers continue to prevent stale callbacks from altering a newer presentation.

Add one total watchdog derived from the number of steps:

`stepCount * (600 ms + 90 ms) + 250 ms`

If the normal sequence has not completed by then, the watchdog cancels local playback and presents the newest authoritative state. The watchdog is a safety release, not the primary animation clock.

## Visibility, Reconnect, And Restart

- On `visibilitychange` to hidden: cancel playback and synchronize the latest authoritative state.
- On return to visible: do not resume or replay the cancelled animation.
- On a lower/reset resolution ID: cancel playback, clear all local presentation state, reset the seen ID, and present the reset authoritative state.
- On a resolution ID gap greater than one: treat it as missed history and jump to the latest state.
- On fresh mount or refresh: observe the current resolution ID without animating it.

These rules ensure background timer throttling, packet loss, reconnects, and server restarts cannot leave the player frozen.

## Submitted Property Cleanup

Remove the `.fs-submitted-card` block from the hand heading and delete its unused CSS, including responsive overrides.

The player's submitted property remains visible in their own `SellingPlayStrip` slot. `SellingControls` keeps its submitted status and disabled action state, so removing the duplicate card does not remove action feedback or accessibility information.

## Accessibility And Motion Preferences

- Preserve each slot's existing accessible holder label.
- Keep current player-name overflow behavior and the user's current slot styling.
- With `prefers-reduced-motion: reduce`, skip the presentation freeze and show the latest authoritative state immediately.
- A skipped animation must never delay controls or rankings.
- Final rankings remain deferred only while an admitted final-sale presentation is actively playing.

## Testing

Add focused coverage for:

- The hand heading no longer renders `.fs-submitted-card` or its duplicate property face.
- Submitted local property still appears in the player's slot and controls still report the submitted state.
- A consecutive resolution freezes the previously presented offer and board state.
- Authoritative updates received during playback do not replace the frozen presentation.
- Completion releases directly to the newest authoritative state.
- A resolution ID gap, restart/lower ID, hidden document, fresh mount, and reduced-motion preference skip or cancel playback and release the local lock.
- The watchdog releases playback if normal completion does not occur.
- Existing redaction, award ordering, final-ranking deferral, and stale-timer cancellation remain intact.

Run focused For Sale board and motion tests, the full repository suite, frontend lint, production build, and the existing `resolution-motion` browser scenario at desktop and 390 px widths.

## Non-Goals

- No server-side animation timer or `RESOLVING` phase.
- No client acknowledgement barrier.
- No replay of multiple missed cosmetic resolutions.
- No persistence of client presentation state.
- No new Socket.IO event or delivery guarantee.
- No new animation dependency or generalized queue abstraction.
- No redesign of the user's current slot styling.
