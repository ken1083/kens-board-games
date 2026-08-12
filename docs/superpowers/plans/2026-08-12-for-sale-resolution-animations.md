# For Sale Resolution Animations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show non-blocking, redaction-safe property and Check resolution animations in For Sale, including the Selling played-card strip.

**Architecture:** The server adds one public, monotonically identified result record to each state snapshot; it describes a completed property award or sale but never dictates animation timing. The React board immediately renders every authoritative snapshot, then uses the previous offer geometry and the result record to drive a disposable native-Web-Animations overlay. The existing No Thanks `lastAction`/`FlyLayer` pattern is the local precedent; do not generalize it across games.

**Tech Stack:** Node 22, Express game engine, React 19, Vite, vanilla CSS, Vitest 4, native Web Animations API.

## Global Constraints

- Preserve React/Vite/Tailwind, game rules, Socket.IO behaviour, routes, and For Sale's parchment/wood theme.
- The server remains authoritative: state is rendered immediately and animation never delays processing, server resolution, or legal input. A final sale may defer only the local ranking modal until its visual sequence ends.
- Add no dependency, Socket.IO event, prediction, synchronization timer, or server-side animation pause.
- Do not expose an opponent's submitted property during `SELLING`; only the owner sees its face until a public sale result resolves.
- Respect `prefers-reduced-motion` by skipping all flight/scale effects while retaining the authoritative result.
- Use `transform` and `opacity` on a pointer-inert fixed overlay; cancel stale effects on newer results, remount, reconnect, missing anchors, or unmount.
- Preserve unrelated dirty-worktree changes. Use `apply_patch`; run `npm test`, `npm run lint --workspace platform/web`, `npm run build`, and browser checks before handoff.

---

## File Structure

- `games/for-sale/shared/constants.js` — shared names for the two public resolution record kinds.
- `games/for-sale/backend/resolution.js` — small shared mutation helper that increments the record ID and stores the factual result.
- `games/for-sale/backend/engine.js` — initializes resolution state.
- `games/for-sale/backend/buying.js` — records every property award, including the two awards created by the final pass.
- `games/for-sale/backend/selling.js` — records the resolved, publicly revealed property/Check pairs.
- `games/for-sale/backend/{engine,buying,selling,visibility}.test.js` — regression coverage for record initialization, contents, ordering, and visibility.
- `games/for-sale/frontend/resolution-motion.js` — pure conversion from a public resolution record plus anchors to ordered visual steps; safe to test in Node.
- `games/for-sale/frontend/resolution-motion.test.js` — Node tests for award order, sale order, and missing anchors.
- `games/for-sale/frontend/ResolutionFlyLayer.jsx` — one short-lived, native-WAAPI card clone; it has no game-state knowledge.
- `games/for-sale/frontend/Board.jsx` — anchor IDs, Selling play strip, prior-anchor capture, result deduplication, non-blocking sequence control, and overlay integration.
- `games/for-sale/frontend/Board.test.js` — static markup checks for hidden/player-owned played cards and the resolution anchors.
- `games/for-sale/frontend/for-sale.css` — dashed play holders, resolution emphasis, clone sizing, responsive layout, and reduced-motion polish.
- `games/for-sale/frontend/devScenarios.js` — deterministic replay frames for browser animation verification.

## Resolution Record Interface

```js
export const RESOLUTION_KINDS = {
    PROPERTY_AWARDS: 'PROPERTY_AWARDS',
    SALE: 'SALE',
};

// gameState fields, initialized once per game
resolutionId: 0,
lastResolution: null,

// after a pass or final pass
lastResolution: {
    id: 4,
    kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
    awards: [{ playerId: 'p2', property: 3 }],
}

// after every player submits in Selling
lastResolution: {
    id: 5,
    kind: RESOLUTION_KINDS.SALE,
    awards: [{ playerId: 'p2', property: 3, check: 0 }],
}
```

`lastSale` remains its current array shape. `lastResolution.awards` for a sale is a copy of the same ordered public rows. This avoids a breaking change to `lastSale` while giving the UI one record shape and one ID to observe.

### Task 1: Publish factual, public resolution records

