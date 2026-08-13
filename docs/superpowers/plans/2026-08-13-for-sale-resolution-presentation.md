# For Sale Resolution Presentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Keep the resolved For Sale round visible until its property/check flights finish, then catch the local board up to the newest authoritative state without letting animation or a slow client block the server or other players.

**Architecture:** `useGameState` continues to own the latest authoritative `gameState`. `Board.jsx` adds one local `presentedGameState` plus refs for the active resolution and latest state. The rendered playfield freezes on the previously presented state only for a consecutive, visible resolution; existing token-gated timers play it and one watchdog releases it. Gaps, resets, hidden tabs, reduced motion, refreshes, and missing anchors skip presentation and render the latest state immediately.

**Tech Stack:** React 19, Vite, vanilla CSS, native Web Animations API, Vitest, existing For Sale dev scenario.

## Global Constraints

- Do not change the server, engine, shared wire contracts, Socket.IO events, redaction, persistence, routes, or game rules.
- Do not add an acknowledgement, server `RESOLVING` phase, queue, dependency, or reusable animation framework.
- Keep each flight at 600 ms and the existing inter-step gap at 90 ms.
- Keep receiving authoritative state while the local playfield is frozen; never write presentation state back to the server.
- Keep at most the newest authoritative state during playback. Do not replay a backlog.
- Preserve the user's current `.fs-played-slot` background, radius, and inset-shadow styling. It intentionally replaces the earlier dashed-border design.
- Preserve unrelated dirty-worktree files. The existing uncommitted 600 ms edits in `Board.jsx` and `ResolutionFlyLayer.jsx`, and the user's current slot CSS edits, are in scope and must survive.
- Use `apply_patch` for edits. Do not add a DOM-test dependency; pure Vitest coverage plus the existing browser scenario is sufficient.
- Make one implementation commit at the end because the in-scope pre-existing edits and the new work overlap the same files.

---

