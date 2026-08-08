# For Sale Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a complete, tested, server-authoritative For Sale engine implementing classic IELLO 2020 rules.

**Architecture:** Keep `engine.js` as a thin platform adapter and split setup, buying, selling, scoring, and redaction along actual rule boundaries. State is mutated only after complete validation; outbound state is copied and redacted through `getStateForPlayer()`.

**Tech Stack:** Node.js 22 ESM, Vitest 4, existing npm workspace, no new dependencies.

## Global Constraints

- Backend first: do not register For Sale and do not modify frontend source.
- Implement only classic IELLO 2020 mode; document but do not implement the optional variant.
- Store money in $1,000 Bill units: `6` means $6,000.
- The server remains authoritative and every outbound state view must redact decks and opponent-private data.
- Use action constants from `games/for-sale/shared/constants.js`; do not add socket events.
- Rejected actions must not mutate game state.
- Use injected RNG for deterministic tests and `Math.random` in production.
- Preserve UTF-8, use `apply_patch`, and do not touch unrelated dirty-worktree files.
- Every behavior change follows red-green-refactor; run the focused test and observe the expected failure before production edits.
- No new dependency, variant abstraction, generic handler, factory, or separate refund action.

---

## File Map

- Modify `games/for-sale/shared/constants.js`: IELLO phases, actions, setup values, and errors.
- Create `games/for-sale/shared/rules.js`: classic rules and local PDF metadata.
- Modify `games/for-sale/README.md`: classic rules plus clearly unimplemented optional variant.
- Modify `games/for-sale/backend/engine.js`: platform-facing orchestration only.
- Create `games/for-sale/backend/setup.js`: players, decks, removal, and shuffle.
- Create `games/for-sale/backend/buying.js`: sequential auction rules.
- Create `games/for-sale/backend/selling.js`: simultaneous submissions and Check awards.
- Create `games/for-sale/backend/scoring.js`: totals, ordering, and winners.
- Create `games/for-sale/backend/visibility.js`: per-viewer redaction.
- Create matching `*.test.js` files beside each backend module.
- Delete superseded `backend/gameSetup.js`, `backend/gameFlow.js`, `backend/handler.js`, and `shared/validators.js` after replacements pass.

### Task 1: IELLO Setup and Decks

**Files:**
- Modify: `games/for-sale/shared/constants.js`
- Create: `games/for-sale/backend/setup.js`
- Test: `games/for-sale/backend/setup.test.js`

**Interfaces:**
- Produces: `makePlayer(player, seatIndex, playerCount)`, `buildDecks(playerCount, rng)`, and `shuffle(cards, rng)`.
- Produces constants: `PLAYER_LIMITS`, `INITIAL_BILLS`, `REMOVED_CARD_COUNTS`, `PHASES`, `ACTIONS`, and `ERRORS`.

- [ ] **Step 1: Write setup tests that catch wrong IELLO counts, decks, removal, or nondeterministic shuffle**

```js
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import { buildDecks, makePlayer, shuffle } from './setup.js';

const seat = { playerId: 'p0', name: 'Player 1' };

describe('For Sale setup', () => {
    it.each([[3, 28], [4, 21], [5, 16], [6, 14]])(
        'gives %i players the IELLO starting Bills',
        (playerCount, bills) => {
            expect(makePlayer(seat, 0, playerCount)).toMatchObject({
                id: 'p0', name: 'Player 1', seatIndex: 0,
                bills, bid: 0, properties: [], playedProperty: null, checks: [],
            });
        }
    );

    it.each([[3, 30], [4, 28], [5, 30], [6, 30]])(
        'builds the correct classic decks for %i players',
        (playerCount, expectedLength) => {
            const { propertyDeck, checkDeck } = buildDecks(playerCount, createRng(7));
            expect(propertyDeck).toHaveLength(expectedLength);
            expect(checkDeck).toHaveLength(expectedLength);
            expect(new Set(propertyDeck).size).toBe(expectedLength);
        }
    );

    it('builds the complete House 1-30 and Check 0,0,2,2,...15,15 decks before removal', () => {
        const { propertyDeck, checkDeck } = buildDecks(3, createRng(11));
        expect([...propertyDeck].sort((a, b) => a - b)).toEqual(
            Array.from({ length: 30 }, (_, index) => index + 1)
        );
        expect([...checkDeck].sort((a, b) => a - b)).toEqual([
            0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8,
            9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15,
        ]);
    });

    it('shuffles deterministically without mutating the input', () => {
        const input = [1, 2, 3, 4, 5];
        const first = shuffle(input, createRng(42));
        const second = shuffle(input, createRng(42));
        expect(first).toEqual(second);
        expect(input).toEqual([1, 2, 3, 4, 5]);
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/setup.test.js`

Expected: FAIL because `backend/setup.js` does not exist.

- [ ] **Step 3: Replace constants and implement the minimum setup module**

