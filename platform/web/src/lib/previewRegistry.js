/**
 * Preview registry — auto-discovers every game's previewState.js via Vite glob.
 *
 * Contract per game (optional):
 *   games/<folder>/frontend/previewState.js
 *   ────────────────────────────────────────
 *   export function getPreviewScenarios({ A, B }) {
 *       return [
 *           {
 *               id: 'scenario-id',
 *               label: 'Mid-game · TACTICS',
 *               description: 'Short tooltip',
 *               seats: { A: '红方', B: '蓝方' },  // optional
 *               gameState: { ... },              // full game state, references A/B
 *               room: { ... }
 *           }
 *       ];
 *   }
 *
 * The viewer's real playerId is bound to whichever seat they occupy (A or B).
 * If a game doesn't have previewState.js, it simply won't appear in the panel.
 *
 * Dev-only: the only caller (DevPreviewPanel) is gated by import.meta.env.DEV,
 * so Vite tree-shakes this entire module out of production builds.
 */

import { GAME_REGISTRY } from '@shared/game-registry';

// Eager glob: all previewState modules loaded at build time so the panel can
// list scenarios synchronously.
// NOTE: Vite requires `import.meta.glob` patterns to be literal relative/absolute
// paths — aliases like `@games` are NOT resolved here. Hence the relative climb.
// Path is: platform/web/src/lib → ../../../.. → repo root → games/*/frontend/previewState.js
const modules = import.meta.glob('../../../../games/*/frontend/previewState.js', { eager: true });

function folderFromPath(p) {
    const m = p.match(/games\/([^/]+)\//);
    return m ? m[1] : null;
}

function folderToGame(folder) {
    if (!folder) return null;
    // Folder names are hyphenated (battle-line); registry ids may be underscored (battle_line).
    const candidates = [folder, folder.replace(/-/g, '_')];
    return GAME_REGISTRY.find(g => candidates.includes(g.id));
}

const PREVIEW_OPPONENT_ID = 'preview-opp';

/**
 * @param {string} myPlayerId — viewer's real playerId (from useIdentity)
 * @param {'A' | 'B'} perspective — which abstract seat the viewer occupies
 * @returns {Array<{
 *   gameId: string,
 *   gameName: string,
 *   gameIcon: string,
 *   id: string,
 *   label: string,
 *   description: string,
 *   viewerSeat: 'A' | 'B',
 *   viewerSeatLabel: string,
 *   gameState: object,
 *   room: object,
 * }>}
 */
export function getAllPreviewScenarios(myPlayerId, perspective = 'A') {
    const playerIds = perspective === 'A'
        ? { A: myPlayerId, B: PREVIEW_OPPONENT_ID }
        : { A: PREVIEW_OPPONENT_ID, B: myPlayerId };

    const out = [];
    for (const [path, mod] of Object.entries(modules)) {
        const folder = folderFromPath(path);
        const game = folderToGame(folder);
        if (!game || !game.enabled) continue;
        if (typeof mod.getPreviewScenarios !== 'function') continue;

        let scenarios;
        try {
            scenarios = mod.getPreviewScenarios(playerIds);
        } catch (e) {
            console.error(`[previewRegistry] getPreviewScenarios threw for ${folder}:`, e);
            continue;
        }
        if (!Array.isArray(scenarios)) continue;

        for (const sc of scenarios) {
            if (!sc || !sc.id || !sc.gameState || !sc.room) continue;
            out.push({
                gameId: game.id,
                gameName: game.name_ch || game.name_en,
                gameIcon: game.icon,
                viewerSeat: perspective,
                viewerSeatLabel: sc.seats?.[perspective] ?? `Seat ${perspective}`,
                ...sc,
            });
        }
    }
    return out;
}