### Task 1: Remove the duplicate submitted card without changing slot feedback

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:590-604`
- Modify: `games/for-sale/frontend/for-sale.css:600-623,935-938`
- Test: `games/for-sale/frontend/Board.test.js:91-100,334-377`

**Interfaces:**
- Keep `SellingPlayStrip({ players, meId, resolutionAwards, activePlayerId })` unchanged.
- Keep `SellingControls` text such as `Property 18 submitted` unchanged.
- Remove only the `.fs-submitted-card` hand-heading rendering and its dead CSS.

- [ ] **Step 1: Update the stale slot-style contract and add the duplicate-card regression test**

Replace the old dashed-border assertion in `styles played property borders on slots only and scrolls long names` with a contract matching the user's current style:

```js
const slotRule = propertyCardStyles.match(/\.fs-played-slot\s*\{([^}]*)\}/)?.[1] ?? '';
expect(slotRule).not.toContain('border:');
expect(slotRule).toContain('background: var(--fs-wood-dark);');
expect(slotRule).toContain('box-shadow:');
```

Rename the test to `preserves custom played slots and scrolls long names`. Keep its name-overflow and structurally empty holder assertions.

In `renders the selling played strip with redaction-safe labels and stable ids`, add:

```js
expect(html).not.toContain('class="fs-submitted-card"');
expect(html.match(/aria-label="Property 18"/g)).toHaveLength(1);
expect(html).toContain('Property 18 submitted');
```

The single `Property 18` face must be in Ken's played slot; the controls retain the submitted status.

- [ ] **Step 2: Run the focused test and verify RED**

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: FAIL because the hand heading still renders a second `Property 18` card and `.fs-submitted-card`.

- [ ] **Step 3: Remove only the duplicate markup and dead CSS**

Delete this block from the hand heading in `Board.jsx`:

```jsx
{submittedProperty !== null && (
    <div className="fs-submitted-card">
        <span>Submitted</span>
        <PropertyCard value={submittedProperty} />
    </div>
)}
```

Delete the desktop `.fs-submitted-card` rules and the mobile `.fs-submitted-card` override from `for-sale.css`. Do not modify `.fs-played-slot`.

- [ ] **Step 4: Run the focused test and verify GREEN**

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: PASS. Leave the changes uncommitted until Task 4.

---

### Task 2: Put admission, frozen-sale correction, and timing in tested pure helpers

**Files:**
- Modify: `games/for-sale/frontend/resolution-motion.js`
- Modify: `games/for-sale/frontend/resolution-motion.test.js`
- Modify: `games/for-sale/frontend/ResolutionFlyLayer.jsx:1-4,38`
- Later consume from: `games/for-sale/frontend/Board.jsx`

**Interfaces:**

```js
export const RESOLUTION_FLIGHT_MS = 600;
export const RESOLUTION_STEP_GAP_MS = 90;
export const RESOLUTION_WATCHDOG_BUFFER_MS = 250;
export function shouldPresentResolution(options) { /* boolean */ }
export function resolutionWatchdogMs(stepCount) { /* number */ }
export function buildResolutionSnapshot(gameState, resolution, viewerId) { /* state */ }
```

- [ ] **Step 1: Write failing helper tests**

Extend the import in `resolution-motion.test.js` and add these focused cases:

```js
it('admits only a consecutive visible resolution with a frozen snapshot', () => {
    const ready = {
        previousId: 20,
        nextId: 21,
        hasSnapshot: true,
        hidden: false,
        reducedMotion: false,
        active: false,
    };

    expect(shouldPresentResolution(ready)).toBe(true);
    expect(shouldPresentResolution({ ...ready, nextId: 23 })).toBe(false);
    expect(shouldPresentResolution({ ...ready, nextId: 0 })).toBe(false);
    expect(shouldPresentResolution({ ...ready, hidden: true })).toBe(false);
    expect(shouldPresentResolution({ ...ready, reducedMotion: true })).toBe(false);
    expect(shouldPresentResolution({ ...ready, active: true })).toBe(false);
    expect(shouldPresentResolution({ ...ready, hasSnapshot: false })).toBe(false);
});

it('derives one total watchdog from the ordered steps', () => {
    expect(resolutionWatchdogMs(3)).toBe(2320);
    expect(resolutionWatchdogMs(6)).toBe(4390);
});

it('moves the viewers resolved sale property from the frozen hand to the slot', () => {
    const state = {
        phase: PHASES.SELLING,
        players: [
            { id: 'mira', properties: [3, 18], playedProperty: null },
            { id: 'jon', propertyCount: 2, hasPlayedProperty: false },
        ],
    };
    const resolution = {
        kind: RESOLUTION_KINDS.SALE,
        awards: [
            { playerId: 'mira', property: 18, check: 10 },
            { playerId: 'jon', property: 30, check: 15 },
        ],
    };

    const frozen = buildResolutionSnapshot(state, resolution, 'mira');

    expect(frozen.players[0]).toMatchObject({ properties: [3], playedProperty: 18 });
    expect(frozen.players[1]).toBe(state.players[1]);
    expect(state.players[0]).toMatchObject({ properties: [3, 18], playedProperty: null });
    expect(buildResolutionSnapshot(state, { ...resolution, kind: RESOLUTION_KINDS.PROPERTY_AWARDS }, 'mira')).toBe(state);
});
```

Import `PHASES` alongside `RESOLUTION_KINDS` for the snapshot fixture.

- [ ] **Step 2: Run the motion test and verify RED**

```powershell
npx.cmd vitest run games/for-sale/frontend/resolution-motion.test.js
```

Expected: FAIL because the new exports do not exist.

- [ ] **Step 3: Implement the smallest pure helpers**

Add to `resolution-motion.js`:

```js
export const RESOLUTION_FLIGHT_MS = 600;
export const RESOLUTION_STEP_GAP_MS = 90;
export const RESOLUTION_WATCHDOG_BUFFER_MS = 250;