```js
// shared/constants.js
import { PLAYER_COLORS } from '../../../shared/constants.js';

export { PLAYER_COLORS };

export const PLAYER_LIMITS = { MIN: 3, MAX: 6 };
export const INITIAL_BILLS = { 3: 28, 4: 21, 5: 16, 6: 14 };
export const REMOVED_CARD_COUNTS = { 3: 0, 4: 2, 5: 0, 6: 0 };
export const PHASES = { BUYING: 'BUYING', SELLING: 'SELLING', GAME_OVER: 'GAME_OVER' };
export const ACTIONS = { BID: 'BID', PASS: 'PASS', PLAY_PROPERTY: 'PLAY_PROPERTY' };
export const ERRORS = {
    INVALID_PLAYER_COUNT: 'For Sale requires 3-6 players',
    INVALID_PLAYERS: 'Players must have a playerId and name',
    INVALID_ACTION: 'Unknown action',
    WRONG_PHASE: 'That action is not allowed in the current phase',
    NOT_YOUR_TURN: 'It is not your turn',
    INVALID_BID: 'Bid must be a positive whole number of Bills',
    BID_NOT_HIGHER: 'Bid must be higher than the current bid',
    NOT_ENOUGH_BILLS: 'You do not have enough Bills for that bid',
    ALREADY_PLAYED: 'You already submitted a House this round',
    PROPERTY_NOT_OWNED: 'You do not own that House',
    GAME_OVER: 'The game is over',
};
```

```js
// backend/setup.js
import {
    INITIAL_BILLS, PLAYER_COLORS, REMOVED_CARD_COUNTS,
} from '../shared/constants.js';

export function shuffle(cards, rng = Math.random) {
    const result = [...cards];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

export function makePlayer({ playerId, name }, seatIndex, playerCount) {
    return {
        id: playerId,
        name,
        seatIndex,
        color: PLAYER_COLORS[seatIndex % PLAYER_COLORS.length],
        bills: INITIAL_BILLS[playerCount],
        bid: 0,
        properties: [],
        playedProperty: null,
        checks: [],
    };
}

export function buildDecks(playerCount, rng = Math.random) {
    const propertyDeck = shuffle(
        Array.from({ length: 30 }, (_, index) => index + 1),
        rng
    );
    const checkDeck = shuffle([
        0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8,
        9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15,
    ], rng);
    const removeCount = REMOVED_CARD_COUNTS[playerCount];
    propertyDeck.splice(0, removeCount);
    checkDeck.splice(0, removeCount);
    return { propertyDeck, checkDeck };
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run games/for-sale/backend/setup.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the setup slice**

```bash
git add games/for-sale/shared/constants.js games/for-sale/backend/setup.js games/for-sale/backend/setup.test.js
git commit -m "feat(for-sale): add IELLO setup and decks"
```

### Task 2: Final Scoring

**Files:**
- Create: `games/for-sale/backend/scoring.js`
- Test: `games/for-sale/backend/scoring.test.js`

**Interfaces:**
- Consumes: player fields `checks`, `bills`, `seatIndex`, `id`, and `name`.
- Produces: `buildFinalScores(players)`, `getWinnerIds(finalScores)`, and `finishGame(gameState)`.

- [ ] **Step 1: Write scoring tests that catch omitted Bills, wrong ordering, or wrong tie-breaks**

```js
import { describe, expect, it } from 'vitest';
import { buildFinalScores, finishGame, getWinnerIds } from './scoring.js';

const player = (id, seatIndex, bills, checks) => ({
    id, name: id, seatIndex, bills, checks,
});

