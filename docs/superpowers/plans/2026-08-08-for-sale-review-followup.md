# For Sale Backend Review Follow-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct the latest For Sale backend logging regression, make House validation explicit, improve IELLO 2020 documentation, and clean up the reviewed commit without adding frontend or variant behavior.

**Architecture:** Keep the existing focused modules. Extend the current selling and buying tests before changing their corresponding functions, then update static documentation and metadata directly. Keep stable IDs in structured state and names only in human-readable log text.

**Tech Stack:** JavaScript ES modules, Vitest, Markdown, JSON, npm workspaces.

## Global Constraints

- Backend first: do not register For Sale and do not modify frontend source.
- Implement only classic IELLO 2020 mode; document but do not implement the optional variant.
- Store money internally in $1,000 Bill units: `1` means one Bill or $1,000.
- Keep `lastSale.playerId`; use player names only in human-readable log text.
- Do not store removed Houses or Checks in game state.
- Preserve the committed `Park Bench.png` and `Park Bench.svg` files unchanged.
- Use `apply_patch`, preserve UTF-8, and do not touch unrelated dirty-worktree files.
- Follow red-green-refactor for every backend behavior change.
- Add no dependencies or shared formatting abstraction.

---

## File Map

- Modify `games/for-sale/backend/selling.test.js`: regression coverage for Check formatting, player-name sale logs, and out-of-range owned Houses.
- Modify `games/for-sale/backend/selling.js`: explicit House bounds and correct human-readable selling logs.
- Modify `games/for-sale/backend/buying.test.js`: assertions for Bill-unit refund and winner logs.
- Modify `games/for-sale/backend/buying.js`: replace misleading dollar notation with Bill units.
- Modify `games/for-sale/README.md`: detailed classic round counts and the complete unimplemented IELLO variant.
- Modify `games/for-sale/shared/rules.js`: designer/source attribution and explicit per-round reveal counts.
- Modify `games/for-sale/shared/constants.js`: remove redundant comments.
- Modify `games/for-sale/gameSpec.json`: restore the final newline only.

---

### Task 1: Selling Validation and Logs

**Files:**
- Modify: `games/for-sale/backend/selling.test.js`
- Modify: `games/for-sale/backend/selling.js`

**Interfaces:**
- Consumes: `startSelling(gameState)` and `handlePlayProperty(gameState, player, property)`.
- Produces: unchanged structured `lastSale` records shaped as `{ playerId, property, check }`; corrected human-readable log strings.

- [ ] **Step 1: Add the failing Check-log assertion**

In the existing test `starts selling by revealing one sorted Check per player`, add:

```js
expect(game.log.at(-1)).toBe('Revealed Checks: $0, $12000, $13000.');
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/selling.test.js --reporter=verbose
```

Expected: FAIL because the current `join(', ') * 1000` expression logs `NaN`.

- [ ] **Step 3: Format every revealed Check independently**

In `revealChecks`, replace the broken log expression with:

```js
gameState.log.push(`Revealed Checks: ${gameState.checksInPlay
    .map(check => `$${check * 1000}`)
    .join(', ')}.`);
```

- [ ] **Step 4: Run the selling test and verify GREEN**

Run the command from Step 2.

Expected: all selling tests PASS.

- [ ] **Step 5: Add a failing player-name sale-log assertion**

In `state()`, give the players names that differ from their IDs:

```js
{ id: 'A', name: 'Alice', ... }
{ id: 'B', name: 'Bob', ... }
{ id: 'C', name: 'Carol', ... }
```

Keep the existing `lastSale` assertion unchanged, and after it add:

```js
expect(game.log.at(-2)).toBe(
    'Sale resolved: Carol sold House 1 for $0; Bob sold House 20 for $12000; Alice sold House 28 for $13000.',
);
```

`at(-2)` is used because resolving the sale immediately calls `finishGame` in this fixture, adding the game-over log afterward.

- [ ] **Step 6: Run the selling test and verify RED**

Run the command from Step 2.

Expected: FAIL because the current log uses player IDs, raw Check units, and period separators.

- [ ] **Step 7: Build the sale log from `orderedPlayers` without changing `lastSale`**

After assigning `gameState.lastSale`, replace the existing resolved-sale log with:

```js
gameState.log.push(`Sale resolved: ${orderedPlayers
    .map((player, index) => `${player.name} sold House ${player.playedProperty} for $${gameState.checksInPlay[index] * 1000}`)
    .join('; ')}.`);
```

Do not add `name` to `lastSale`; the structured record retains its current stable-ID contract.

- [ ] **Step 8: Run the selling test and verify GREEN**