export function shouldPresentResolution({
    previousId,
    nextId,
    hasSnapshot,
    hidden,
    reducedMotion,
    active,
}) {
    return Number.isSafeInteger(previousId)
        && Number.isSafeInteger(nextId)
        && nextId === previousId + 1
        && hasSnapshot
        && !hidden
        && !reducedMotion
        && !active;
}

export function resolutionWatchdogMs(stepCount) {
    return stepCount * (RESOLUTION_FLIGHT_MS + RESOLUTION_STEP_GAP_MS)
        + RESOLUTION_WATCHDOG_BUFFER_MS;
}

export function buildResolutionSnapshot(gameState, resolution, viewerId) {
    if (resolution?.kind !== RESOLUTION_KINDS.SALE) return gameState;
    const award = resolution.awards?.find(item => item.playerId === viewerId);
    if (!award) return gameState;

    return {
        ...gameState,
        players: gameState.players.map(player => player.id === viewerId
            ? {
                ...player,
                properties: (player.properties ?? []).filter(value => value !== award.property),
                playedProperty: award.property,
            }
            : player),
    };
}
```

This is presentation-only and never mutates the authoritative object.

- [ ] **Step 4: Make the flyer consume the shared flight duration**

In `ResolutionFlyLayer.jsx`, import `RESOLUTION_FLIGHT_MS`, remove its local `DURATION_MS`, and set Web Animations `duration: RESOLUTION_FLIGHT_MS`.

- [ ] **Step 5: Run focused tests and verify GREEN**

```powershell
npx.cmd vitest run games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/Board.test.js
```

Expected: PASS. Leave the changes uncommitted until Task 4.

---

### Task 3: Freeze only the local board presentation during admitted playback

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:328-687`
- Verify with: `games/for-sale/frontend/devScenarios.js` existing `resolution-motion` scenario

**State ownership:**
- `gameState`: newest authoritative state from `useGameState`; socket flow remains untouched.
- `presentedGameState`: state rendered by the For Sale player strip, offer, slots, hand, controls, and ranking modal.
- `latestGameStateRef`: catches all authoritative updates during playback.
- `presentedResolutionIdRef`: resolution ID already reflected by the presented board.
- `activeResolutionIdRef`: the one cosmetic resolution currently playing.
- Existing `resolutionPlaybackTokenRef` and `resolutionTimerIdsRef`: cancel stale timers.

- [ ] **Step 1: Record the current browser failure before implementation**

Start the existing dev server and open:

```text
http://127.0.0.1:5173/dev/for-sale/resolution-motion?mode=animate&seat=0
```

Immediately run `window.__dev.pause()`, seek to a frame immediately before a buying resolution, record the current `[id^="fs-offer-property-"]` IDs, then step once. Verify the current implementation replaces those IDs with the next authoritative offer before the flyer finishes. This is the integration RED; do not add a new scenario.

- [ ] **Step 2: Add the local presentation state next to `useGameState`**

Import the Task 2 helpers/constants from `resolution-motion.js`. After `useGameState`, add only these local presentation values:

```js
const latestGameStateRef = useRef(gameState);
latestGameStateRef.current = gameState;
const [presentedGameState, setPresentedGameState] = useState(gameState);
const presentedGameStateRef = useRef(gameState);
const presentedResolutionIdRef = useRef(gameState?.resolutionId ?? null);
const activeResolutionIdRef = useRef(null);
const presentationActiveRef = useRef(false);
const [presentationActive, setPresentationActive] = useState(false);
const displayGameState = presentedGameState ?? gameState;
```

Remove `seenResolutionIdRef`, `hasObservedResolutionRef`, `priorOfferAnchorsRef`, and `deferRankingsRef`; the frozen rendered state replaces all four responsibilities.

