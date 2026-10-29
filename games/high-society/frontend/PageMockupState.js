import engine from '../backend/engine.js';
import { createRng } from '../../../shared/rng.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';

const ids = ['A', 'B', 'C', 'D', 'E'];
const names = ['Vivienne', 'Augustus', 'Cordelia', 'Alexandria Rose', '上流社会第五位参与者'];
const scenarioIds = {
    'mixed-normal': 'mixed-normal', 'mixed-reverse': 'mixed-reverse', crowded: 'crowded-tableau',
    reverse: 'reverse-passe', waiting: 'passed-waiting', 'committed-empty': 'committed-empty-wallet',
    empty: 'empty-wallet', ended: 'ended-poorest-tie', lowest: 'faux-pas-lowest', bids: 'long-bid-combinations',
};

export function createPageMockupState(scene = 'auction', count = 5) {
    const scenarioId = scenarioIds[scene] ?? (count === 5 ? 'five-player-tableau' : null);
    if (scenarioId) return replayScenario(engine, scenarios.find(s => s.id === scenarioId), {
        ids, viewerId: 'A', redact: false,
    }).finalState;
    const state = engine.initializeGame(ids.slice(0, count).map((playerId, i) => ({ playerId, name: names[i] })), {}, { rng: createRng(45) });
    state.starter = 0; state.active = 0; // Controlled presentation fixture.
    const act = (type, cards) => {
        const result = engine.processAction(state, state.players[state.active].id, {
            type, payload: { cards, actionSeq: state.actionSeq },
        });
        if (result.error) throw new Error(result.error);
    };
    // Seed 45 begins with six luxuries: populate the table through legal auctions.
    for (let round = 0; round <= count; round++) {
        const winner = round % count;
        while (state.active !== winner) act('PASS');
        const cardId = state.current.id;
        act('BID', [state.players[winner].money[0]]);
        while (state.current.id === cardId) act('PASS');
    }
    for (const cards of [[4], [2, 4], [8], [10], [12]].slice(0, count)) act('BID', cards);
    return state;
}