Run the command from Step 2.

Expected: all selling tests PASS.

- [ ] **Step 9: Add a failing corrupted-state boundary test**

Add this test:

```js
it('rejects an out-of-range House even if corrupted state lists it as owned', () => {
    const game = state();
    game.checkDeck.push(2, 3, 4);
    game.players[0].properties.push(31);
    startSelling(game);
    const before = structuredClone(game);

    expect(handlePlayProperty(game, game.players[0], 31)).toHaveProperty('error');
    expect(game).toEqual(before);
});
```

- [ ] **Step 10: Run the selling test and verify RED**

Run the command from Step 2.

Expected: FAIL because the existing ownership check accepts House 31 when malformed authoritative state contains it.

- [ ] **Step 11: Add explicit House bounds**

In `handlePlayProperty`, replace the safe-integer condition with:

```js
if (!Number.isSafeInteger(property) || property < 1 || property > 30) {
    return { error: ERRORS.PROPERTY_NOT_OWNED };
}
```

Keep the following ownership check. Do not add removed-card state.

- [ ] **Step 12: Run the selling test and all For Sale backend tests**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/selling.test.js --reporter=verbose
npx.cmd vitest run games/for-sale/backend --reporter=dot
```

Expected: selling tests PASS; all For Sale backend tests PASS.

- [ ] **Step 13: Commit the selling fixes**

```powershell
git add games/for-sale/backend/selling.js games/for-sale/backend/selling.test.js
git commit -m "fix(for-sale): validate Houses and correct sale logs"
```

---

### Task 2: Buying Log Units

**Files:**
- Modify: `games/for-sale/backend/buying.test.js`
- Modify: `games/for-sale/backend/buying.js`

**Interfaces:**
- Consumes: `handlePass(gameState, player)`.
- Produces: unchanged auction state and return values; logs expressed in Bill units.

- [ ] **Step 1: Add failing refund and winner log assertions**

In `skips passed seats and gives the last bidder the highest House at full price`, add these exact assertions after the existing actions:

```js
expect(game.log).toContain(
    'B passed and took House 1. Refunded 0 Bills and paid 0 Bills to the bank.',
);
expect(game.log).toContain(
    'A won House 20 and paid 3 Bills to the bank.',
);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/buying.test.js --reporter=verbose
```

Expected: FAIL because current refund/payment logs prefix internal Bill counts with `$`.

- [ ] **Step 3: Correct the pass and winner log wording**

In `handlePass`, use the existing `refund` variable and pluralize locally:

```js
const refundLabel = `${refund} Bill${refund === 1 ? '' : 's'}`;
const paid = player.bid - refund;
const paidLabel = `${paid} Bill${paid === 1 ? '' : 's'}`;
gameState.log.push(`${player.name} passed and took House ${property}. Refunded ${refundLabel} and paid ${paidLabel} to the bank.`);
```

For the remaining bidder, capture the label before resetting `winner.bid`:

```js
const winningBidLabel = `${winner.bid} Bill${winner.bid === 1 ? '' : 's'}`;
gameState.log.push(`${winner.name} won House ${winningProperty} and paid ${winningBidLabel} to the bank.`);
```

Do not create a shared formatter for two small call sites.

- [ ] **Step 4: Run buying and all For Sale backend tests**

Run:

```powershell
npx.cmd vitest run games/for-sale/backend/buying.test.js --reporter=verbose
npx.cmd vitest run games/for-sale/backend --reporter=dot
```

Expected: buying tests PASS; all For Sale backend tests PASS.

- [ ] **Step 5: Commit the buying log fix**

```powershell
git add games/for-sale/backend/buying.js games/for-sale/backend/buying.test.js
git commit -m "fix(for-sale): report auction money in Bill units"
```

---

### Task 3: Rules, Variant Documentation, and Metadata Cleanup

**Files:**
- Modify: `games/for-sale/README.md`
- Modify: `games/for-sale/shared/rules.js`
- Modify: `games/for-sale/shared/constants.js`
- Modify: `games/for-sale/gameSpec.json`

**Interfaces:**
- Consumes: the local IELLO 2020 rulebook and existing `rules` object shape.
- Produces: clearer static documentation; no runtime engine change.

- [ ] **Step 1: Expand the classic README rules**

Rewrite the classic section to state:

- every buying round reveals one House per player;
- every selling round reveals one Check per player;
- 3/4/5/6-player games therefore have 10/7/6/5 buying and selling rounds;
- Bills are internal units worth $1,000 each;
- passing and tie-breaking behavior remain as currently documented.

Keep the content concise and use the existing English README style.

- [ ] **Step 2: Replace the variant summary with the exact IELLO rules**

Under the existing not-implemented heading, document all of these rules:

```markdown
- Setup: remove 10 Houses and 10 Checks with 3 players, or 2 Houses and
  2 Checks with 5 players. Use all cards with 4 or 6 players.
