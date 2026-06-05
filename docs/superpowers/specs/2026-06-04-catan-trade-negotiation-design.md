# Catan — Player-Trade Negotiation Redesign

**Date:** 2026-06-04
**Status:** Design approved, pending spec review
**Scope:** `games/catan` player-to-player trading only. Bank/port trading is untouched.

## Problem

Today's player trade auto-executes on the **first** accept and gives the proposer
no visibility or choice:

- The proposer never sees who accepted or rejected; the swap just completes with
  whoever clicked first (`handleRespondTrade`, engine.js ~L1180). If two opponents
  would accept, it's a socket race — the loser gets `TRADE_NOT_OPEN`.
- **Reject is non-binding and invisible.** It only emits a chat line; the offer is
  not deleted and the rejecter is not removed, so their modal immediately re-renders
  the accept/reject view and they can spam reject.
- **Responders are trapped in the modal.** `Board.jsx` renders the modal while
  `offerForUs` is true; the X and backdrop only flip `tradeOpen`, so the modal
  re-opens. An opponent who doesn't want the trade cannot dismiss the overlay.
- **Stale offers survive interrupts.** If the proposer plays a Knight after
  proposing, the phase leaves `MAIN_PHASE`; `RESPOND_TRADE` is no longer a legal
  action, so an opponent's accept silently fails with `WRONG_PHASE` while the live
  button is still shown.
- No give/want overlap guard (can offer `{WOOD:1}` for `{WOOD:1}`).

The resource arithmetic itself is correct — the swap is conserved and pre-checked.
The defects are all in the **negotiation protocol**, not the ledger.

## Goal

Model real face-to-face Catan haggling:

1. The active player broadcasts an offer to all opponents.
2. Each opponent signals **accept** or **reject**, and may **change their mind**
   freely until the deal is sealed.
3. The proposer sees each opponent's live status and **chooses** which accepter to
   trade with (or cancels). Only that handshake performs the swap.

Decisions locked during brainstorming (and a follow-up review):
- **Model:** proposer picks partner (not first-accept).
- **Targeting:** broadcast only — no "offer to a specific player" UI. (Engine keeps
  the `targetIds` field for redaction compatibility but the frontend always sends
  `null`.)
- **Mind-changing:** responders may toggle accept↔reject until the proposer confirms.
- **Wash trades allowed:** a resource may appear on both give and want (no overlap
  restriction); the only requirement is that each side actually holds its cards.
- **One trade at a time:** while a player-trade offer is open, the proposer cannot
  bank/port trade or open a second offer (`TRADE_IN_PROGRESS`).
