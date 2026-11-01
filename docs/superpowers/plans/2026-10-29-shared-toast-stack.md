# Shared Toast Stack Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this small approved change inline.

**Goal:** Show at most three global toasts, each for five seconds, with exact-message merging and type-neutral overflow.

**Architecture:** Keep the existing `showToast(message, type)` API. A small pure reducer owns admission/dismissal; the provider owns expiry timers; Dialog renders the stack. Forms and game-specific error state remain in their existing owners.

**Tech Stack:** Existing React, Vite, Tailwind and Vitest; no new dependencies.

**Spec:** User-approved conversation; resulting contract belongs in `docs/ui-ux.md` and `platform/web/README.md`.

## Global Constraints

- Three visible toasts across all viewport sizes; oldest at the top.
- Each toast expires five seconds after its latest occurrence; adding another toast does not extend it.
- Exact same message merges in place, retains its ID and refreshes expiry. Distinct messages remain separate even when they have the same type. Error severity cannot be downgraded by a repeated ordinary message.
- At capacity, the newest notification replaces the oldest regardless of type. No hidden queue or severity-based slot protection.
- Manual dismissal removes only that toast. Cleanup timers on unmount and ignore stale expiry callbacks after renewal.
- Preserve current colors and confirmation dialogs. Keep form validation inline. User explicitly waived the source exercise for this task.

## Review Focus

- Rapid calls before a React render must still enforce the three-toast limit.
- Duplicate renewal must survive an already queued old expiry callback.
- A long message or three close buttons must fit 320px with 44px touch targets.
- Expired notifications must not block a new one after a throttled/background timer.
- Confirm dialogs and inline form errors retain their existing behavior.

## Tasks

Review follow-up (2026-11-01): the user requested implementing the single polite
announcement region and clarifying the superseded four-second documentation.
The user subsequently approved implementing persistent-status/toast layout and
short viewport overflow fixes. Use one shared portal host before the toast
section, in a single fixed flex column. Status ownership stays in RoomProvider
and OfflinePlayersBanner. Bound the viewport with `100dvh` and safe-area margins;
scroll the whole notice area if required so even an unusually tall persistent
status cannot make later toasts unreachable. Keep 44px close targets and 5-second
deadlines. Add overlap/scroll/reconnect checks to the existing browser scenario
and use its production preview to show normal and 320×280 layouts.

Offline reminder follow-up: remove its pulse animation and add a 44px dismiss
control. Dismissal is local to the current room and sorted offline player-ID
set, while RoomPanel keeps the actual offline status. Ordinary updates and
roster reordering preserve dismissal; roster changes show an updated reminder.

1. [x] Add failing reducer tests for independent deadlines, merging, type-neutral overflow, stale expiry and dismissal; implement the reducer/provider lifecycle.
2. [x] Render accessible independent toast cards in the existing Dialog; add a development-only shared preview for deterministic browser verification.
3. [x] Document the contract; run the full test suite, zero-warning platform lint, production build, Edge timing/layout checks and Catan's existing live resource-shortage scenario; review the final diff. The Catan Board file's separate lint run still reports three unchanged findings outside this diff.
