# Catan Keyboard Shortcuts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `r` (roll dice) and `e` (end turn) keyboard shortcuts to Catan, with phase-keyed hint text appended to the turn banner for all players.

**Architecture:** Two self-contained edits — `TurnBanner.jsx` appends a hint string when the current phase has a bound key; `BottomDock.jsx` registers a `document` keydown listener that silently no-ops when the action is invalid or a text input is focused. No new files.

**Tech Stack:** React (`useEffect`), existing `PHASES` / `ACTIONS` constants from `games/catan/shared/constants.js`.

---

### Task 1: Add phase-keyed hint text to TurnBanner

**Files:**
- Modify: `games/catan/frontend/components/hud/TurnBanner.jsx`

The banner already constructs a `text` string from phase and player info. We add a `KEY_HINT` map and append the hint whenever the current phase has one. No `isYou` gate — all players and spectators see the hint.

- [ ] **Step 1: Open the file and locate the text construction**

Read `games/catan/frontend/components/hud/TurnBanner.jsx`. The relevant section is:

```js
const text = isSetup
    ? setupBannerText(gameState, current, isYou)
    : `${current.name} (${current.color}) · ${PHASE_LABEL[gameState?.phase] || gameState?.phase || ''}`;
```

- [ ] **Step 2: Add the KEY_HINT map and update the text line**

Add the `KEY_HINT` map directly after the existing `PHASE_LABEL` map, then update the `text` assignment:

```js
const PHASE_LABEL = {
    SETUP_ROUND_1: '开局第一轮',
    SETUP_ROUND_2: '开局第二轮',
    TURN_START:    '准备掷骰',
    MAIN_PHASE:    '主回合',
    WAIT_DISCARD:  '弃牌中',
    MOVE_ROBBER:   '移动强盗',
    ROAD_BUILDING: '修路卡',
    END_GAME:      '游戏结束',
};

const KEY_HINT = {
    TURN_START: '(按 R 掷骰)',
    MAIN_PHASE: '(按 E 结束回合)',
};
```

Then update the `text` line inside `TurnBanner`:

```js
const hint = KEY_HINT[gameState?.phase];
const text = isSetup
    ? setupBannerText(gameState, current, isYou)
    : `${current.name} (${current.color}) · ${PHASE_LABEL[gameState?.phase] || gameState?.phase || ''}${hint ? ` ${hint}` : ''}`;
```

- [ ] **Step 3: Verify lint passes**

```bash
npm run lint --workspace platform/web
```

Expected: 0 errors, 0 warnings.

- [ ] **Step 4: Commit**

```bash
git add games/catan/frontend/components/hud/TurnBanner.jsx
git commit -m "feat(catan): show key binding hint in turn banner"
```

---

### Task 2: Add keyboard handler to BottomDock

**Files:**
- Modify: `games/catan/frontend/components/hud/BottomDock.jsx`

`canRoll` and `canMainPhase` are already computed booleans in this component, and `sendAction` is a prop. Add a `useEffect` alongside the existing dice-animation effect (around line 124).

- [ ] **Step 1: Add the useEffect inside `BottomDock`**

Place this block directly after the existing `useEffect` for the dice rolling animation (after line ~130):

```js
useEffect(() => {
    const handleKeyDown = (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.contentEditable === 'true') return;
        if (e.key.toLowerCase() === 'r' && canRoll) sendAction(ACTIONS.ROLL_DICE);
        if (e.key.toLowerCase() === 'e' && canMainPhase) sendAction(ACTIONS.END_TURN);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
}, [canRoll, canMainPhase, sendAction]);
```

- [ ] **Step 2: Verify lint passes**

```bash
npm run lint --workspace platform/web
```

Expected: 0 errors, 0 warnings.

- [ ] **Step 3: Commit**

```bash
git add games/catan/frontend/components/hud/BottomDock.jsx
git commit -m "feat(catan): r to roll dice, e to end turn keyboard shortcuts"
```

---

### Task 3: Browser verification

**Files:** none — verification only.

- [ ] **Step 1: Start the dev server**

```bash
npm run dev
```

- [ ] **Step 2: Open a Catan game in the browser**

Navigate to `http://localhost:5173`. Create a room, start a Catan game with enough players (use Dev Panel bots if available).

- [ ] **Step 3: Verify turn banner hint text**

In TURN_START phase, the banner should read e.g.:  
`"Alice (red) · 准备掷骰 (按 R 掷骰)"`

In MAIN_PHASE, it should read:  
`"Alice (red) · 主回合 (按 E 结束回合)"`

In other phases (WAIT_DISCARD, MOVE_ROBBER, setup rounds), no hint should appear.

- [ ] **Step 4: Verify R key rolls dice**

When it is your turn and the phase is TURN_START, press `r`. The dice should animate and production should resolve (phase advances to MAIN_PHASE).

- [ ] **Step 5: Verify E key ends turn**

When it is your turn and the phase is MAIN_PHASE, press `e`. The turn should advance to the next player.

- [ ] **Step 6: Verify silent no-op when invalid**

Press `r` during MAIN_PHASE (after rolling). Nothing should happen — no error, no toast.  
Press `e` during TURN_START (before rolling). Nothing should happen.

- [ ] **Step 7: Verify chat box guard**

Click into the chat input. Type `r` and `e`. The characters should appear in the text field and no game action should fire.