describe('For Sale scoring', () => {
    it('adds Checks and remaining Bills and sorts richest first', () => {
        const scores = buildFinalScores([
            player('A', 0, 3, [0, 13]),
            player('B', 1, 8, [4, 6]),
            player('C', 2, 1, [15, 2]),
        ]);
        expect(scores.map(row => [row.playerId, row.checkTotal, row.bills, row.total])).toEqual([
            ['B', 10, 8, 18],
            ['C', 17, 1, 18],
            ['A', 13, 3, 16],
        ]);
    });

    it('breaks an equal total by remaining Bills', () => {
        const scores = buildFinalScores([
            player('A', 0, 3, [15]),
            player('B', 1, 8, [10]),
        ]);
        expect(getWinnerIds(scores)).toEqual(['B']);
    });

    it('shares victory when total and remaining Bills are tied', () => {
        const state = {
            phase: 'SELLING',
            players: [player('A', 0, 3, [15]), player('B', 1, 3, [15])],
            log: [],
        };
        finishGame(state);
        expect(state.phase).toBe('GAME_OVER');
        expect(state.winnerIds).toEqual(['A', 'B']);
        expect(state.finalScores).toHaveLength(2);
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/scoring.test.js`

Expected: FAIL because `backend/scoring.js` does not exist.

- [ ] **Step 3: Implement literal scoring and tie-break rules**

```js
import { PHASES } from '../shared/constants.js';

export function buildFinalScores(players) {
    return players.map(player => {
        const checks = [...player.checks].sort((a, b) => a - b);
        const checkTotal = checks.reduce((sum, value) => sum + value, 0);
        return {
            playerId: player.id,
            name: player.name,
            seatIndex: player.seatIndex,
            checks,
            checkTotal,
            bills: player.bills,
            total: checkTotal + player.bills,
        };
    }).sort((a, b) => b.total - a.total || b.bills - a.bills || a.seatIndex - b.seatIndex);
}

export function getWinnerIds(finalScores) {
    if (!finalScores.length) return [];
    const best = finalScores[0];
    return finalScores
        .filter(row => row.total === best.total && row.bills === best.bills)
        .map(row => row.playerId);
}

export function finishGame(gameState) {
    gameState.phase = PHASES.GAME_OVER;
    gameState.finalScores = buildFinalScores(gameState.players);
    gameState.winnerIds = getWinnerIds(gameState.finalScores);
    gameState.log.push(`Game over. Winner(s): ${gameState.winnerIds.join(', ')}.`);
    return gameState;
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run games/for-sale/backend/scoring.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the scoring slice**

```bash
git add games/for-sale/backend/scoring.js games/for-sale/backend/scoring.test.js
git commit -m "feat(for-sale): add final scoring"
```

### Task 3: Simultaneous Selling

**Files:**
- Create: `games/for-sale/backend/selling.js`
- Test: `games/for-sale/backend/selling.test.js`

**Interfaces:**
- Consumes: `finishGame(gameState)` from `scoring.js` and `PHASES`/`ERRORS`.
- Produces: `startSelling(gameState)`, `revealChecks(gameState)`, and `handlePlayProperty(gameState, player, property)`.

- [ ] **Step 1: Write selling tests for secret submission, rank pairing, rejection, and completion**

```js
import { describe, expect, it } from 'vitest';
import { handlePlayProperty, startSelling } from './selling.js';

function state() {
    return {
        phase: 'BUYING',
        players: [
            { id: 'A', name: 'A', seatIndex: 0, bills: 3, bid: 0, properties: [8, 28], playedProperty: null, checks: [] },
            { id: 'B', name: 'B', seatIndex: 1, bills: 4, bid: 0, properties: [10, 20], playedProperty: null, checks: [] },
            { id: 'C', name: 'C', seatIndex: 2, bills: 5, bid: 0, properties: [1, 15], playedProperty: null, checks: [] },
        ],
        checkDeck: [13, 0, 12],
        checksInPlay: [],
        propertiesInPlay: [],
        currentPlayerIndex: 0,
        passedSeatIndexes: [],
        highestBid: 0,
        lastSale: null,
        finalScores: null,
        winnerIds: [],
        log: [],
    };
}

describe('For Sale selling', () => {
    it('starts selling by revealing one sorted Check per player', () => {
        const game = state();
        startSelling(game);
        expect(game.phase).toBe('SELLING');
        expect(game.checksInPlay).toEqual([0, 12, 13]);
        expect(game.checkDeck).toEqual([]);
    });

    it('keeps submissions pending until every player has played, then pairs ranks', () => {
        const game = state();
        startSelling(game);
        expect(handlePlayProperty(game, game.players[0], 28)).toEqual({ success: true });
        expect(game.players[0].playedProperty).toBe(28);
        expect(game.lastSale).toBeNull();
        handlePlayProperty(game, game.players[1], 20);
        handlePlayProperty(game, game.players[2], 1);
        expect(game.lastSale).toEqual([
            { playerId: 'C', property: 1, check: 0 },
            { playerId: 'B', property: 20, check: 12 },
            { playerId: 'A', property: 28, check: 13 },
        ]);
        expect(game.players.map(player => player.checks)).toEqual([[13], [12], [0]]);
        expect(game.players.every(player => player.playedProperty === null)).toBe(true);
    });

    it('rejects duplicate and unowned submissions without mutation', () => {
        const game = state();
        game.checkDeck.push(2, 3, 4);
        startSelling(game);
        handlePlayProperty(game, game.players[0], 28);
        const afterFirst = structuredClone(game);
        expect(handlePlayProperty(game, game.players[0], 8)).toHaveProperty('error');
        expect(game).toEqual(afterFirst);
        expect(handlePlayProperty(game, game.players[1], 99)).toHaveProperty('error');
        expect(game).toEqual(afterFirst);
    });

    it('finishes and scores after the final Check group', () => {
        const game = state();
        startSelling(game);
        handlePlayProperty(game, game.players[0], 28);
        handlePlayProperty(game, game.players[1], 20);
        handlePlayProperty(game, game.players[2], 1);
        expect(game.phase).toBe('GAME_OVER');
        expect(game.finalScores).toHaveLength(3);
        expect(game.winnerIds).toEqual(['B']);
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/selling.test.js`

Expected: FAIL because `backend/selling.js` does not exist.

- [ ] **Step 3: Implement submission and automatic resolution**

```js
import { ERRORS, PHASES } from '../shared/constants.js';
import { finishGame } from './scoring.js';

export function revealChecks(gameState) {
    gameState.checksInPlay = gameState.checkDeck
        .splice(0, gameState.players.length)
        .sort((a, b) => a - b);
    gameState.log.push(`Revealed Checks: ${gameState.checksInPlay.join(', ')}.`);
    return gameState;
}

export function startSelling(gameState) {
    gameState.phase = PHASES.SELLING;
    gameState.propertiesInPlay = [];
    gameState.currentPlayerIndex = null;
    gameState.highestBid = 0;
    gameState.passedSeatIndexes = [];
    gameState.players.forEach(player => {
        player.bid = 0;
        player.playedProperty = null;
    });
    gameState.log.push('Buying ended. Selling started.');
    return revealChecks(gameState);
}

export function handlePlayProperty(gameState, player, property) {
    if (gameState.phase !== PHASES.SELLING) return { error: ERRORS.WRONG_PHASE };
    if (player.playedProperty !== null) return { error: ERRORS.ALREADY_PLAYED };
    if (!Number.isSafeInteger(property)) return { error: ERRORS.PROPERTY_NOT_OWNED };
    const propertyIndex = player.properties.indexOf(property);
    if (propertyIndex < 0) return { error: ERRORS.PROPERTY_NOT_OWNED };

    player.properties.splice(propertyIndex, 1);
    player.playedProperty = property;
    if (gameState.players.every(candidate => candidate.playedProperty !== null)) {
        resolveSale(gameState);
    }
    return { success: true };
}

function resolveSale(gameState) {
    const orderedPlayers = [...gameState.players]
        .sort((a, b) => a.playedProperty - b.playedProperty);
    gameState.lastSale = orderedPlayers.map((player, index) => {
        const check = gameState.checksInPlay[index];
        player.checks.push(check);
        return { playerId: player.id, property: player.playedProperty, check };
    });
    gameState.log.push(`Sale resolved: ${gameState.lastSale
        .map(result => `${result.playerId} sold ${result.property} for ${result.check}`)
        .join('; ')}.`);
    gameState.players.forEach(player => { player.playedProperty = null; });
    gameState.checksInPlay = [];
    if (gameState.checkDeck.length === 0) finishGame(gameState);
    else revealChecks(gameState);
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run games/for-sale/backend/selling.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the selling slice**

```bash
git add games/for-sale/backend/selling.js games/for-sale/backend/selling.test.js
git commit -m "feat(for-sale): add simultaneous selling"
```

### Task 4: Buying Auctions

**Files:**
- Create: `games/for-sale/backend/buying.js`
- Test: `games/for-sale/backend/buying.test.js`

**Interfaces:**
- Consumes: `startSelling(gameState)` from `selling.js`.
- Produces: `revealProperties(gameState)`, `handleBid(gameState, player, amount)`, and `handlePass(gameState, player)`.

- [ ] **Step 1: Write buying tests for validation, refunds, skipping, resolution, and phase transition**

```js
import { describe, expect, it } from 'vitest';
import { handleBid, handlePass, revealProperties } from './buying.js';

function player(id, seatIndex) {
    return { id, name: id, seatIndex, bills: 10, bid: 0, properties: [], playedProperty: null, checks: [] };
}

function state(propertyDeck = [1, 10, 20, 2, 11, 21]) {
    return {
        phase: 'BUYING',
        players: [player('A', 0), player('B', 1), player('C', 2)],
        propertyDeck: [...propertyDeck],
        checkDeck: [0, 12, 13, 2, 3, 4],
        propertiesInPlay: [], checksInPlay: [],
        starterIndex: 0, currentPlayerIndex: 0, highestBid: 0,
        passedSeatIndexes: [], lastSale: null, finalScores: null, winnerIds: [], log: [],
    };
}

describe('For Sale buying', () => {
    it('reveals one sorted House per player', () => {
        const game = state();
        revealProperties(game);
        expect(game.propertiesInPlay).toEqual([1, 10, 20]);
        expect(game.propertyDeck).toEqual([2, 11, 21]);
    });

    it('treats amount as a total bid and deducts only the increase', () => {
        const game = state();
        revealProperties(game);
        expect(handleBid(game, game.players[0], 1)).toEqual({ success: true });
        expect(game.players[0]).toMatchObject({ bills: 9, bid: 1 });
        game.currentPlayerIndex = 0;
        game.highestBid = 5;
        expect(handleBid(game, game.players[0], 6)).toEqual({ success: true });
        expect(game.players[0]).toMatchObject({ bills: 4, bid: 6 });
    });

    it.each([0, -1, 1.5, Number.NaN])('rejects malformed bid %s without mutation', amount => {
        const game = state();
        revealProperties(game);
        const before = structuredClone(game);
        expect(handleBid(game, game.players[0], amount)).toHaveProperty('error');
        expect(game).toEqual(before);
    });

    it('rejects a non-raising or unaffordable bid without mutation', () => {
        const game = state();
        revealProperties(game);
        game.highestBid = 5;
        const before = structuredClone(game);
        expect(handleBid(game, game.players[0], 5)).toHaveProperty('error');
        expect(handleBid(game, game.players[0], 11)).toHaveProperty('error');
        expect(game).toEqual(before);
    });

    it('passing takes the lowest House and recovers half the bid rounded down', () => {
        const game = state();
        revealProperties(game);
        game.players[0].bills = 5;
        game.players[0].bid = 5;
        game.highestBid = 5;
        handlePass(game, game.players[0]);
        expect(game.players[0]).toMatchObject({ bills: 7, bid: 0, properties: [1] });
        expect(game.passedSeatIndexes).toContain(0);
        expect(game.currentPlayerIndex).toBe(1);
    });

    it('skips passed seats and gives the last bidder the highest House at full price', () => {
        const game = state();
        revealProperties(game);
        handleBid(game, game.players[0], 3);
        handlePass(game, game.players[1]);
        handlePass(game, game.players[2]);
        expect(game.players[0].properties).toEqual([20]);
        expect(game.players[0]).toMatchObject({ bills: 7, bid: 0 });
        expect(game.starterIndex).toBe(0);
        expect(game.currentPlayerIndex).toBe(0);
        expect(game.propertiesInPlay).toEqual([2, 11, 21]);
    });

    it('enters selling and reveals Checks after the last House auction', () => {
        const game = state([1, 10, 20]);
        revealProperties(game);
        handlePass(game, game.players[0]);
        handlePass(game, game.players[1]);
        expect(game.phase).toBe('SELLING');
        expect(game.checksInPlay).toEqual([0, 12, 13]);
        expect(game.currentPlayerIndex).toBeNull();
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/buying.test.js`

Expected: FAIL because `backend/buying.js` does not exist.

- [ ] **Step 3: Implement the sequential auction state transitions**

```js
import { ERRORS, PHASES } from '../shared/constants.js';
import { startSelling } from './selling.js';

export function revealProperties(gameState) {
    gameState.propertiesInPlay = gameState.propertyDeck
        .splice(0, gameState.players.length)
        .sort((a, b) => a - b);
    gameState.log.push(`Revealed Houses: ${gameState.propertiesInPlay.join(', ')}.`);
    return gameState;
}

function nextActiveIndex(gameState, fromIndex) {
    for (let step = 1; step <= gameState.players.length; step++) {
        const index = (fromIndex + step) % gameState.players.length;
        if (!gameState.passedSeatIndexes.includes(index)) return index;
    }
    return fromIndex;
}

export function handleBid(gameState, player, amount) {
    if (gameState.phase !== PHASES.BUYING) return { error: ERRORS.WRONG_PHASE };
    if (!Number.isSafeInteger(amount) || amount <= 0) return { error: ERRORS.INVALID_BID };
    if (amount <= gameState.highestBid) return { error: ERRORS.BID_NOT_HIGHER };
    if (amount > player.bills + player.bid) return { error: ERRORS.NOT_ENOUGH_BILLS };

    player.bills -= amount - player.bid;
    player.bid = amount;
    gameState.highestBid = amount;
    gameState.currentPlayerIndex = nextActiveIndex(gameState, player.seatIndex);
    gameState.log.push(`${player.name} bid ${amount}.`);
    return { success: true };
}

export function handlePass(gameState, player) {
    if (gameState.phase !== PHASES.BUYING) return { error: ERRORS.WRONG_PHASE };

    const property = gameState.propertiesInPlay.shift();
    player.properties.push(property);
    player.bills += Math.floor(player.bid / 2);
    gameState.log.push(`${player.name} passed and took House ${property}.`);
    player.bid = 0;
    gameState.passedSeatIndexes.push(player.seatIndex);

    const remaining = gameState.players.filter(
        candidate => !gameState.passedSeatIndexes.includes(candidate.seatIndex)
    );
    if (remaining.length > 1) {
        gameState.currentPlayerIndex = nextActiveIndex(gameState, player.seatIndex);
        return { success: true };
    }

    const winner = remaining[0];
    const winningProperty = gameState.propertiesInPlay.pop();
    winner.properties.push(winningProperty);
    winner.bid = 0;
    gameState.log.push(`${winner.name} won House ${winningProperty}.`);
    gameState.starterIndex = winner.seatIndex;
    gameState.currentPlayerIndex = winner.seatIndex;
    gameState.highestBid = 0;
    gameState.passedSeatIndexes = [];
    gameState.players.forEach(candidate => { candidate.bid = 0; });

    if (gameState.propertyDeck.length === 0) startSelling(gameState);
    else revealProperties(gameState);
    return { success: true };
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run games/for-sale/backend/buying.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the buying slice**

```bash
git add games/for-sale/backend/buying.js games/for-sale/backend/buying.test.js
git commit -m "feat(for-sale): add buying auctions"
```

### Task 5: Player-Specific Visibility

**Files:**
- Create: `games/for-sale/backend/visibility.js`
- Test: `games/for-sale/backend/visibility.test.js`

**Interfaces:**
- Consumes: authoritative For Sale state and `PHASES.GAME_OVER`.
- Produces: `getPublicState(gameState, viewerPlayerId)`.

- [ ] **Step 1: Write visibility tests that catch every private-state leak**

```js
import { describe, expect, it } from 'vitest';
import { getPublicState } from './visibility.js';

function state(phase = 'SELLING') {
    return {
        phase,
        players: [
            { id: 'A', name: 'A', seatIndex: 0, bills: 8, bid: 0, properties: [8, 28], playedProperty: 28, checks: [13] },
            { id: 'B', name: 'B', seatIndex: 1, bills: 3, bid: 0, properties: [10], playedProperty: 10, checks: [4] },
        ],
        propertyDeck: [1, 2], checkDeck: [0, 15],
        propertiesInPlay: [], checksInPlay: [2, 12],
        lastSale: [{ playerId: 'A', property: 8, check: 13 }],
        finalScores: null, winnerIds: [], log: [],
    };
}

describe('For Sale visibility', () => {
    it('removes decks and keeps only remaining counts', () => {
        const view = getPublicState(state(), 'A');
        expect(view.propertyDeck).toBeUndefined();
        expect(view.checkDeck).toBeUndefined();
        expect(view).toMatchObject({ propertyDeckRemaining: 2, checkDeckRemaining: 2 });
    });

    it('shows the viewer their private state and hides the opponent submission and hands', () => {
        const view = getPublicState(state(), 'A');
        const self = view.players[0];
        const opponent = view.players[1];
        expect(self).toMatchObject({ bills: 8, properties: [8, 28], playedProperty: 28, checks: [13] });
        expect(opponent.bills).toBeUndefined();
        expect(opponent.properties).toBeUndefined();
        expect(opponent.checks).toBeUndefined();
        expect(opponent.playedProperty).toBeUndefined();
        expect(opponent).toMatchObject({ propertyCount: 1, checkCount: 1, hasPlayedProperty: true });
    });

    it('gives spectators no private player information', () => {
        const view = getPublicState(state(), null);
        expect(view.players.every(player => player.bills === undefined)).toBe(true);
        expect(view.players.every(player => player.properties === undefined)).toBe(true);
        expect(view.players.every(player => player.playedProperty === undefined)).toBe(true);
    });

    it('keeps the public last sale visible', () => {
        expect(getPublicState(state(), 'B').lastSale).toEqual([
            { playerId: 'A', property: 8, check: 13 },
        ]);
    });

    it('reveals all player money and cards at game over', () => {
        const view = getPublicState(state('GAME_OVER'), null);
        expect(view.players[0]).toMatchObject({ bills: 8, properties: [8, 28], checks: [13] });
        expect(view.players[1]).toMatchObject({ bills: 3, properties: [10], checks: [4] });
    });

    it('does not mutate authoritative state', () => {
        const game = state();
        const before = structuredClone(game);
        getPublicState(game, 'A');
        expect(game).toEqual(before);
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/visibility.test.js`

Expected: FAIL because `backend/visibility.js` does not exist.

- [ ] **Step 3: Implement copied per-viewer redaction**

```js
import { PHASES } from '../shared/constants.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;
    const { propertyDeck, checkDeck, players, ...publicState } = gameState;
    const revealAll = gameState.phase === PHASES.GAME_OVER;
    return {
        ...publicState,
        players: players.map(player => redactPlayer(player, viewerPlayerId, revealAll)),
        propertyDeckRemaining: propertyDeck.length,
        checkDeckRemaining: checkDeck.length,
    };
}

function redactPlayer(player, viewerPlayerId, revealAll) {
    const view = {
        ...player,
        properties: [...player.properties],
        checks: [...player.checks],
    };
    if (revealAll || player.id === viewerPlayerId) return view;
    view.propertyCount = player.properties.length;
    view.checkCount = player.checks.length;
    view.hasPlayedProperty = player.playedProperty !== null;
    delete view.bills;
    delete view.properties;
    delete view.checks;
    delete view.playedProperty;
    return view;
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run games/for-sale/backend/visibility.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the visibility slice**

```bash
git add games/for-sale/backend/visibility.js games/for-sale/backend/visibility.test.js
git commit -m "feat(for-sale): redact private game state"
```

### Task 6: Engine Orchestration and Trust-Boundary Validation

**Files:**
- Modify: `games/for-sale/backend/engine.js`
- Create: `games/for-sale/backend/engine.test.js`

**Interfaces:**
- Consumes: setup, buying, selling, visibility, `ACTIONS`, `ERRORS`, `PHASES`, and `PLAYER_LIMITS`.
- Produces platform contract: `initializeGame(players, roomData, options)`, `processAction(gameState, playerId, action)`, and `getStateForPlayer(gameState, viewerPlayerId)`.

- [ ] **Step 1: Write engine tests for initialization, action routing, malformed payloads, and turn rules**

```js
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import engine from './engine.js';
import { ACTIONS, PHASES } from '../shared/constants.js';

const players = count => Array.from({ length: count }, (_, index) => ({
    playerId: `p${index}`,
    name: `Player ${index + 1}`,
}));

describe('For Sale engine', () => {
    it('initializes a deterministic classic game and reveals the first Houses', () => {
        const first = engine.initializeGame(players(3), {}, { rng: createRng(42) });
        const second = engine.initializeGame(players(3), {}, { rng: createRng(42) });
        expect(first.phase).toBe(PHASES.BUYING);
        expect(first.players.every(player => player.bills === 28)).toBe(true);
        expect(first.propertiesInPlay).toHaveLength(3);
        expect(first.propertyDeck).toHaveLength(27);
        expect(first.propertiesInPlay).toEqual(second.propertiesInPlay);
        expect(first.currentPlayerIndex).toBe(second.currentPlayerIndex);
    });

    it('rejects invalid player counts and malformed player records', () => {
        expect(() => engine.initializeGame(players(2))).toThrow();
        expect(() => engine.initializeGame(players(7))).toThrow();
        expect(() => engine.initializeGame([{ playerId: '', name: 'A' }, ...players(2)])).toThrow();
    });

    it('enforces buying turns and routes valid bids', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const active = game.players[game.currentPlayerIndex];
        const other = game.players[(game.currentPlayerIndex + 1) % 3];
        const before = structuredClone(game);
        expect(engine.processAction(game, other.id, { type: ACTIONS.BID, payload: { amount: 1 } })).toHaveProperty('error');
        expect(game).toEqual(before);
        expect(engine.processAction(game, active.id, { type: ACTIONS.BID, payload: { amount: 1 } })).toEqual({ success: true });
    });

    it('rejects missing, unknown, and wrong-phase actions without mutation', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const active = game.players[game.currentPlayerIndex];
        for (const action of [null, {}, { type: 'FLIP_TABLE' }, { type: ACTIONS.PLAY_PROPERTY, payload: { property: 1 } }]) {
            const before = structuredClone(game);
            expect(engine.processAction(game, active.id, action)).toHaveProperty('error');
            expect(game).toEqual(before);
        }
    });

    it('allows every player to submit during selling regardless of buying turn order', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        game.phase = PHASES.SELLING;
        game.checksInPlay = [0, 2, 3];
        game.checkDeck = [4, 5, 6];
        game.players.forEach((player, index) => { player.properties = [index + 1]; });
        expect(engine.processAction(game, 'p2', {
            type: ACTIONS.PLAY_PROPERTY, payload: { property: 3 },
        })).toEqual({ success: true });
    });

    it('rejects every action after game over', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        game.phase = PHASES.GAME_OVER;
        expect(engine.processAction(game, game.players[0].id, { type: ACTIONS.PASS })).toHaveProperty('error');
    });

    it('delegates player views to redaction', () => {
        const game = engine.initializeGame(players(3), {}, { rng: createRng(1) });
        const view = engine.getStateForPlayer(game, game.players[0].id);
        expect(view.propertyDeck).toBeUndefined();
        expect(view.players[1].bills).toBeUndefined();
    });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run games/for-sale/backend/engine.test.js`

Expected: FAIL because the current engine imports incomplete modules and cannot initialize.

- [ ] **Step 3: Replace the engine with the thin platform adapter**

```js
import {
    ACTIONS, ERRORS, PHASES, PLAYER_LIMITS,
} from '../shared/constants.js';
import { handleBid, handlePass, revealProperties } from './buying.js';
import { makePlayer, buildDecks } from './setup.js';
import { handlePlayProperty } from './selling.js';
import { getPublicState } from './visibility.js';

class ForSaleEngine {
    initializeGame(players, _roomData = {}, { rng = Math.random } = {}) {
        if (!Array.isArray(players)
            || players.length < PLAYER_LIMITS.MIN
            || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
        if (players.some(player => !player
            || typeof player.playerId !== 'string' || player.playerId.length === 0
            || typeof player.name !== 'string' || player.name.length === 0)) {
            throw new Error(ERRORS.INVALID_PLAYERS);
        }

        const { propertyDeck, checkDeck } = buildDecks(players.length, rng);
        const starterIndex = Math.floor(rng() * players.length);
        const gameState = {
            phase: PHASES.BUYING,
            players: players.map((player, index) => makePlayer(player, index, players.length)),
            propertyDeck,
            checkDeck,
            propertiesInPlay: [],
            checksInPlay: [],
            starterIndex,
            currentPlayerIndex: starterIndex,
            highestBid: 0,
            passedSeatIndexes: [],
            lastSale: null,
            finalScores: null,
            winnerIds: [],
            log: ['Game started.'],
        };
        return revealProperties(gameState);
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === PHASES.GAME_OVER) return { error: ERRORS.GAME_OVER };
        if (!action || typeof action.type !== 'string') return { error: ERRORS.INVALID_ACTION };
        const player = gameState.players.find(candidate => candidate.id === playerId);
        if (!player) return { error: ERRORS.INVALID_ACTION };

        if (gameState.phase === PHASES.BUYING) {
            const current = gameState.players[gameState.currentPlayerIndex];
            if (current?.id !== playerId) return { error: ERRORS.NOT_YOUR_TURN };
            if (action.type === ACTIONS.BID) {
                return handleBid(gameState, player, action.payload?.amount);
            }
            if (action.type === ACTIONS.PASS) return handlePass(gameState, player);
            return { error: ERRORS.WRONG_PHASE };
        }

        if (gameState.phase === PHASES.SELLING) {
            if (action.type !== ACTIONS.PLAY_PROPERTY) return { error: ERRORS.WRONG_PHASE };
            return handlePlayProperty(gameState, player, action.payload?.property);
        }
        return { error: ERRORS.INVALID_ACTION };
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }
}

export { ForSaleEngine };
export default new ForSaleEngine();
```

- [ ] **Step 4: Run the focused engine and backend tests and verify GREEN**

Run: `npx vitest run games/for-sale/backend`

Expected: all For Sale backend tests PASS.

- [ ] **Step 5: Commit the engine slice**

```bash
git add games/for-sale/backend/engine.js games/for-sale/backend/engine.test.js
git commit -m "feat(for-sale): complete engine orchestration"
```

### Task 7: Rules, README, and Removal of Superseded Stubs

**Files:**
- Create: `games/for-sale/shared/rules.js`
- Modify: `games/for-sale/README.md`
- Modify: `games/for-sale/gameSpec.json`
- Add: `games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`
- Delete: `games/for-sale/backend/gameSetup.js`
- Delete: `games/for-sale/backend/gameFlow.js`
- Delete: `games/for-sale/backend/handler.js`
- Delete: `games/for-sale/shared/validators.js`

**Interfaces:**
- Produces: `rules` with `brief`, `sections`, `source`, and `rulebook` metadata.
- Does not change engine behavior or add a browser route.

- [ ] **Step 1: Replace README with the exact supported scope and rules**

Document these literal facts:

```markdown
# For Sale

This implementation follows the classic IELLO 2020 rules in
`For-Sale_Rulebook_EN_IELLO_2020.pdf`.

## Classic mode (implemented)

- 3/4/5/6 players receive 28/21/16/14 identical $1,000 Bills.
- Shuffle Houses 1-30 and Checks 0,0,2,2,...15,15.
- With four players only, remove two unseen cards from each deck.
- Buying: raise the total bid or pass. Passing takes the lowest House and
  returns half the bid rounded down. The final bidder takes the last House and
  spends the full bid.
- Selling: everyone secretly submits one House. Highest House receives the
  highest Check, second highest receives the second highest, and so on.
- Score Checks plus unspent Bills. Break ties by unspent Bills; share victory
  if still tied.

## “There won’t be enough for everyone” variant (not implemented)

The rulebook also defines a scarcity variant with different card removal,
fewer Houses per buying round, and player elimination during selling. It is
intentionally documentation-only until a separate design is approved.
```

- [ ] **Step 2: Add concise shared rules and local rulebook metadata**

```js
export const rules = {
    brief: 'For Sale 是一款 3-6 人的两阶段竞拍游戏：先竞拍房产，再秘密出售房产换取支票。',
    rulebook: {
        label: 'IELLO 2020 English Rulebook (PDF)',
        file: 'For-Sale_Rulebook_EN_IELLO_2020.pdf',
    },
    source: '规则依据本游戏目录内的 IELLO 2020 英文规则书。PDF 跳转将在前端接入阶段启用。',
    sections: [
        {
            emoji: '💵', label: '设置', title: '准备账单与牌堆',
            body: '所有账单均代表 $1,000。3/4/5/6 人分别获得 28/21/16/14 张账单；仅四人局从房产牌堆和支票牌堆各暗移除两张。',
        },
        {
            emoji: '🏠', label: '购买', title: '公开竞拍房产',
            body: '轮流提高总出价或退出。退出者取得最低房产，并收回向下取整的一半出价；最后留下者支付全部出价并取得最高房产。',
        },
        {
            emoji: '🤝', label: '出售', title: '同时秘密出牌',
            body: '每人秘密选择一张房产。全部公开后，最高房产获得最高支票，其余依序配对。',
        },
        {
            emoji: '🏆', label: '结算', title: '最富有者获胜',
            body: '支票总额加剩余账单为最终财富。平手时剩余账单较多者获胜；仍平手则共享胜利。',
        },
    ],
};
```

- [ ] **Step 3: Delete only the four superseded incomplete source files with `apply_patch`**

Delete `gameSetup.js`, `gameFlow.js`, `handler.js`, and `validators.js`. Do not delete the PDF or image assets.

- [ ] **Step 4: Correct the future registry ID and retain the local rulebook asset**

Change only `gameSpec.json`'s ID from `for_sale` to `for-sale`, matching the directory and the repository's new-game registry convention. Add `For-Sale_Rulebook_EN_IELLO_2020.pdf` so the later frontend link has a deployable source asset. Leave `Park Bench.png` and `Park Bench.svg` untouched for the frontend phase.

- [ ] **Step 5: Run focused tests and syntax checks**

Run: `npx vitest run games/for-sale/backend`

Run: `node --check games/for-sale/shared/rules.js`

Expected: all tests PASS and rules syntax check exits 0.

- [ ] **Step 6: Commit documentation, metadata, rulebook, and cleanup**

```bash
git add games/for-sale/README.md games/for-sale/gameSpec.json games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf games/for-sale/shared/rules.js
git commit -m "docs(for-sale): align rules with IELLO edition"
```

### Task 8: Full Verification

**Files:**
- Verify only; modify production or test files only if a failing check exposes a real issue, using a new red-green cycle.

**Interfaces:**
- Confirms the For Sale engine and repository remain green without registry/frontend integration.

- [ ] **Step 1: Run all focused For Sale tests**

Run: `npx vitest run games/for-sale/backend`

Expected: all For Sale tests PASS with no warnings.

- [ ] **Step 2: Run the complete repository test suite**

Run: `npm test`

Expected: all repository tests PASS.

- [ ] **Step 3: Run production-source syntax checks**

Run each command:

```bash
node --check games/for-sale/backend/engine.js
node --check games/for-sale/backend/setup.js
node --check games/for-sale/backend/buying.js
node --check games/for-sale/backend/selling.js
node --check games/for-sale/backend/scoring.js
node --check games/for-sale/backend/visibility.js
node --check games/for-sale/shared/constants.js
node --check games/for-sale/shared/rules.js
```

Expected: every command exits 0.

- [ ] **Step 4: Inspect the final diff and dirty worktree**

Run: `git diff --check`

Run: `git status --short`

Expected: no whitespace errors; unrelated `.codegraph/daemon.pid`, `.playwright-mcp/`, and untracked For Sale image assets remain untouched. For Sale remains unregistered and has no frontend files.

- [ ] **Step 5: Perform the mutation checklist mentally against tests**

Confirm a test would fail for each realistic defect: wrong starting Bills, wrong four-player removal, non-integer bid accepted, refund rounded up, passed seat revisited, final bidder refunded, Check rank reversed, duplicate submission accepted, Bills omitted from scoring, tie-break reversed, deck leaked, or opponent submission leaked.
