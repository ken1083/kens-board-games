// Anti-drift net: replay every game's dev scenarios through the REAL engine.
// If an engine's state shape changes in a way that breaks a scenario, this fails.
// Engines + scenarios are imported explicitly (no glob) so it runs under Node vitest.
import { describe, it, expect } from 'vitest';
import { replayScenario } from './engineRunner.js';
import { validateScenario } from './devRegistry.js';

import battleLineEngine from '@games/battle-line/backend/engine.js';
import { scenarios as battleLineScenarios } from '@games/battle-line/frontend/devScenarios.js';
import catanEngine from '@games/catan/backend/engine.js';
import { scenarios as catanScenarios } from '@games/catan/frontend/devScenarios.js';
import noThanksEngine from '@games/no-thanks/backend/engine.js';
import { scenarios as noThanksScenarios } from '@games/no-thanks/frontend/devScenarios.js';
import highSocietyEngine from '@games/high-society/backend/engine.js';
import { scenarios as highSocietyScenarios } from '@games/high-society/frontend/devScenarios.js';
import forSaleEngine from '@games/for-sale/backend/engine.js';
import { scenarios as forSaleScenarios } from '@games/for-sale/frontend/devScenarios.js';
import marrakechEngine from '@games/marrakech/backend/engine.js';
import { scenarios as marrakechScenarios } from '@games/marrakech/frontend/devScenarios.js';
import treasureHuntEngine from '@games/treasure-hunt/backend/engine.js';
import { scenarios as treasureHuntScenarios } from '@games/treasure-hunt/frontend/devScenarios.js';

const GAMES = [
    { name: 'battle-line', engine: battleLineEngine, scenarios: battleLineScenarios },
    { name: 'catan', engine: catanEngine, scenarios: catanScenarios },
    { name: 'no-thanks', engine: noThanksEngine, scenarios: noThanksScenarios },
    { name: 'high-society', engine: highSocietyEngine, scenarios: highSocietyScenarios },
    { name: 'for-sale', engine: forSaleEngine, scenarios: forSaleScenarios },
    { name: 'marrakech', engine: marrakechEngine, scenarios: marrakechScenarios },
    { name: 'treasure-hunt', engine: treasureHuntEngine, scenarios: treasureHuntScenarios },
];

describe('dev scenarios — anti-drift', () => {
    for (const g of GAMES) {
        describe(g.name, () => {
            for (const sc of g.scenarios) {
                it(`"${sc.id}" is structurally valid`, () => {
                    expect(validateScenario(sc)).toEqual({ valid: true });
                });
                it(`"${sc.id}" runs without engine error`, () => {
                    const ids = sc.seats.map((_, i) => `p${i}`);
                    const { finalState, frames } = replayScenario(g.engine, sc, { ids, viewerId: ids[0] });
                    expect(frames.length).toBeGreaterThanOrEqual(1);
                    expect(finalState).toBeTruthy();
                });
            }
        });
    }
});
