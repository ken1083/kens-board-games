import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { parse } = createRequire(import.meta.url)('@babel/parser');
export const copy = JSON.parse(await readFile(new URL('./copy-draft.json', import.meta.url), 'utf8'));
export const byEnglish = new Map(Object.entries(copy).map(([key, value]) => [value.source ?? value.en, [key, value]]));
export const draftCSS = `
.fs-shell .fs-player-you {
    top: 20%;
    left: 20%;
    transform: translate(-50%, -50%);
    min-width: 20px;
    min-height: 16px;
    padding: 2px 4px;
}
`;
export function templateKey(node) {
    return node.quasis.map((part, i) => (part.value.cooked ?? part.value.raw) +
        (i < node.expressions.length ? '{{' + i + '}}' : '')).join('');
}
export function visit(node, fn) {
    if (!node || typeof node.type !== 'string') return;
    if (fn(node) === false) return;
    for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(item => visit(item, fn));
        else if (value && typeof value.type === 'string') visit(value, fn);
    }
}
export function draftModule(source, locale, scene) {
    const oldStatus = 'return player.bid > 0 ? `Bidding · Bid ${formatMoney(player.bid)}` : "Bidding";';
    assert.ok(source.includes(oldStatus));
    source = source.replace(oldStatus, 'return player.bid > 0 ? `Bid ${formatMoney(player.bid)}` : "Waiting";');
    const oldDeck = 'children: [remaining ?? 0, " left in deck"]';
    assert.ok(source.includes(oldDeck));
    const label = copy.remaining[locale].split('{{0}}').map(part => JSON.stringify(part)).join(' + (remaining ?? 0) + ');
    source = source.replace(oldDeck, 'children: [' + label + ']');
    const edits = [];
    visit(parse(source, { sourceType: 'module' }), node => {
        if (node.type === 'StringLiteral') {
            const entry = byEnglish.get(node.value);
            if (entry && entry[0] !== 'remaining') edits.push({ from: node.start, to: node.end, value: JSON.stringify(entry[1][locale]) });
        }
        if (node.type === 'TemplateLiteral') {
            const entry = byEnglish.get(templateKey(node));
            if (entry) {
                const parts = entry[1][locale].split(/(\{\{\d+\}\})/);
                const value = parts.map(part => {
                    const match = part.match(/^\{\{(\d+)\}\}$/);
                    if (!match) return JSON.stringify(part);
                    const expr = node.expressions[Number(match[1])];
                    let content = source.slice(expr.start, expr.end);
                    for (const english of ['Unknown', 'Player', 'the current bidder']) {
                        const translation = byEnglish.get(english)?.[1][locale];
                        if (translation) content = content.replaceAll(JSON.stringify(english), JSON.stringify(translation));
                    }
                    return '(' + content + ')';
                }).join(' + ');
                edits.push({ from: node.start, to: node.end, value: '(' + value + ')' });
                return false;
            }
        }
    });
    edits.sort((a, b) => b.from - a.from);
    let text = source;
    for (const edit of edits) text = text.slice(0, edit.from) + edit.value + text.slice(edit.to);
    if (scene === 'pending') {
        assert.match(text, /if \(!previewMode\)\s*setActionPending\(true\);/);
        text = text.replace(/if \(!previewMode\)\s*setActionPending\(true\);/, 'setActionPending(true);');
    }
    if (scene === 'loading') {
        const anchor = 'if (!displayGameState || viewerRole === "pending") {';
        assert.ok(text.includes(anchor));
        text = text.replace(anchor, 'if (true) {');
    }
    return text;
}