- [ ] **Step 3: Add one sync path and one release path**

Keep `clearResolutionPlayback` responsible only for incrementing the token, clearing every timeout, and clearing flyer/sale emphasis state.

Add a small callback that updates `presentedGameStateRef`, `presentedResolutionIdRef`, and React state together. Add `releaseResolutionPresentation` that:

1. calls `clearResolutionPlayback()`;
2. clears `activeResolutionIdRef` and both active flags;
3. presents `latestGameStateRef.current` directly and records its `resolutionId`.

Every normal finish, skip, cancellation, missing-anchor exit, and watchdog uses this same release/sync path. Token-gated callbacks must not be able to release a newer presentation.

- [ ] **Step 4: Replace the resolution layout effect with frozen-DOM admission**

In `useLayoutEffect`, use the DOM that still represents `presentedGameStateRef.current`:

1. Return when there is no authoritative `gameState` or no document.
2. Read `nextId = gameState.resolutionId ?? 0`, `previousId = presentedResolutionIdRef.current`, and `activeId = activeResolutionIdRef.current`.
3. If playback is active:
   - keep it frozen when `nextId` is `activeId` or `activeId + 1`; `latestGameStateRef` already retains the newest state;
   - cancel and sync immediately when `nextId < activeId` (restart/reset) or `nextId > activeId + 1` (missed-state gap).
4. If playback is inactive, call `shouldPresentResolution` using the previous/next IDs, whether a presented snapshot exists, `document.hidden`, and `matchMedia('(prefers-reduced-motion: reduce)').matches`.
5. If admission fails, clear stale cosmetic playback and synchronously present the latest state. Equal IDs, initial mount, refresh, gaps, resets, and reduced motion all take this path.
6. For an admitted resolution, collect property/check anchors and player anchors from the currently frozen DOM, then call the existing `buildResolutionSteps`.
7. If no steps exist, sync immediately.
8. Otherwise clear old playback, set the active ID/flags, present `buildResolutionSnapshot(presentedGameStateRef.current, resolution, meId)`, and set sorted `salePlayback` for a sale.
9. Reuse the existing recursive `playStep`. Use `RESOLUTION_FLIGHT_MS` and `RESOLUTION_STEP_GAP_MS`; after the final gap call `releaseResolutionPresentation()`.
10. Schedule one token-gated watchdog at `resolutionWatchdogMs(steps.length)` that calls the same release function.

Do not enqueue the authoritative `activeId + 1` update. Normal release deliberately records the newest state's ID so it is displayed but not replayed.

- [ ] **Step 5: Cancel on hidden tabs and keep reduced-motion admission local**

Add one `visibilitychange` effect. When `document.hidden` becomes true during active playback, call `releaseResolutionPresentation()`. Returning visible does nothing and therefore cannot replay the cancelled resolution.

Keep reduced-motion handling at admission time; do not add a media-query subscription or a new hook.

- [ ] **Step 6: Render the game surface from `displayGameState` and lock only game actions**

Derive `me`, `bidLimits`, current player, turn state, submitted property, totals, headings, phase branches, player/offer/slot props, hand cards, control props, final scores, and winner IDs from `displayGameState` instead of authoritative `gameState`.

While `presentationActive`:

- disable property-card selection, `BuyingControls`, and `SellingControls`;
- have `sendAction` return when `presentationActiveRef.current` is true, just as it already does for `pendingRef`;
- leave chat, navigation, socket listeners, and server validation unchanged.

Drive ranking visibility from the displayed phase:

```js
const isGameOver = displayGameState?.phase === PHASES.GAME_OVER;

useEffect(() => {
    setRankingsOpen(isGameOver);
}, [isGameOver]);
```

This removes special final-sale deferral: the ranking modal cannot open until release because the displayed state is still Selling. Closing the modal while the phase remains Game Over still works because the effect does not rerun.

