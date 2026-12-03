// Anti-drift net: replay every game's dev scenarios through the REAL engine.
// If an engine's state shape changes in a way that breaks a scenario, this fails.
// Engines + scenarios are imported explicitly (no glob) so it runs under Node vitest.
import { describe, it, expect } from 'vitest';
import { replayScenario } from './engineRunner.js';
import { validateScenario, getScenarioModes } from './devRegistry.js';

import battleLineEngine from '@games/battle-line/backend/engine.js';
import { scenarios as battleLineScenarios } from '@games/battle-line/frontend/devScenarios.js';
import catanEngine from '@games/catan/backend/engine.js';
import { scenarios as catanScenarios, presets as catanPresets } from '@games/catan/frontend/devScenarios.js';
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

it('Battle Line Scout previews reach nine and eight cards through real actions', () => {
    for (const [id, count, step] of [
        ['scout-nine-cards', 9, 'RETURNING_FIRST'],
        ['scout-eight-cards', 8, 'RETURNING_SECOND'],
    ]) {
        const scenario = battleLineScenarios.find(s => s.id === id);
        expect(scenario).toBeDefined();
        const { finalState } = replayScenario(battleLineEngine, scenario, {
            ids: ['A', 'B'], viewerId: 'A', redact: false,
        });
        expect(finalState.players.A.hand).toHaveLength(count);
        expect(finalState.guileAction).toEqual({ type: 'SCOUT', step });
        while (finalState.guileAction) {
            expect(battleLineEngine.handleScoutResolution(finalState, 'A', { handIndex: 0 }))
                .toEqual({ success: true });
        }
        expect(finalState.players.A.hand).toHaveLength(7);
        expect(finalState.subPhase).toBe('CLAIMING');
    }
});

it('Battle Line dense preview covers environments, full formations and a populated discard pile', () => {
    const scenario = battleLineScenarios.find(s => s.id === 'dense-battlefield');
    expect(scenario).toBeDefined();
    const { finalState: state } = replayScenario(battleLineEngine, scenario, {
        ids: ['A', 'B'], viewerId: 'A', redact: false,
    });
    expect(state.flags[6].environment).toBe('MUD');
    expect(state.flags[6].cards.A).toHaveLength(4);
    expect(state.flags[6].cards.B).toHaveLength(4);
    expect(state.flags[0].cards.A).toHaveLength(1);
    expect(state.flags[1]).toMatchObject({ status: 'P1_CLAIMED', claimedBy: 'A' });
    expect(state.flags[2]).toMatchObject({ status: 'P2_CLAIMED', claimedBy: 'B' });
    expect(state.players.A.claimedCount).toBe(1);
    expect(state.players.B.claimedCount).toBe(1);
    expect(state.flags[1].environment).toBe('FOG');
    expect(state.flags[2].cards.A).toHaveLength(3);
    expect(state.flags[2].cards.B).toHaveLength(3);
    expect(state.flags[3].cards.A).toHaveLength(3);
    expect(state.flags[3].cards.B).toHaveLength(1);
    expect(state.discardPile).toHaveLength(18);
    const troops = [...state.troopDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(p => p.hand),
        ...state.flags.flatMap(f => Object.values(f.cards).flat())].filter(c => c.suit);
    expect(troops).toHaveLength(60);
    expect(new Set(troops.map(c => c.id)).size).toBe(60);
});