**Files:**
- Create: `games/for-sale/backend/resolution.js`
- Modify: `games/for-sale/shared/constants.js`
- Modify: `games/for-sale/backend/engine.js`
- Modify: `games/for-sale/backend/buying.js`
- Modify: `games/for-sale/backend/selling.js`
- Modify: `games/for-sale/backend/engine.test.js`
- Modify: `games/for-sale/backend/buying.test.js`
- Modify: `games/for-sale/backend/selling.test.js`
- Modify: `games/for-sale/backend/visibility.test.js`

**Interfaces:**
- Produces: `recordResolution(gameState, kind, awards)`, which mutates only `resolutionId` and `lastResolution`.
- Produces: every public state contains the current `lastResolution` unchanged by `getPublicState()`.
- Consumes: `RESOLUTION_KINDS` from `games/for-sale/shared/constants.js`.
- Consumed later by: `games/for-sale/frontend/resolution-motion.js` and `Board.jsx`.

- [ ] **Step 1: Write the failing engine and visibility tests**

Add the following assertions before changing engine code. Extend each test fixture's state with `resolutionId: 0` and `lastResolution: null` so test state matches the production shape.

```js
// engine.test.js, in the deterministic initialization test
expect(first).toMatchObject({ resolutionId: 0, lastResolution: null });

// buying.test.js, after one ordinary pass
expect(game.lastResolution).toEqual({
    id: 1,
    kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
    awards: [{ playerId: 'A', property: 1 }],
});

// buying.test.js, after the final pass in the existing last-bidder test
expect(game.lastResolution).toEqual({
    id: 2,
    kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
    awards: [
        { playerId: 'C', property: 10 },
        { playerId: 'A', property: 20 },
    ],
});

// selling.test.js, after the third submission in the existing ranking test
expect(game.lastResolution).toEqual({
    id: 1,
    kind: RESOLUTION_KINDS.SALE,
    awards: game.lastSale,
});

// visibility.test.js
expect(getPublicState(state(), 'B').lastResolution).toEqual({
    id: 7,
    kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
    awards: [{ playerId: 'A', property: 8 }],
});
```

Give the visibility fixture the `lastResolution` used above. Import `RESOLUTION_KINDS` in tests that refer to it.

- [ ] **Step 2: Run the focused tests and verify failure**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js
```

Expected: FAIL because `resolutionId`, `lastResolution`, and `RESOLUTION_KINDS` do not exist yet.

- [ ] **Step 3: Add the shared record helper and state initialization**

Add the shared names and a focused backend helper:

```js
// shared/constants.js
export const RESOLUTION_KINDS = {
    PROPERTY_AWARDS: 'PROPERTY_AWARDS',
    SALE: 'SALE',
};

// backend/resolution.js
export function recordResolution(gameState, kind, awards) {
    const id = (gameState.resolutionId ?? 0) + 1;
    gameState.resolutionId = id;
    gameState.lastResolution = { id, kind, awards: awards.map(award => ({ ...award })) };
    return gameState.lastResolution;
}
```

Initialize `resolutionId: 0` and `lastResolution: null` beside `lastSale` in `ForSaleEngine.initializeGame()`.

- [ ] **Step 4: Record property awards in the exact order they occur**

In `handlePass()`, retain the current low property award in a local array. Before returning from an ordinary pass, call:

```js
recordResolution(gameState, RESOLUTION_KINDS.PROPERTY_AWARDS, [
    { playerId: player.id, property },
]);
```

For the final pass, append the winner's highest property to that same array after it is awarded, then record both entries once:

```js
recordResolution(gameState, RESOLUTION_KINDS.PROPERTY_AWARDS, awards);
```

Import the helper and `RESOLUTION_KINDS`. Do not emit an event, alter bidding, or wait for any client.

- [ ] **Step 5: Record a completed sale without changing `lastSale`**

At the end of `resolveSale()`, directly after assigning `gameState.lastSale` and before clearing `playedProperty`, add:

```js
recordResolution(gameState, RESOLUTION_KINDS.SALE, gameState.lastSale);
```

The helper's copy means the record remains stable even if a later refactor changes `lastSale`.

- [ ] **Step 6: Run the focused tests and verify they pass**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js
```