- [ ] **Step 7: Run focused tests and lint**

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/resolution-motion.test.js
npm.cmd run lint --workspace platform/web
```

Expected: tests PASS and lint exits 0 with no warnings.

- [ ] **Step 8: Verify browser GREEN for buffering and the last local sale actor**

With the animate scenario paused:

1. At desktop width, seek immediately before a buying resolution, record offer IDs, and step once. During the first 100 ms verify the old offer IDs remain, a `.fs-resolution-flyer` exists, and bid/pass/property controls are disabled.
2. While that flight is active, step once more. Verify the same frozen offer remains. After the active sequence finishes, verify the board jumps to the second step's newest authoritative state without replaying another flyer.
3. Reload with `seat=2`, seek to frame 22, and step to frame 23 so the viewer is the last player to submit in that sale. During playback verify Property 2 appears face-up in the viewer's played slot, is absent from the hand, each awarded property enlarges in ascending order, and checks fly lowest-to-highest.
4. After about 2.1 seconds (and no later than the 2.32-second watchdog), verify the latest state appears and controls unlock.
5. Repeat the sale check at 390 px width and verify no horizontal page overflow.

---

### Task 4: Verify the complete change and commit only in-scope files

**Files to commit:**
- `games/for-sale/frontend/Board.jsx`
- `games/for-sale/frontend/Board.test.js`
- `games/for-sale/frontend/ResolutionFlyLayer.jsx`
- `games/for-sale/frontend/resolution-motion.js`
- `games/for-sale/frontend/resolution-motion.test.js`
- `games/for-sale/frontend/for-sale.css`

- [ ] **Step 1: Inspect the final diff and whitespace**

```powershell
git -c safe.directory=D:/OnlineGames diff --check -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/ResolutionFlyLayer.jsx games/for-sale/frontend/resolution-motion.js games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames diff -- games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/ResolutionFlyLayer.jsx games/for-sale/frontend/resolution-motion.js games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/for-sale.css
```

Confirm there are no server/shared changes, no second card in the hand heading, no local action path left enabled during presentation, and no changes to the user's slot visuals beyond deleting dead `.fs-submitted-card` rules.

- [ ] **Step 2: Run required repository verification**

```powershell
npm.cmd test
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: all commands exit 0; frontend lint has zero warnings.

- [ ] **Step 3: Repeat required browser verification**

Run the Task 3 desktop and 390 px checks against the existing `resolution-motion` scenario. Capture evidence for the frozen buying offer, buffered newer state, last-actor sale snapshot, ordered award motion, control unlock, and lack of overflow.

The existing replay does not reach the final game-over sale, so report final-ranking transition browser verification as a scenario gap rather than claiming it was observed. Verify the static final modal separately at `/dev/for-sale/game-over?mode=view&seat=0`; the runtime deferral itself is enforced by deriving `isGameOver` only from the frozen/released `displayGameState`.

- [ ] **Step 4: Commit only the six implementation files**

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/ResolutionFlyLayer.jsx games/for-sale/frontend/resolution-motion.js games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames diff --cached --name-only
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): freeze resolved round presentation"
```

Before committing, confirm the cached name list contains only those six paths. Do not stage the user's other plan documents or image files.

## Plan Self-Review

- Spec coverage: authoritative/latest state separation, consecutive-only admission, refresh/gap/reset/hidden/reduced-motion skips, newest-state buffering, 600/90 timing, watchdog, action lock, final-sale rankings, final actor's hand-to-slot correction, duplicate-card removal, and responsive browser verification are all explicit.
- Minimality: one local state snapshot, existing timer/token machinery, three pure helpers, no dependency, no queue, no server phase, and no new scenario.
- Security/rules: authoritative state and redacted player views remain untouched; only the local rendered snapshot is cloned for the viewer's already-known property.
- Dirty-worktree safety: the plan uses exact-path inspection and one exact-path implementation commit; unrelated staged/untracked work remains untouched.
