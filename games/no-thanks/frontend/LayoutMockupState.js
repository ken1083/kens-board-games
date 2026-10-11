import engine from '../backend/engine.js';
import { refreshPlayerScores } from '../backend/scoring.js';
import { ACTIONS, CARD_SCORE_VISIBILITY } from '../shared/constants.js';

const HANDS = [[13, 15, 16], [3, 4, 10], [18, 19, 20], [5, 6, 21], [8, 9, 23], [11, 12, 24], [17, 22, 25, 26]];
const LAYOUT_HANDS = [[13, 15, 16], [3, 4, 10, 11, 18, 19, 20], [5, 6], [8, 9, 21], [12, 23], [17, 24], [22, 25, 26]];
const NAMES = ['Ken', 'Mira', '阿澄', 'Noor', 'Alex', '小满', 'Theo'];
const LONG_NAMES = ['Ken・今晚坚决不拿高分牌', 'MiraTheVeryPatientBoardGamePlayer', '阿澄・连续数字收藏家', 'Noor / Marrakech & No Thanks', 'AlexTheUnexpectedCardCollector', '小满・最后一个筹码也要留住', 'TheoWithAnExtremelyLongPlayerName'];

// Artificial layout fixtures; all 33 cards and the player-count chip supply remain complete.
export function createMockupState(count, { phase = 'turn', publicInfo = false, longNames = false, ids } = {}) {
    const players = Array.from({ length: count }, (_, i) => ({ playerId: ids?.[i] ?? `mock-${i}`, name: (longNames ? LONG_NAMES : NAMES)[i] }));
    const state = engine.initializeGame(players, {
        settings: { 'no-thanks': {
            hiddenTokens: !publicInfo,
            cardScoreVisibility: publicInfo ? CARD_SCORE_VISIBILITY.PUBLIC : CARD_SCORE_VISIBILITY.HIDDEN,
        } },
    }, { rng: () => 0 });
    // The tied-result preview keeps its original scoring fixture.
    const hands = phase === 'game-over' ? HANDS : LAYOUT_HANDS;
    state.players.forEach((player, i) => { player.cards = [...hands[i]]; });
    state.currentCard = 14;
    state.currentPlayerIndex = phase === 'waiting' ? 1 : 0;
    state.currentCardChips = phase === 'no-chips' ? state.players[0].chips : 4;
    state.players[0].chips -= state.currentCardChips;
    state.removedCards = Array.from({ length: 9 }, (_, i) => i + 27);
    const dealt = new Set([14, ...state.players.flatMap(player => player.cards)]);
    state.deck = Array.from({ length: 24 }, (_, i) => i + 3).filter(card => !dealt.has(card));
    refreshPlayerScores(state.players);
    state.message = 'Mira 拒绝了 14。';
    if (phase === 'game-over') {
        const take = () => engine.processAction(state, state.players[state.currentPlayerIndex].id, {
            type: ACTIONS.TAKE_CARD, payload: { roundId: state.roundId, actionSeq: state.actionSeq },
        });
        take();
        state.currentPlayerIndex = 2;
        while (state.currentCard !== null) take();
    }
    return state;
}