Expected: PASS. Confirm ordinary pass is ID 1, the final pass is ID 2 and contains low-property then high-property awards, and `getPublicState()` retains the factual record for another player.

- [ ] **Step 7: Commit the backend result contract**

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/shared/constants.js games/for-sale/backend/resolution.js games/for-sale/backend/engine.js games/for-sale/backend/buying.js games/for-sale/backend/selling.js games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): publish resolution records"
```

### Task 2: Add the testable native-motion layer

**Files:**
- Create: `games/for-sale/frontend/resolution-motion.js`
- Create: `games/for-sale/frontend/resolution-motion.test.js`
- Create: `games/for-sale/frontend/ResolutionFlyLayer.jsx`

**Interfaces:**
- Produces: `buildResolutionSteps(resolution, anchors)` returning a display-only ordered list of `{ id, kind, value, playerId, from, to }`.
- Consumes: the public `lastResolution` contract from Task 1 and point anchors supplied by `Board.jsx`.
- Produces: `ResolutionFlyLayer({ flyer, renderFlyer, onDone })`, which plays at most one clone and never accesses game state.
- Consumed later by: `Board.jsx`.

- [ ] **Step 1: Write pure failing tests for result-to-motion conversion**

Create `resolution-motion.test.js` with explicit point fixtures:

```js
import { expect, it } from 'vitest';
import { RESOLUTION_KINDS } from '../shared/constants.js';
import { buildResolutionSteps } from './resolution-motion.js';

const anchors = {
    propertyByValue: new Map([[3, { x: 20, y: 30 }], [30, { x: 40, y: 30 }]]),
    checkByIndex: [{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 50, y: 10 }],
    playerById: new Map([['mira', { x: 90, y: 80 }], ['jon', { x: 120, y: 80 }]]),
};

it('keeps a property-award record order, including a final bidder award', () => {
    expect(buildResolutionSteps({
        id: 4,
        kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
        awards: [{ playerId: 'mira', property: 3 }, { playerId: 'jon', property: 30 }],
    }, anchors)).toEqual([
        { id: '4-0', kind: 'property', value: 3, playerId: 'mira', from: { x: 20, y: 30 }, to: { x: 90, y: 80 } },
        { id: '4-1', kind: 'property', value: 30, playerId: 'jon', from: { x: 40, y: 30 }, to: { x: 120, y: 80 } },
    ]);
});

it('sorts a sale from the lowest property to the highest and pairs checks by sorted Check position', () => {
    const steps = buildResolutionSteps({
        id: 5,
        kind: RESOLUTION_KINDS.SALE,
        awards: [
            { playerId: 'jon', property: 30, check: 15 },
            { playerId: 'mira', property: 3, check: 0 },
        ],
    }, anchors);
    expect(steps.map(({ value, playerId, from }) => ({ value, playerId, from }))).toEqual([
        { value: 0, playerId: 'mira', from: { x: 10, y: 10 } },
        { value: 15, playerId: 'jon', from: { x: 30, y: 10 } },
    ]);
});

it('skips a visual step when either endpoint is unavailable', () => {
    expect(buildResolutionSteps({
        id: 6,
        kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
        awards: [{ playerId: 'missing', property: 3 }],
    }, anchors)).toEqual([]);
});
```

- [ ] **Step 2: Run the pure test and verify failure**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/resolution-motion.test.js
```

Expected: FAIL because `resolution-motion.js` does not exist.

- [ ] **Step 3: Implement the minimum pure step builder**

Create `resolution-motion.js`:

