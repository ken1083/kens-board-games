// ─────────────────────────────────────────────────────────────────────────
// Catan · Largest Army (Phase 7)
// ─────────────────────────────────────────────────────────────────────────
// Mirror of longestRoad.js for the "largest army" Special Card.
//
// Award rule (5th-ed official):
//   • First player to play ≥ 3 knight dev cards gets the title (+2 VP).
//   • Another player must play STRICTLY more knights than the current holder
//     to steal it; ties keep the holder.
//   • Once a knight is played, the count never decreases — so the holder
//     never "loses" the title by going below the threshold. The title can
//     only transfer, never disappear.

import { catanEntry } from '../shared/feedback.js';

const LARGEST_ARMY_MIN = 3;
const LARGEST_ARMY_VP = 2;

/**
 * Recompute holder + counts, transfer VP, return chat messages.
 * Call after every knight play. Pure on the algorithm; mutates
 * `state.players[*].score` and `state.largestArmy` only when the holder
 * actually changes.
 */
export function updateLargestArmy(state) {
    const counts = {};
    for (const p of state.players) {
        counts[p.id] = p.knightsPlayed || 0;
    }

    const oldHolder = state.largestArmy?.holderId ?? null;
    const max = Math.max(0, ...Object.values(counts));

    let newHolder = oldHolder;
    if (max >= LARGEST_ARMY_MIN) {
        if (!oldHolder) {
            const topIds = Object.entries(counts)
                .filter(([, c]) => c === max)
                .map(([id]) => id);
            if (topIds.length === 1) newHolder = topIds[0];
        } else if (counts[oldHolder] < max) {
            // Someone has more than the current holder — must be unique to take.
            const topIds = Object.entries(counts)
                .filter(([, c]) => c === max)
                .map(([id]) => id);
            if (topIds.length === 1) newHolder = topIds[0];
        }
        // else holder is at the (possibly tied) max — keeps the card.
    }

    const messages = [];
    if (newHolder !== oldHolder) {
        if (oldHolder) {
            const p = state.players.find(pp => pp.id === oldHolder);
            if (p) p.score = Math.max(0, p.score - LARGEST_ARMY_VP);
        }
        if (newHolder) {
            const p = state.players.find(pp => pp.id === newHolder);
            if (p) {
                p.score += LARGEST_ARMY_VP;
                messages.push(catanEntry('largestArmy', { name: p.name, color: p.color, vp: LARGEST_ARMY_VP }, `{{knight:${p.color}}} ${p.name} 获得最大军团 (+${LARGEST_ARMY_VP} VP)`));
            }
        }
    }
    state.largestArmy = { holderId: newHolder, count: newHolder ? counts[newHolder] : max };
    return messages;
}
