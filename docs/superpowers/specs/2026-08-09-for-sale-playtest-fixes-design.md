# For Sale Playtest Fixes Design

## Scope

Fix three observed playtest issues without changing game rules or adding new UI surfaces:

1. Reset the bid control to the authoritative minimum when a new bidding state begins.
2. Publish For Sale action logs into the existing Chat panel as system messages.
3. Keep the complete property hand visible without horizontal scrolling while reducing the desktop control area to 30% or less.

## Bid Control

The server remains authoritative. The frontend derives the minimum legal bid as `highestBid + 1` and resets the local stepper value whenever that minimum changes.

Examples:

- A new auction resets `highestBid` to `0`, so the displayed bid resets to `1` instead of retaining the player's previous bid.
- If the current highest bid is `6`, the next bidder starts at `7`.
- Bid and Pass remain disabled after submission until the server responds.

## Chat Log Delivery

For Sale keeps `gameState.log` as its authoritative game history. Around each successful action, the engine records the previous log length and returns every newly appended line as `chatMessages`. The platform's existing system-chat broadcaster then delivers those lines to the normal Chat panel, matching games such as Catan and No Thanks.

Examples:

- A successful bid adds `Mira bid 5 Bills.` to Chat.
- The final Pass in an auction may produce Pass, winner, and newly revealed Houses lines; all are delivered once and in order.
- Rejected or malformed actions produce no Chat line and do not mutate the log.

The frontend will not map the entire state log into Chat. That would reorder player chat, replay old entries after state refreshes, and duplicate messages on reconnect.

## Hand And Control Layout

The existing dock remains one component and uses native CSS Grid.

On desktop:

- The dock uses `7fr 3fr`, keeping controls at no more than 30% of the available dock width.
- Bid controls stack compactly within the narrower action column.
- The hand uses an auto-fitting grid with cards capped at their current maximum size and allowed to shrink to fit.
- Ten cards use one row where space permits and wrap when the available width is narrower; horizontal scrolling is removed.

On mobile:

- Controls remain below the hand.
- The same hand grid wraps naturally. At the tested 390px viewport, ten cards render as two rows of five without horizontal scrolling.

The browser prototype at 1440px measured a 29% control column, a 691px hand column, ten 61px cards in one row, and zero hand overflow.

## Error Handling And Compatibility

- Existing server validation, hidden-information redaction, pending-button locking, and persistence flow remain unchanged.
- The shared GameHub, ChatPanel, socket event names, and contracts remain unchanged because `chatMessages` is already supported.
- No dependency, new Log tab, or speculative layout abstraction is added.

## Verification

- Add focused engine tests proving successful actions return the exact new log entries as `chatMessages`, including a multi-line auction resolution, while rejected actions remain silent.
- Run the existing For Sale frontend and engine tests, then the full test suite.
- Run zero-warning frontend lint and the production build.
- Browser-check the existing three-player scenario at 1440px and 390px with ten hand cards: no horizontal hand scroll, controls at or below 30% on desktop, and all controls remain reachable.
- Browser-check a new auction state resets the bid stepper to `1` and successful action messages appear in Chat.