```js
import { RESOLUTION_KINDS } from '../shared/constants.js';

export function buildResolutionSteps(resolution, anchors) {
    if (!resolution?.awards?.length) return [];
    const awards = resolution.kind === RESOLUTION_KINDS.SALE
        ? [...resolution.awards].sort((a, b) => a.property - b.property)
        : resolution.awards;
    return awards.flatMap((award, index) => {
        const from = resolution.kind === RESOLUTION_KINDS.SALE
            ? anchors.checkByIndex[index]
            : anchors.propertyByValue.get(award.property);
        const to = anchors.playerById.get(award.playerId);
        if (!from || !to) return [];
        return [{
            id: `${resolution.id}-${index}`,
            kind: resolution.kind === RESOLUTION_KINDS.SALE ? 'check' : 'property',
            value: resolution.kind === RESOLUTION_KINDS.SALE ? award.check : award.property,
            playerId: award.playerId,
            from,
            to,
        }];
    });
}
```

- [ ] **Step 4: Add the one-flyer WAAPI component**

Adapt the cancellation and `finished`-promise handling from `games/no-thanks/frontend/FlyLayer.jsx`; do not import it because its card assets are game-specific. `ResolutionFlyLayer` renders only `flyer` or `null` in a `position: fixed; inset: 0; pointer-events: none; z-index: 80` container. Its inner element starts at `flyer.from`, travels through a small upward midpoint, ends at `flyer.to`, and fades out using `element.animate()` with `transform` and `opacity` over 450 ms.

Use this cleanup contract:

```js
let cancelled = false;
animation.finished.then(() => {
    if (!cancelled) onDone(flyer.id);
}).catch(() => {});
return () => {
    cancelled = true;
    try { animation.cancel(); } catch {}
};
```

If the element, `Element.prototype.animate`, or a required point is unavailable, call `onDone(flyer.id)` without throwing. Render the supplied `renderFlyer(flyer)` inside the clone so `Board.jsx` continues to own the For Sale card faces.

- [ ] **Step 5: Run the pure test and syntax checks**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/resolution-motion.test.js
node --check games/for-sale/frontend/resolution-motion.js
```

Expected: the Vitest test passes and the JavaScript syntax check exits 0. JSX compilation is covered by the Vite production build in Task 4.

- [ ] **Step 6: Commit the isolated motion primitive**

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/resolution-motion.js games/for-sale/frontend/resolution-motion.test.js games/for-sale/frontend/ResolutionFlyLayer.jsx
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): add resolution motion layer"
```

