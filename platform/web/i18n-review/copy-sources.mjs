import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { resources, supportedLanguages } from '../src/i18n/resources.js';
import { p01Keys, p04Keys } from './review-keys.js';

const { parseExpression } = createRequire(import.meta.url)('@babel/parser');
const root = fileURLToPath(new URL('../../../', import.meta.url)).replaceAll('\\', '/');
export const draftFile = 'docs/i18n-reviews/004-lobby-menu-draft.md';
const menuFile = 'platform/web/src/pages/GameMenu.jsx';
const lobbyFile = 'platform/web/src/pages/Lobby.jsx';

export async function collectCopySources() {
    const cache = new Map();
    const indexes = new Map();
    const result = [];
    async function source(file) {
        if (!cache.has(file)) cache.set(file, await readFile(root + file, 'utf8'));
        return cache.get(file);
    }
    async function locations(file, needle) {
        return (await source(file)).split(/\r?\n/).flatMap((line, index) =>
            line.includes(needle) ? [{ file, absolute: root + file, line: index + 1 }] : []);
    }
    async function jsonLocation(locale, key) {
        const [namespace, path] = key.split(':');
        const file = 'platform/web/src/i18n/locales/' + locale + '/' + namespace + '.json';
        if (!indexes.has(file)) {
            const index = new Map();
            function visit(node, parts = []) {
                if (node.type === 'ObjectExpression') {
                    for (const property of node.properties) visit(property.value, [...parts, property.key.value]);
                } else if (node.type === 'StringLiteral') {
                    index.set(parts.join('.'), { file, absolute: root + file, line: node.loc.start.line, value: node.value });
                }
            }
            visit(parseExpression(await source(file)));
            indexes.set(file, index);
        }
        const location = indexes.get(file).get(path);
        if (!location) throw new Error('Missing semantic copy location: ' + locale + ' ' + key);
        return location;
    }
    async function record(id, key, uses = [], localeKeys = {}) {
        const edits = await Promise.all(supportedLanguages.map(locale => jsonLocation(locale, localeKeys[locale] || key)));
        const [edit, ...others] = edits;
        result.push({ id, text: key + ' · ' + edits.map(item => item.value).join(' / '), edit, edits: others, uses });
    }
    for (const [id, key] of Object.entries(p04Keys)) {
        const uses = await locations(id.startsWith('L') ? lobbyFile : menuFile, "'" + key + "'");
        await record(id, key, uses, id === 'M12' ? { en: key + '_other' } : {});
    }
    for (const suffix of ['one', 'other']) {
        const edit = await jsonLocation('en', 'menu:savedRooms.summary_' + suffix);
        result.push({ id: 'M12.' + suffix, text: 'menu:savedRooms.summary_' + suffix + ' · ' + edit.value, edit,
            uses: await locations(menuFile, "'menu:savedRooms.summary'") });
    }
    for (const id of Object.keys(resources.en.games).filter(key => key !== 'glyphs')) {
        const edits = [];
        for (const locale of supportedLanguages) for (const field of ['name', 'description']) edits.push(await jsonLocation(locale, 'games:' + id + '.' + field));
        result.push({ id: 'game-' + id, text: 'games:' + id + ' · ' + edits.map(item => item.value).join(' / '),
            edit: edits[0], edits: edits.slice(1), uses: [...await locations(lobbyFile, 'game.name_ch'), ...await locations(menuFile, 'gameDef.name_ch')] });
        if (resources.en[id]?.rules?.chapters) {
            await record('brief-' + id, id + ':rules.brief', await locations(menuFile, '<RulesText text={rules.brief}'));
            continue;
        }
        const briefEdits = await Promise.all(['zh-TW', 'en'].map(locale => jsonLocation(locale, 'games:' + id + '.brief')));
        result.push({ id: 'brief-' + id, text: 'games:' + id + '.brief · ' + briefEdits.map(item => item.value).join(' / '),
            edit: briefEdits[0], edits: briefEdits.slice(1), uses: await locations(menuFile, '<RulesText text={rules.brief}') });
        const file = 'games/' + id + '/shared/rules.js';
        const [edit] = await locations(file, 'brief:');
        result.push({ id: 'brief-cn-' + id, text: (await source(file)).split(/\r?\n/)[edit.line - 1].trim(), edit,
            uses: await locations(menuFile, '<RulesText text={rules.brief}') });
    }
    for (const [legacy, key] of Object.entries(p01Keys)) {
        await record('P01:' + legacy, key, [...await locations(lobbyFile, "'" + key + "'"), ...await locations(menuFile, "'" + key + "'")]);
    }
    for (const field of Object.keys(resources.en.settings.panel)) await record('P02:panel.' + field, 'settings:panel.' + field);
    for (const locale of supportedLanguages) await record('P02:languageNames.' + locale, 'settings:languageNames.' + locale);
    const [layout] = await locations(menuFile, 'role="alert"');
    result.push({ id: 'M04.layout', text: '校验错误框左对齐', edit: layout, uses: [] });
    const subtitles = await locations(lobbyFile, "locale !== 'en'");
    result.push({ id: 'game.englishSubtitle', text: '大厅卡片的中文界面显示英文副标题',
        edit: subtitles[0], edits: subtitles.slice(1), uses: [] });
    const titles = await locations(menuFile, '>{gameDef.name_ch}</h1>');
    result.push({ id: 'game.menuTitle', text: '游戏菜单只显示当前语言的游戏名称',
        edit: titles[0], edits: titles.slice(1), uses: [] });
    const [rejection] = await locations('platform/server/src/handlers/roomHandlers.js', '请求过于频繁，请稍后再试');
    result.push({ id: 'deferred.serverRejection', text: '请求过于频繁，请稍后再试（原始服务端消息，后续公共反馈批次迁移）',
        edit: rejection, uses: await locations(menuFile, 'setError(res.error') });
    for (const locale of supportedLanguages) {
        const edits = await Promise.all(Object.keys(resources[locale].games.glyphs).map(token => jsonLocation(locale, 'games:glyphs.' + token)));
        result.push({ id: 'glyphLabels.' + locale, text: 'games:glyphs · ' + edits.map(item => item.value).join(' / '),
            edit: edits[0], edits: edits.slice(1), uses: await locations(menuFile, 'glyphLabels={getGlyphLabels(locale)}') });
    }
    return result;
}

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function locationHTML(location) {
    const value = location.absolute + ':' + location.line;
    return `<code>${escape(value)}</code> <button type="button" style="font:inherit;padding:2px 6px" data-copy-source="${escape(value)}" onclick="navigator.clipboard.writeText(this.dataset.copySource).then(()=>this.textContent='已复制')">复制位置</button>`;
}
export function renderSourceTable(sources) {
    return `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px;line-height:1.7;text-align:left"><thead><tr><th>ID / 文案</th><th>编辑这里（文案来源）</th><th>组件使用位置 / 现有来源</th></tr></thead><tbody>${sources.map(item => `<tr data-copy-id="${escape(item.id)}"><td style="border-top:1px solid #dde3e8;padding:10px;vertical-align:top;overflow-wrap:anywhere"><strong>${escape(item.id)}</strong><br>${escape(item.text)}</td><td style="border-top:1px solid #dde3e8;padding:10px;vertical-align:top;overflow-wrap:anywhere">${[item.edit, ...(item.edits || [])].map(locationHTML).join('<br>')}</td><td style="border-top:1px solid #dde3e8;padding:10px;vertical-align:top;overflow-wrap:anywhere">${item.uses.map(locationHTML).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`;
}
