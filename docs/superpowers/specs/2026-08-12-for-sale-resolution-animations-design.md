# For Sale Resolution Animations Design

## Goal

Add clear, interruptible client-side feedback for property awards and Check
sales. The effects must not change game rules, hidden-information rules,
Socket.IO behaviour, or the pace of a multiplayer game.

## Authoritative result records

The server continues to resolve every action immediately. It publishes facts,
not animation commands:

- Add a monotonic `resolutionId` and `lastResolution` to the public game state.
  Its payload is either a property-award result with one or two public
  `{ playerId, property }` awards, or a completed-sale result containing the
  same `{ playerId, property, check }` rows as `lastSale`.
- Keep `lastSale` unchanged as the completed selling result. It remains useful
  game state; `lastResolution` is the single, unambiguous transition record
  that tells the client a new result occurred.

For example, one property-award record can say that Mira received House 3
after passing. The final pass creates one record with two awards: the passer's
low House and Jon's high House as the final bidder. This avoids inferring an
award from UI state or parsing log text. Awarded properties are already public,
so this adds no hidden information.

These are game facts available in a snapshot; no new socket event, server wait,
or acknowledgement is introduced. A reconnect receives the current state and
does not replay old effects.

## Selling play strip

During `SELLING`, render a section between the offer area and the hand/action
dock. It contains one dashed card holder per player in seat order:

- The local holder renders that player's `playedProperty` face.
- An opponent with `hasPlayedProperty` renders the existing property-card
  back, never their value.
- An empty holder remains visibly empty and labelled with its player's name.

The strip is persistent throughout Selling and therefore does not depend on an
animation completing. When a sale resolves, its locally preserved resolution
snapshot may reveal all played properties because `lastSale` is public. It also
remains visible for a locally active final-sale playback after the server has
already moved the game to `GAME_OVER`.

## Animation controller

The board retains the immediately previous rendered state and reacts once to a
new `lastResolution.id`.

1. Render the new authoritative state immediately.
2. Build a local, disposable resolution snapshot from the result record and
   the prior card locations.
3. Render a fixed, pointer-inert motion layer containing a visual card clone.
   It measures source and destination elements after layout, then uses native
   Web Animations API transforms and opacity.
4. For an auction, each awarded property flies from its former offer position
   to the awarded player's ring.
5. For a sale, sort `lastSale` by property value. One row at a time enlarges
   its property in the play strip while its assigned Check flies from the
   Check area to that player's ring.
6. Remove the clone when the animation completes or is cancelled.

The animation layer has no input controls and never delays a server action or
the next state render. If a newer state arrives, cancellation removes the
current clone and the client shows the newest state; animations are not queued.
An unavailable source/destination, remount, reconnect, hidden tab, or browser
error skips the effect and leaves the authoritative board intact.

If the final sale moves the server state directly to `GAME_OVER`, the client
keeps the local sale playback visible and defers only its ranking modal until
that short sequence finishes. This is a presentation delay, not a server or
action lock; reduced motion or an unavailable animation anchor opens rankings
immediately.

## Accessibility and responsiveness

- Keep the play strip semantic and give each holder a text label; do not use
  card art as the only submitted-state signal.
- Continue existing keyboard-visible focus behaviour for real property buttons.
- Respect `prefers-reduced-motion`: skip flight and scale, retaining the
  resolved state and a brief non-moving highlight if useful.
- Measure positions only after layout and use `transform` and `opacity` so
  moving cards do not cause layout shifts. The fixed layer adapts to desktop,
  mobile, and the existing scrolling table.

## Verification

- Add focused board tests for the player play strip: self face, opponent back,
  and empty holder.
- Add unit coverage for creating and deduplicating auction/sale resolution
  snapshots, including cancellation by a newer state.
- Extend the For Sale dev scenarios with a completed auction and resolved sale
  snapshot.
- Manually verify the existing browser scenario at desktop and mobile widths:
  card paths end at the correct player, a new state cancels a running effect,
  and reduced motion produces no flight.
- Run the For Sale tests, repository test suite, zero-warning frontend lint,
  and production build before handoff.

## Scope exclusions

No animation library, synchronization timer, client prediction, new Socket.IO
event, or server-side animation pause is included. Delayed or disconnected
clients can miss visual feedback but can never delay game progress or receive
incorrect state because of it.