### Task 3: Render the Selling played-card strip without leaking information

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx`
- Modify: `games/for-sale/frontend/Board.test.js`
- Modify: `games/for-sale/frontend/for-sale.css`

**Interfaces:**
- Produces: exported `SellingPlayStrip({ players, meId, resolutionAwards, activePlayerId })`, rendered in `SELLING` and during a locally active final-sale playback between `OfferArea` and `.fs-dock`.
- Consumes: local `playedProperty`, opponent `hasPlayedProperty`, and optional resolved public sale awards.
- Produces: stable `id="fs-player-${player.id}"`, `id="fs-offer-property-${value}"`, and `id="fs-offer-check-${index}"` motion anchors.
- Consumed later by: Task 4's board controller.

- [ ] **Step 1: Write failing static-board tests for the strip and anchors**

Add a Selling harness with Ken as `p1`, a local `playedProperty: 18`, Mira with `hasPlayedProperty: true`, and Jon with `hasPlayedProperty: false`. Assert the generated markup contains:

```js
expect(html).toContain('aria-label="Properties played"');
expect(html).toContain('aria-label="Ken played Property 18"');
expect(html).toContain('aria-label="Mira submitted a hidden property"');
expect(html).toContain('aria-label="Jon has not submitted a property"');
expect(html).toContain('id="fs-player-p1"');
expect(html).toContain('id="fs-offer-check-0"');
expect(html).toContain('id="fs-offer-check-1"');
expect(html).toContain('id="fs-offer-check-2"');
expect(html).not.toContain('Property 24');
```

Also assert the play-strip markup occurs after `aria-label="Checks in play"` and before `aria-label="Your properties and actions"`.

- [ ] **Step 2: Run the board test and verify failure**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: FAIL because no played-card strip or anchor IDs exist.

- [ ] **Step 3: Implement `SellingPlayStrip` and stable anchors**

Keep `PropertyCard` and `CheckCard` as the sole card renderers. Add optional `id` forwarding to both renderers. In `PlayerStrip`, set the player ring's `id` to `fs-player-${player.id}`. In `OfferArea`, assign `fs-offer-property-${value}` to every Buying property and `fs-offer-check-${index}` to every Selling Check.

Add this component near `OfferArea`:

```jsx
export function SellingPlayStrip({ players, meId, resolutionAwards = null, activePlayerId = null }) {
    const resolved = new Map((resolutionAwards ?? []).map(award => [award.playerId, award.property]));
    return (
        <section className="fs-played" aria-label="Properties played">
            <div className="fs-played-heading">Properties played</div>
            <div className="fs-played-holders">
                {players.map(player => {
                    const property = resolved.get(player.id) ?? (player.id === meId ? player.playedProperty : null);
                    const submitted = property !== null || (player.id !== meId && player.hasPlayedProperty);
                    const active = player.id === activePlayerId;
                    return (
                        <article className={`fs-played-holder${active ? ' is-resolving' : ''}`} key={player.id}>
                            <span>{player.name}</span>
                            {property !== null
                                ? <PropertyCard value={property} />
                                : submitted
                                    ? <PropertyCard hidden />
                                    : <span className="fs-played-empty">Waiting</span>}
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
```

Set the holder's accessible name with the exact local/hidden/waiting labels from Step 1. In this task, render it when `gameState.phase === PHASES.SELLING`, directly after `OfferArea` and before `.fs-dock`, passing `null` resolution data. Task 4 extends that same condition for an active final-sale playback.

- [ ] **Step 4: Add the compact responsive styles**

Add `.fs-played` as a bordered parchment section using the existing `--fs-line`, `--fs-panel`, and `--fs-accent` tokens. Use `grid-template-columns: repeat(auto-fit, minmax(72px, 1fr))` for `.fs-played-holders`; each `.fs-played-holder` has a dashed `var(--fs-line)` border, an uppercase player label, and a compact card width. The `.fs-played-empty` text remains visible inside an empty dashed holder.

Add `.fs-played-holder.is-resolving .fs-property { transform: scale(1.12); }` with a short transition and enough padding that the scaled card is not clipped. At `max-width: 767px`, retain three holders without horizontal overflow by reducing the compact card width instead of hiding holders. Add clone-child sizing:

```css
.fs-resolution-flyer > .fs-property,
.fs-resolution-flyer > .fs-check { width: 100%; }
```

In the existing reduced-motion block, set the resolving-card transform to `none`.

- [ ] **Step 5: Run the board test and frontend lint**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
npm.cmd run lint --workspace platform/web
```

Expected: all board assertions pass, including no opponent value in a partial Selling state; lint exits with zero warnings.

- [ ] **Step 6: Commit the static Selling surface**

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): show played property holders"
```

### Task 4: Connect result records to interruptible animations and dev replay

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx`
- Modify: `games/for-sale/frontend/Board.test.js`
- Modify: `games/for-sale/frontend/devScenarios.js`

**Interfaces:**
- Consumes: `buildResolutionSteps()`, `ResolutionFlyLayer`, anchor IDs, and `gameState.lastResolution`.
- Produces: a local one-flyer sequence that never changes the authoritative state or action disabled state.
- Produces: a `resolution-motion` dev replay with a normal property award, a final-pass double award, and a completed sale.

- [ ] **Step 1: Extend the board fixture with the public result shape**

Add `resolutionId: 0` and `lastResolution: null` to the shared Board test harness. Import `SellingPlayStrip` and `RESOLUTION_KINDS`, then add a static resolved-sale assertion proving public resolved cards can be shown in the strip:

```js
harness.gameState = {
    ...harness.gameState,
    phase: PHASES.SELLING,
    checksInPlay: [2, 8, 15],
    lastResolution: {
        id: 9,
        kind: RESOLUTION_KINDS.SALE,
        awards: [
            { playerId: 'p2', property: 3, check: 2 },
            { playerId: 'p1', property: 18, check: 8 },
            { playerId: 'p3', property: 30, check: 15 },
        ],
    },
};
```

Render `SellingPlayStrip` directly with `resolutionAwards: harness.gameState.lastResolution.awards` and assert all three public `Property 3`, `Property 18`, and `Property 30` cards are present. Do not attempt to test WAAPI under the Node test environment.

- [ ] **Step 2: Run the focused frontend tests and verify the missing integration**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/resolution-motion.test.js
```

Expected: FAIL until `Board.jsx` imports and uses the new result/motion interfaces.

- [ ] **Step 3: Add non-blocking Board sequence control**

Import `useCallback`, `useEffect`, `useLayoutEffect`, and `useRef` from React as needed, plus `RESOLUTION_KINDS`, `buildResolutionSteps`, and `ResolutionFlyLayer`.

Maintain only local visual state:

```js
const [flyer, setFlyer] = useState(null);
const [salePlayback, setSalePlayback] = useState(null);
const [activeSalePlayerId, setActiveSalePlayerId] = useState(null);
const seenResolutionIdRef = useRef(undefined);
const priorOfferAnchorsRef = useRef({ propertyByValue: new Map(), checkByIndex: [] });
const playbackTimersRef = useRef([]);
const playbackTokenRef = useRef(0);
const deferGameOverRankingsRef = useRef(false);
```

After each layout, store centres of the currently rendered offer cards in `priorOfferAnchorsRef`; use `getBoundingClientRect()` and store `{ x: left + width / 2, y: top + height / 2 }`. On a later state update, first read those prior offer points and newly rendered player-ring centres, then replace the stored offer points for the next update.

On the first observed state, record `lastResolution?.id` and do nothing; this prevents replay after mount or reconnect. For a newer ID:

1. Increment `playbackTokenRef`, clear all recorded timeouts, clear `flyer`, `salePlayback`, and `activeSalePlayerId`.
2. If `matchMedia('(prefers-reduced-motion: reduce)').matches`, `document.hidden`, or no visual step can be built, stop there; the canonical state remains on screen.
3. Create steps with `buildResolutionSteps(lastResolution, { ...priorOfferAnchorsRef.current, playerById })`.
4. For `PROPERTY_AWARDS`, show one property flyer at a time with a 90 ms gap. This includes two sequential cards after a final pass.
5. For `SALE`, set `salePlayback` to the public `lastResolution.awards`; sort it by property in the same order returned by `buildResolutionSteps`. If this received state is `GAME_OVER`, set `deferGameOverRankingsRef.current = true` and close any ranking modal before starting the sequence. For each step, set `activeSalePlayerId`, set the Check flyer, wait for its 450 ms duration plus 90 ms gap, then advance. Clear the three local visual states after the last step; if the received state was `GAME_OVER`, clear `deferGameOverRankingsRef.current` and open rankings then.

Every timeout callback must first compare its captured token with `playbackTokenRef.current`; stale callbacks return without setting state. Add an unmount cleanup effect that increments the token and clears the timer list. `onDone` clears only the flyer whose ID matches the active flyer. Update the existing game-over ranking effect to honor `deferGameOverRankingsRef.current`; when motion is reduced, the tab is hidden, an anchor is absent, or no step exists, do not set the ref and let rankings open immediately. Do not alter `pending`, `pendingRef`, `sendAction`, or any button's disabled condition.

Create stable callbacks before rendering:

```jsx
const handleFlyerDone = useCallback(id => {
    setFlyer(current => current?.id === id ? null : current);
}, []);
const renderResolutionFlyer = useCallback(({ kind, value }) => (
    kind === 'property' ? <PropertyCard value={value} /> : <CheckCard value={value} />
), []);
```

Render:

```jsx
<ResolutionFlyLayer
    flyer={flyer}
    onDone={handleFlyerDone}
    renderFlyer={renderResolutionFlyer}
/>
```

Render `SellingPlayStrip` when `gameState.phase === PHASES.SELLING || salePlayback !== null`, and pass it `salePlayback` and `activeSalePlayerId`. This makes a just-resolved property enlarge while its matching Check moves, even though the engine has already cleared `playedProperty`, revealed the next Check group, or finished the game.

- [ ] **Step 4: Add the deterministic animation replay scenario**

Add a `resolution-motion` scenario to `games/for-sale/frontend/devScenarios.js`:

```js
{
    id: 'resolution-motion',
    label: 'Resolution motion',
    description: 'A replay containing an ordinary property award, a final-pass double award, and one resolved sale.',
    seats,
    seed: {
        rngSeed: 7,
        replay: {
            settings: {},
            actions: [
                { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                { seat: 0, type: ACTIONS.PLAY_PROPERTY, payload: { property: 5 } },
                { seat: 1, type: ACTIONS.PLAY_PROPERTY, payload: { property: 1 } },
                { seat: 2, type: ACTIONS.PLAY_PROPERTY, payload: { property: 2 } },
            ],
        },
    },
}
```

Import `ACTIONS` in `devScenarios.js`. Seed 7 produces the legal ownership required by those three Selling actions: seat 0 owns House 5, seat 1 owns House 1, and seat 2 owns House 2.
Also add `resolutionId: 0` and `lastResolution: null` to the shared static-scenario base state so every For Sale dev snapshot has the production record shape.

- [ ] **Step 5: Run the frontend tests, scenario drift test, lint, and build**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js games/for-sale/frontend/resolution-motion.test.js platform/web/src/lib/dev/devScenarios.drift.test.mjs
npm.cmd run lint --workspace platform/web
npm.cmd test
npm.cmd run build
```

Expected: every command exits 0. The anti-drift test accepts the new replay as legal and its final frame includes a sale result.

- [ ] **Step 6: Browser verification at desktop, mobile, and reduced motion**

Start the existing dev server, then use the dev stepper:

```powershell
npm.cmd run dev
```

Open `http://127.0.0.1:5173/dev/for-sale/resolution-motion?mode=view&seat=0`.

1. At desktop width, call `window.__dev.seek(0)` then `window.__dev.step()`; confirm the lowest property flies from the offer area to the passing player's ring while all controls continue to reflect the received state.
2. Call `window.__dev.seek(1)` then `window.__dev.step()`; confirm the final pass produces two staggered property flights to the passer and final bidder.
3. Call `window.__dev.seek(22)` then `window.__dev.step()`; confirm the three played holders briefly reveal in property order, each active property enlarges, and Checks fly to the matching players from low property to high property.
4. Resize to 390 px wide; confirm every holder remains visible, there is no horizontal page overflow, and the game hand/action dock remains reachable.
5. Enable reduced motion in the browser or emulate `prefers-reduced-motion: reduce`; repeat the steps and confirm state changes immediately with no card flight or scaling.
6. While a flight runs, call `window.__dev.step()` again; confirm the old clone disappears, only the newest state remains, and no control becomes stuck disabled.

- [ ] **Step 7: Commit the Board integration and scenarios**

```powershell
git -c safe.directory=D:/OnlineGames add games/for-sale/frontend/Board.jsx games/for-sale/frontend/Board.test.js games/for-sale/frontend/for-sale.css games/for-sale/frontend/devScenarios.js
git -c safe.directory=D:/OnlineGames commit -m "feat(for-sale): animate resolution awards"
```

## Plan Self-Review

### Spec coverage

- Public, exact property award and sale results with a monotonic ID: Task 1.
- Selling strip between offer and hand/action, with owner-only faces and opponents' backs: Task 3.
- Property award flights to the recipient and sale Checks in ascending property order while the resolved property enlarges: Tasks 2 and 4.
- No lockstep dependency, cancellation, reconnect/mount skip, missing-anchor safety, and reduced motion: Tasks 2 and 4.
- Focused tests, deterministic dev replay, browser desktop/mobile/reduced-motion checks, lint, full tests, and build: Tasks 1–4.

### Placeholder scan

No unresolved placeholder markers, unspecified failure behavior, or unbound interface names remain. The sole new record field is `lastResolution`; its exact field names and values are defined before every consumer task.

### Type consistency

`RESOLUTION_KINDS`, `resolutionId`, `lastResolution`, `awards`, `buildResolutionSteps`, `ResolutionFlyLayer`, `flyer`, `salePlayback`, and `activeSalePlayerId` use the same names across every task. `lastSale` stays an array, avoiding a structural migration.