it('Catan resource shortage allows rejected choices then gold and Year of Plenty to resolve', () => {
    const scenario = catanScenarios.find(s => s.id === 'resource-shortage');
    const { finalState: state } = replayScenario(catanEngine, scenario, {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0', redact: false,
    });
    const act = (type, payload) => catanEngine.processAction(state, 'p0', { type, payload });
    expect(state.pendingGoldChoices.p0).toBe(2);
    for (const resource of Object.keys(state.bank)) {
        expect(state.bank[resource] + state.players.reduce((n, p) => n + p.resources[resource], 0)).toBe(19);
    }
    expect(act('PICK_GOLD_RESOURCE', { resource: 'BRICK' })).toEqual({ error: 'INSUFFICIENT_RESOURCES' });
    expect(state.pendingGoldChoices.p0).toBe(2);
    for (let i = 0; i < 2; i++) {
        expect(act('PICK_GOLD_RESOURCE', { resource: 'SHEEP' })).toMatchObject({ success: true });
    }
    expect(state.pendingGoldChoices).toBeUndefined();
    expect(state.bank.SHEEP).toBe(0);
    expect(act('PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'WOOD'] }))
        .toEqual({ error: 'INSUFFICIENT_RESOURCES' });
    expect(state.bank.WOOD).toBe(1);
    expect(state.players[0].devCards).toHaveLength(1);
    expect(state.turnFlags.devCardPlayed).toBe(false);
    expect(act('PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'WHEAT'] }))
        .toMatchObject({ success: true });
    expect(state.bank.WOOD).toBe(0);
    expect(state.bank.WHEAT).toBe(3);
    expect(state.players[0].playedDevCards).toEqual(['YEAR_OF_PLENTY']);
});

it('Catan last-card scenarios resolve one-card Year of Plenty and gold from legal starting states', () => {
    const scenario = catanScenarios.find(s => s.id === 'plenty-last-card-public');
    const { finalState: state } = replayScenario(catanEngine, scenario, {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0', redact: false,
    });
    const act = (type, payload) => catanEngine.processAction(state, 'p0', { type, payload });
    const you = state.players[0];
    expect(state.bank).toEqual({ WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
    for (const resource of Object.keys(state.bank)) {
        expect(state.bank[resource] + state.players.reduce((n, p) => n + p.resources[resource], 0)).toBe(19);
    }
    const initialHand = { ...you.resources };
    const { finalState: goldState } = replayScenario(catanEngine, catanScenarios.find(s => s.id === 'resource-last-card'), {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0', redact: false,
    });
    expect(act('PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'WOOD'] }))
        .toEqual({ error: 'INVALID_DEV_CARD_PLAY' });
    expect(you.resources).toEqual(initialHand);
    expect(you.devCards).toHaveLength(1);
    expect(state.bank.WOOD).toBe(1);
    expect(state.pendingGoldChoices).toBeUndefined();
    expect(state.turnFlags.devCardPlayed).toBe(false);
    expect(act('PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD'] }))
        .toMatchObject({ success: true });
    expect(you.resources.WOOD).toBe(initialHand.WOOD + 1);
    expect(you.devCards).toHaveLength(0);
    expect(state.bank.WOOD).toBe(0);
    expect(state.turnFlags.devCardPlayed).toBe(true);
    expect(state.pendingGoldChoices).toBeUndefined();

    const result = catanEngine.processAction(goldState, 'p0', { type: 'PICK_GOLD_RESOURCE', payload: { resource: 'WOOD' } });
    expect(result).toMatchObject({ success: true });
    expect(result.chatMessages.some(message => message.message?.code === 'catan.goldForfeitEmpty')).toBe(true);
    expect(goldState.players[0].resources.WOOD).toBe(initialHand.WOOD + 1);
    expect(goldState.pendingGoldChoices).toBeUndefined();
    expect(Object.values(goldState.bank).reduce((n, count) => n + count, 0)).toBe(0);
    expect(goldState.phase).toBe('MAIN_PHASE');
    expect(catanEngine.processAction(goldState, 'p0', { type: 'PLAY_DEV_CARD', payload: { cardType: 'YEAR_OF_PLENTY', resources: [] } }))
        .toEqual({ error: 'INSUFFICIENT_RESOURCES' });
    expect(goldState.players[0].devCards).toHaveLength(1);
    expect(catanEngine.processAction(goldState, 'p0', { type: 'END_TURN', payload: {} })).toMatchObject({ success: true });
    expect(goldState.currentPlayerIndex).toBe(1);
});

it.each(['public', 'half-hidden', 'hidden'])('Catan %s resource workbench resolves six gold picks then last-card Plenty', mode => {
    const scenario = catanScenarios.find(s => s.id === `resource-workbench-${mode}`);
    expect(getScenarioModes(scenario)).toContain('live');
    const { finalState: state } = replayScenario(catanEngine, scenario, {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0', redact: false,
    });
    const act = (type, payload) => catanEngine.processAction(state, 'p0', { type, payload });
    expect(state.pendingGoldChoices.p0).toBe(6);
    for (const resource of ['SHEEP', 'SHEEP', 'WHEAT', 'WHEAT', 'WHEAT', 'WHEAT']) {
        expect(act('PICK_GOLD_RESOURCE', { resource }).success).toBe(true);
    }
    expect(state.pendingGoldChoices).toBeUndefined();
    expect(state.bank).toEqual({ WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
    expect(act('PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: mode === 'public' ? ['WOOD'] : ['WOOD', 'WOOD'] }).success).toBe(true);
    for (const resource of Object.keys(state.bank)) {
        expect(state.bank[resource] + state.players.reduce((n, p) => n + p.resources[resource], 0)).toBe(19);
    }
});

it.each(['half-hidden', 'hidden'])('Catan %s last-card view has no exact picker limits', mode => {
    const scenario = catanScenarios.find(s => s.id === `resource-last-card-${mode}`);
    expect(getScenarioModes(scenario)).toContain('live');
    const { finalState: view } = replayScenario(catanEngine, scenario, {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0',
    });
    expect(view.resourceChoiceLimits).toBeUndefined();
    expect(view.bank.WOOD).toEqual(mode === 'hidden' ? null : { available: true, bucket: 1, label: '1-4' });
});

it('Catan panel workbench advances from discards through trade and both resource card picks', () => {
    const scenario = catanScenarios.find(s => s.id === 'panel-workbench');
    expect(scenario).toBeDefined();
    const { finalState: state } = replayScenario(catanEngine, scenario, {
        ids: ['p0', 'p1', 'p2', 'p3'], viewerId: 'p0', redact: false,
    });
    const act = (id, type, payload = {}) => expect(
        catanEngine.processAction(state, id, { type, payload }, { rng: () => 0.5 }),
    ).toMatchObject({ success: true });

    expect(state.phase).toBe('WAIT_DISCARD');
    expect(state.pendingDiscards.p0).toBe(5);
    expect(state.devDeck.length).toBeGreaterThan(0);
    for (const id of ['p0', 'p1', 'p3']) {
        const action = catanPresets.discard.highest(state, id);
        act(id, action.type, action.payload);
    }
    expect(state.phase).toBe('MOVE_ROBBER');
    const target = state.map.find(hex => hex.q === -1 && hex.r === 1);
    act('p0', 'MOVE_ROBBER', { q: target.q, r: target.r });
    expect(state.pendingSteal.candidates).toEqual(['p1', 'p2']);
    act('p0', 'STEAL_FROM', { targetId: state.pendingSteal.candidates[0] });
    expect(state.phase).toBe('MAIN_PHASE');

    act('p0', 'PROPOSE_TRADE', { give: { WOOD: 1 }, want: { ORE: 1 } });
    act('p1', 'RESPOND_TRADE', { response: 'accept' });
    act('p0', 'CONFIRM_TRADE', { partnerId: 'p1' });
    expect(state.pendingTrade).toBeUndefined();
    act('p0', 'PLAY_DEV_CARD', { cardType: 'YEAR_OF_PLENTY', resources: ['WHEAT', 'WHEAT'] });
    act('p0', 'BUY_DEV_CARD');
    act('p0', 'END_TURN');
    for (const id of ['p1', 'p2', 'p3']) {
        act(id, 'ROLL_DICE');
        act(id, 'END_TURN');
    }
    act('p0', 'ROLL_DICE');
    act('p0', 'PLAY_DEV_CARD', { cardType: 'MONOPOLY', resource: 'ORE' });
    expect(state.players[0].playedDevCards).toEqual(['YEAR_OF_PLENTY', 'MONOPOLY']);
});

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
