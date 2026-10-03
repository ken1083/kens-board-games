# Catan panel keyboard implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution. Track steps with checkboxes.

**Goal:** Ship the user-approved panel keyboard matrix and discoverable shortcut help; put Catan desktop lobby/restart/end actions in More.

**Architecture:** Keep the existing Catan modal styles and draggable content. A small native-dialog wrapper supplies browser focus containment and background inertness, with explicit initial/return focus and busy cancellation guards. Keep server authority and action payloads unchanged.

**Tech Stack:** React/Vite/Tailwind, native HTML dialog/popover, existing Playwright/Edge and Vitest.

**Spec:** User-approved keyboard tables in this chat; owning implemented behavior in games/catan/RESPONSIVE_UI.md.

## Global constraints

- Preserve UTF-8, dirty worktree changes, Catan theme, rules, and socket contracts.
- Use Node >=22.22.0 <23. No new dependencies.
- Existing game controls keep their actions; Enter/Space only activate focused buttons.
- Escape cancels unsubmitted Plenty/Monopoly; hides trade/discard/steal/gold/end stats without removing authoritative tasks or offers. Submission blocks dismissal.
- More is available on Catan phone/desktop; host-only restart/end actions retain confirmation, lobby retains confirmation. Other games retain their desktop arrangement.
- Test every approved table condition, not only a representative panel.

## Review focus

- A server broadcast unrelated to a pending action must not release submission guards.
- Multiple native dialogs or a popover must consume Escape once, preserving the underlying dialog.
- Automatic modal closure must not focus a removed/disabled/offscreen trigger.
- Repeated keys, IME, editable descendants, modifiers and background shortcuts must not send actions.
- Banking several received cards must remain busy until all requested exchanges are reflected.

### Task 1: Shared Catan dialog behavior

Files: new components/hud/CatanModal.jsx; existing TradeModal, DiscardModal, StealPicker, ResourcePickerModal, EndGameStats, Board; new panelSubmission.js/test; keyboard.browser-check.mjs.

- [x] Write browser assertion for dialog semantics, title focus, native Tab containment and Escape; run against existing discard and observe failure.
- [x] Implement wrapper using native showModal/cancel/close, existing overlay, focused title and fallback focus; migrate all five surfaces.
- [x] Add submission tracking for trade/discard/steal with authoritative settlement checks; existing resource submission tracking remains.
- [x] Test each panel/state with forward/reverse Tab, button activation, title non-activation, Escape, pending submission and focus restoration.

### Task 2: Shortcuts and help

Files: BottomDock, Board; new KeyBindingsModal; GameTopNav and its test; chromeTheme.css.

- [x] Write failing nav assertions: two visible-layout triggers, one shared More, desktop host actions inside More, help entry; retain non-host restrictions and other-game layout.
- [x] Add More/help callback to Catan; show compact read-only key/action/condition help using the same wrapper.
- [x] Guard R/E for dialogs/popovers, composing/editing/modifiers/repeat; preserve phase and gold conditions.
- [x] Exercise every allowed/rejected shortcut condition, keyboard reopen, help and native menu behavior in browser.

### Task 3: Verification and records

Files: DEV_SCENARIOS.md; games/catan/RESPONSIVE_UI.md; frontend/README.md; docs/keyboard-controls-roadmap.md; keyboard test report.

- [x] Run live discard/steal/trade/bank/resource flows and assertions on actual resources/cards/tasks.
- [x] Run narrow portrait, short landscape and desktop keyboard/layout checks; inspect screenshots.
- [x] Run npm test, zero-warning frontend lint, build, and relevant existing panel browser checks.
- [x] Publish a per-condition report distinguishing component-controlled checks, real live checks and device limitations. Update owning docs with shipped bindings only.

No commit or merge is required for this dirty worktree task.
