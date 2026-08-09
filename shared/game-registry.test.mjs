// 游戏注册表约定测试（命名门禁）。
//
// 约定：新游戏的 gameSpec id 必须与 games/ 下的目录名完全一致（小写
// kebab-case，如 `seven-wonders`）。这样 URL（/:gameId）、registry 路径、
// 文件系统三处只有一个名字，杜绝 treasure_hunt（id）vs treasure-hunt
// （目录）这类双写法摩擦。
//
// 早期两个游戏在约定确立前已发布，列入豁免表；不要再往里加新条目。
import { describe, it, expect } from 'vitest';
import { GAME_REGISTRY } from './game-registry.js';

// id → 目录名 的历史豁免（约定前已存在）。新游戏禁止进入此表。
const LEGACY_ID_TO_DIR = {
    treasure_hunt: 'treasure-hunt',
    battle_line: 'battle-line',
};

const dirFromEnginePath = (p) => {
    const m = /^\.\.\/games\/([^/]+)\/backend\/engine\.js$/.exec(p);
    return m ? m[1] : null;
};

describe('game-registry naming convention', () => {
    it('registers For Sale with matching frontend and backend paths', () => {
        const game = GAME_REGISTRY.find(candidate => candidate.id === 'for-sale');
        expect(game?.enabled).toBe(true);
        expect(game?.backend.enginePath).toBe('../games/for-sale/backend/engine.js');
        expect(game?.frontend.componentPath).toBeTypeOf('function');
    });

    it('every entry has a well-formed enginePath under games/<dir>/backend/', () => {
        for (const g of GAME_REGISTRY) {
            expect(dirFromEnginePath(g.backend.enginePath), `enginePath of ${g.id}`).toBeTruthy();
        }
    });

    it('id is lowercase and uses only [a-z0-9-_]', () => {
        for (const g of GAME_REGISTRY) {
            expect(g.id).toMatch(/^[a-z0-9][a-z0-9-_]*$/);
        }
    });

    it('non-legacy games: id === directory name (new games MUST match)', () => {
        for (const g of GAME_REGISTRY) {
            const dir = dirFromEnginePath(g.backend.enginePath);
            const expected = LEGACY_ID_TO_DIR[g.id] ?? g.id;
            expect(dir, `game "${g.id}" must live in games/${expected}/ (id 与目录名需一致)`).toBe(expected);
        }
    });

    it('the legacy exemption table does not grow', () => {
        expect(Object.keys(LEGACY_ID_TO_DIR).sort()).toEqual(['battle_line', 'treasure_hunt']);
    });
});
