// Guard for the un-linted games/ frontend.
//
// 背景：platform/web 的 lint 脚本是 `eslint .`，只覆盖 platform/web 自己，
// 不会 lint `games/**/*.jsx`；而 vitest 后端测试也从不 import 游戏前端组件。
// 结果是游戏前端里的语法错误（典型：单引号字符串里的撇号，如 'you've'，会提前
// 终止字符串）能一路溜到浏览器才被 Vite 解析报错暴露。
//
// 这个测试用 Vite 内置的 oxc transform（和 Vite 自己解析 JSX 用的同一类解析器）
// 把每个游戏的前端源码过一遍，任何无法解析的文件都会让 `npm test` 立刻失败 ——
// 于是 pre-push hook 和 CI 都能拦住这类 bug。零新增依赖（vite 本就是依赖）。
import { describe, it, expect } from 'vitest';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { transformWithOxc } from 'vite';

const ROOT_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAMES_DIR = path.join(ROOT_DIR, 'games');

// 递归收集一个 frontend 目录下所有 JS/JSX 源码（跳过 node_modules）。
function collectFrontendFiles(dir) {
    const out = [];
    let entries;
    try {
        entries = readdirSync(dir, { withFileTypes: true });
    } catch {
        return out; // 该游戏没有 frontend 目录
    }
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules') continue;
            out.push(...collectFrontendFiles(full));
        } else if (/\.(jsx?|mjs)$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

const gameFrontendDirs = readdirSync(GAMES_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name !== 'node_modules')
    .map(e => path.join(GAMES_DIR, e.name, 'frontend'))
    .filter(d => {
        try {
            return statSync(d).isDirectory();
        } catch {
            return false;
        }
    });

const files = gameFrontendDirs.flatMap(collectFrontendFiles);

describe('game frontend sources parse (oxc) — guards the un-linted games/ frontend', () => {
    it('discovers at least one game frontend file', () => {
        expect(files.length).toBeGreaterThan(0);
    });

    for (const file of files) {
        const rel = path.relative(GAMES_DIR, file).replace(/\\/g, '/');
        it(`parses ${rel}`, async () => {
            const code = readFileSync(file, 'utf8');
            // lang:'jsx' 是 JS 的超集，普通 .js（index.js / devScenarios.js）也能正常解析。
            await expect(transformWithOxc(code, file, { lang: 'jsx' })).resolves.toBeTruthy();
        });
    }
});