- Buying: reveal one fewer House than the number of players. The first player
  to pass recovers their whole bid but receives no House.
- Selling: reveal one Check for every player who still has a House. Players
  leave play when they sell their final House; the last player with Houses
  immediately takes all remaining Checks.
```

Retain an explicit statement that none of these variant behaviors are implemented.

- [ ] **Step 3: Clarify `rules.js` source and round counts**

Set `source` to:

```js
source: 'For Sale 由 Stefan Dorra 设计，初版于 1997 年发行；本项目规则依据 IELLO 2020 英文规则书。',
```

Update the buying body to begin with:

```text
每轮翻开与玩家人数相同的房产牌。
```

Update the selling body to begin with:

```text
每轮翻开与玩家人数相同的支票牌，每人秘密选择一张房产。
```

Keep the existing `rulebook.file` path unchanged and do not add the unimplemented variant to `rules.sections`.

- [ ] **Step 4: Remove reviewed metadata noise**

In `shared/constants.js`, remove only the two line-end comments after
`INITIAL_BILLS` and `REMOVED_CARD_COUNTS`.

In `gameSpec.json`, add the missing final newline without changing JSON values.

- [ ] **Step 5: Verify documentation syntax and metadata**

Run:

```powershell
node --check games/for-sale/shared/rules.js
node -e "const fs=require('node:fs'); const spec=JSON.parse(fs.readFileSync('games/for-sale/gameSpec.json','utf8')); if(spec.id!=='for-sale') process.exit(1)"
git diff --check
```

Expected: every command exits 0 and `git diff --check` prints nothing.

- [ ] **Step 6: Commit documentation and cleanup**

```powershell
git add games/for-sale/README.md games/for-sale/shared/rules.js games/for-sale/shared/constants.js games/for-sale/gameSpec.json
git commit -m "docs(for-sale): clarify classic and variant rules"
```

---

### Task 4: Final Review and Verification

**Files:**
- Review: every file changed since commit `f9a8784`
- Review: `games/for-sale/Park Bench.png`
- Review: `games/for-sale/Park Bench.svg`

**Interfaces:**
- Consumes: completed Tasks 1–3.
- Produces: evidence-backed review and a clean For Sale backend handoff.

- [ ] **Step 1: Review the complete follow-up diff**

Run:

```powershell
git diff f9a8784..HEAD -- games/for-sale docs/superpowers/specs/2026-08-08-for-sale-review-followup-design.md docs/superpowers/plans/2026-08-08-for-sale-review-followup.md
rg -n "join\(', '\) \* 1000|result\.playerId.*sold|\$\$\{refund\}|TODO|TAKE_COINS|bidSilver|bidGold" games/for-sale
```

Verify that:

- no hidden deck or opponent-private state was exposed;
- no frontend or registry source changed;
- `lastSale` still stores IDs;
- logs use names and correct units;
- classic setup remains 3–6 players with only the 4-player classic removal;
- no optional variant behavior entered the engine.

- [ ] **Step 2: Run focused verification**

```powershell
npx.cmd vitest run games/for-sale/backend --reporter=dot
node --check games/for-sale/backend/selling.js
node --check games/for-sale/backend/buying.js
node --check games/for-sale/shared/rules.js
```

Expected: all For Sale backend tests pass and every syntax check exits 0.

- [ ] **Step 3: Run the full repository suite**

```powershell
npm.cmd test -- --reporter=dot
```

Expected: all repository tests PASS. No frontend lint or browser run is required because no frontend source changed.

- [ ] **Step 4: Check final worktree scope**

```powershell
git status --short
git diff --check f9a8784..HEAD
```

Expected: only known unrelated workspace entries may remain; the committed For Sale follow-up has no whitespace errors.

- [ ] **Step 5: Report the scoring and asset review findings**

Explain with concrete examples:

- `b.total - a.total || b.bills - a.bills || a.seatIndex - b.seatIndex`
  uses the first non-zero comparison: total first, Bills only when totals tie,
  seat only when both tie.
- `getWinnerIds` may return multiple IDs because it deliberately includes all
  rows tied on both total and Bills; seat order does not break victory ties.
- `Park Bench.svg` embeds a raster payload duplicating the PNG; leave both
  untouched until frontend asset selection.