- **Status visible to all:** every player who can see the offer sees the full
  accept/reject/pending list (Bob can see whether Carol accepted Alice's offer).
- **Never trapped:** an incoming offer pops the panel open once but the player can
  always close it and reopen it via the dock badge, whether or not they've decided.
- **Disabled-trade reason:** clicking the greyed 交易 card surfaces *why* it's
  unavailable as a toast.
- **Chat policy:** chat lines are emitted only for committed facts — proposal
  announced, deal confirmed, offer cancelled. Live accept/reject toggling is shown
  only as status badges in the modal, never logged (avoids haggling spam). This is a
  deliberate, narrow deviation from the "every state-mutating action emits a chat
  message" convention.

## Data shape

`gameState.pendingTrade` gains a per-responder status map:

```js
pendingTrade = {
  proposerId,
  give,             // resource bag the proposer gives
  want,             // resource bag the proposer wants
  targetIds: null,  // always null (broadcast); retained for redaction compat
  responses: {}     // pid -> 'accept' | 'reject'   ← NEW
}
```

`responses` rides along inside `pendingTrade`, so the existing visibility gate in
`getStateForPlayer` already broadcasts it to everyone who can see the offer
(which, for a broadcast offer, is everyone). All opponents can see each other's
stances — matching a face-to-face table.

## Engine / protocol changes (`games/catan/backend/engine.js`, `shared/constants.js`)

**`handleProposeTrade`**
- Reject with `ERRORS.TRADE_IN_PROGRESS` if a `pendingTrade` is already open
  (one trade at a time).
- Initialize `responses: {}`.
- Wash trades are allowed — no give/want overlap check.
- Chat: unchanged "提议交易" line.

**`handleTradeWithBank`**
- Reject with `ERRORS.TRADE_IN_PROGRESS` if a `pendingTrade` is open (the bank is
  locked until the player-trade resolves).

**`handleRespondTrade`** — now records, never swaps
- Validate `response ∈ {accept, reject}`; responder is not the proposer; responder
  is a legal target.
- On `accept`, re-check the responder can afford `want`; if not →
  `ERRORS.INSUFFICIENT_RESOURCES` (no record written).
- Write `responses[responderId] = response` (overwrites a prior stance — mind change).
- **No chat line, no transfer.** Returns `{ success: true }` so the broadcast
  carries the updated status.

**`handleConfirmTrade` (NEW), action `CONFIRM_TRADE { partnerId }`** — proposer only
- Reached through the normal current-player dispatch path (proposer is the active
  player), so no out-of-turn handling is needed.
- Validate `pendingTrade` exists and `proposerId === current.id`.
- Validate `responses[partnerId] === 'accept'`, else `ERRORS.TRADE_PARTNER_NOT_READY`.
- Re-validate both sides still hold the goods (`hasAllResources`); if the proposer
  spent the cards mid-offer → `ERRORS.INSUFFICIENT_RESOURCES` and delete the offer;
  if the partner can no longer afford → `ERRORS.INSUFFICIENT_RESOURCES`, keep offer
  open (another accepter may still be valid) and delete `responses[partnerId]` so
  that partner's badge reverts to ⏳/等待.
- Perform `transferBag` both directions + econ stats (the code that currently lives
  in `handleRespondTrade` moves here).
- `delete gameState.pendingTrade`.
- Chat: "X ↔ Y 交易完成 (...)".

**`handleCancelTrade`** — unchanged.

**Interrupt cleanup** — clear `pendingTrade` whenever the phase leaves `MAIN_PHASE`
mid-offer. The only dev-card interrupts that can fire while an offer is open are
`playKnight` and `playRoadBuilding` (both reachable from MAIN_PHASE); fold a
`delete gameState.pendingTrade` into each. (A roll can't coexist with an open offer
— trades are MAIN_PHASE-only and you roll in TURN_START — and `handleEndTurn`
already deletes it.)

**`constants.js`**
- `ACTIONS.CONFIRM_TRADE = 'CONFIRM_TRADE'`.
- Add `'CONFIRM_TRADE'` to `PHASE_ACTIONS[MAIN_PHASE]`.
- `ERRORS.TRADE_PARTNER_NOT_READY = 'TRADE_PARTNER_NOT_READY'`.
- `ERRORS.TRADE_IN_PROGRESS = 'TRADE_IN_PROGRESS'`.

**Redaction** — no structural change; add a test asserting `responses` is visible
to a non-proposer viewer of a broadcast offer, and that `pendingTrade` is hidden
from a non-target viewer.

## Frontend changes (`.jsx` only — hot-reload, no game-state loss)

**`OfferWaitingView` (proposer) — `TradeModal.jsx`**
- For each opponent, render a row with a live status badge:
  - ⏳ 等待 (no entry in `responses`)
  - ✓ 接受 (accept) — with a **「成交」** button → `CONFIRM_TRADE { partnerId }`
  - ✗ 拒绝 (reject)
- Keep the offer summary (出/要) and the 撤销方案 button.

**`ResponderView` — `TradeModal.jsx`**
- Always show 接受 / 拒绝 with the responder's current stance highlighted; clicking
  the other one re-sends `RESPOND_TRADE` (mind change).
- Disable 接受 when the responder can't afford `want` (existing `canAfford` guard).
- Render the shared **`TradeStatusList`** (read-only, self excluded) so the responder
  also sees how the other opponents have responded.
- The modal `×` always closes (see `Board.jsx`).

**`TradeStatusList` — shared component**
- Renders one row per opponent with a live ⏳/✓/✗ badge. With `confirmable` (proposer
  view) it adds a 成交 button beside each accepter wired to `CONFIRM_TRADE`; read-only
  for responders. Used by both `OfferWaitingView` and `ResponderView`.

**`Board.jsx` — never trap the player**
- The modal is driven purely by `tradeOpen`. An effect pops it open **once** when a
  new incoming offer appears and closes it when the offer resolves; otherwise the `×`
  and the `BottomDock` badge give the player full open/close control at any time,
  decided or not.

**`BottomDock.jsx` — disabled-trade reason**
- The 交易 card is "soft-disabled" (`ActionCardShell` keeps it clickable when an
  `onDisabledClick` is supplied); clicking the greyed card calls `onInvalidAction`
  with the reason so the player learns why it's unavailable.
- The bank tab (`BankTradeBody`) shows a "finish/cancel the open offer first" notice
  while a `pendingTrade` exists.

## Phase breakdown

**Phase 1 — Engine + protocol (backend; the only phase touching `.js`/`.json`,
so exactly one server restart). TDD.**
- `pendingTrade.responses`; `RESPOND_TRADE` records; `CONFIRM_TRADE` handler;
  give/want overlap guard; clear-offer-on-interrupt; constants (action,
  phase-actions, error); redaction test.
- Tests: accept/reject recorded; mind-change overwrites; confirm executes & closes;
  confirm on non-accepter → `TRADE_PARTNER_NOT_READY`; confirm re-validates goods
  (proposer spent mid-offer); reject never swaps; overlap rejected; offer cleared
  when a Knight is played mid-offer; `responses` visible in redacted state.

**Phase 2 — Proposer UI (`.jsx`).** Rebuild `OfferWaitingView` with live per-opponent
status + 成交 buttons wired to `CONFIRM_TRADE`.

**Phase 3 — Responder UX + un-trap modal (`.jsx`).** `ResponderView` toggle + working
close; `Board.jsx` force-open only when unanswered; reopen via BottomDock badge.

**Phase 4 — Verification.** Full `npm test`; 2-tab manual smoke checklist (propose →
both respond → proposer confirms one → other's modal dismisses; all-reject; cancel;
knight-clears-offer; proposer-spends-then-confirm). Chat-wording polish.

## Test plan

- **Unit (Phase 1, vitest):** all engine bullet points above, added to the existing
  catan engine test suite.
- **Manual (Phase 4):** two browser tabs sharing a room; the interactive
  socket/modal behavior unit tests can't fully cover.

## Out of scope (YAGNI)

- Directed/targeted offers UI.
- Counter-offers from responders.
- Multiple sequential confirms from one offer (one confirm closes the offer; propose
  again for another trade).
- Resource escrow (re-validation at confirm time is sufficient).
- Any change to bank/port trading.
